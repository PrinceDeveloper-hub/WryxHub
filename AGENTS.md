<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

`node_modules/convex/docs/index.md` lists every page.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->

---

## What this repo is

Single-package Vite 7 + React 19 + TypeScript SPA (pnpm, no workspace packages).
A Discord-style community/creator workspace with three independent layers:

- **UI/demo state** — local-first. `src/App.tsx` (~2k lines) owns all workspace
  state, seeded from `src/data/mockData.ts` and persisted to `localStorage`.
- **Convex** — optional live backend, selected by `VITE_CONVEX_URL`.
- **Clerk** — optional auth, selected by `VITE_CLERK_PUBLISHABLE_KEY`; otherwise
  on-device accounts.

`README.md`, `docs/ROADMAP.md`, `IMPLEMENTATION_PLAN.md`, `knowledge.md`, and
`.github/copilot-instructions.md` contain stale claims (Express/MySQL/Drizzle
stack, `/app` routes, `activeScreen`-only routing, "no tests", Study AI/Groq).
Trust `package.json`, `src/`, and `convex/`.

## Commands

```bash
pnpm dev          # Vite dev server
pnpm typecheck    # tsc -b — the main gate
pnpm test         # tsx --test src/utils/*.test.ts (node:test, 6 files)
pnpm build        # tsc -b && vite build
npx convex dev    # separate terminal; pushes schema/functions
```

- There is no lint script; do not invent `pnpm lint`. Verify with
  `pnpm typecheck` + `pnpm test`.
- Test files live in `src/utils/*.test.ts` (6 files currently). The `test` script
  only globs that pattern, so put pure-logic tests there (no DOM/Vitest). Run one
  file with `npx tsx --test src/utils/workspaceStorage.test.ts`.
- `tsc -b` is project-wide and incremental (`node_modules/.tmp`); there is no
  single-file check.
- `tsconfig.app.json` enables `strict`, `noUnusedLocals`, `noUnusedParameters`,
  `noFallthroughCasesInSwitch`: an unused import/parameter fails the build.
- `npx convex dev` rewrites the tracked `convex/_generated/api.d.ts`, so a clean
  git status is not expected while it runs.
- `pnpm build:wasm` needs bash + Rust + wasm-pack; it is unrelated to the current
  Dev Zone (see below).

## Architecture map

- **URLs are the source of truth.** `src/routes/paths.ts` maps screens ↔ paths
  (`/overview`, `/inbox`, `/zones/<slug>`, `/zones/study/<tab>`, `/streams/<id>`,
  `/admin/*`, ...). `src/main.tsx` has one `WorkspaceRoute` catch-all so the
  workspace never remounts; `src/App.tsx` reads the path in an effect and sets
  `activeScreen`. Never navigate by setting `activeScreen` alone.
- Adding a screen: `WorkspaceScreen` in `src/types.ts` → `PAGE_PATHS` +
  `PATH_TO_SCREEN` in `src/routes/paths.ts` → `src/views/XView.tsx` → lazy import
  + render branch in `src/App.tsx` → nav in `src/components/LeftSidebar.tsx`.
  Admin screens also need `ADMIN_PATHS`. Study Zone is not a separate
  `WorkspaceScreen`: it renders in the `dashboard` branch when
  `activeZone.slug === 'study'`, and its internal tabs are `?tab=<name>` query
  params handled inside `StudyZoneView` (there is no `STUDY_SECTION_PATHS`).
- `src/layouts/AppShell.tsx` is the persistent shell; views are `React.lazy` and
  wrapped in `ScreenErrorBoundary`.
- `src/lib/backend.ts` defines the UI↔Convex bridge (plus a no-op fallback);
  `src/lib/backendConvex.tsx` implements it, wraps errors in a boundary that
  falls back to the local demo, and logs failures via `fire()`. Convex data
  overrides demo state when present (`backendInbox ?? state.inbox`).
- **Study Zone is the exception**: `src/views/StudyZoneView.tsx` +
  `src/components/study/` (own `study.css`, `?tab=` tabs) call the REST client
  `src/api/client.ts` (`studyApi.files()`, `studyApi.askTutor()`), which hits
  `convex/http.ts`. The client is gated by `VITE_API_BASE_URL` (set it to the
  `.convex.site` origin), not `VITE_CONVEX_URL`; without it the UI shows "not
  configured" errors. `GET /api/zones/study/files` works via
  `convex/study.ts:listStudyFiles`; `POST /api/zones/study/ai-tutor` returns
  `501`, which the UI renders as an error/empty state. This bypasses the
  UI↔Convex bridge; other views use the bridge.
- Images use root-relative `/src/assets/images/...` (`IMAGES` in
  `src/data/mockData.ts`). The `copy-unbundled-src-assets` plugin in
  `vite.config.ts` copies them into `dist`; keep it.
- Dev Zone: `src/devzone/wryxos/` is plain TypeScript (own window manager,
  terminal, VFS). The Rust/WASM assets (`public/wryxos_web.*`,
  `src/devzone/wasmBridge.ts`) are legacy and not imported by the desktop — do
  not rebuild WASM to change Dev Zone UI.

## Auth

`src/lib/auth.ts` exports the one `useAuth`; it picks an implementation once at
build time, so hook order is stable. Screens must use it and never read session
storage keys directly.

- **Clerk mode** (key set): `main.tsx` mounts `ClerkProvider` +
  `ConvexProviderWithAuth` (using its own `useClerkConvexAuth` adapter).
  `/login` and `/signup` render our own `AuthView`
  wired to Clerk headlessly in `src/pages/Login.tsx` (password, Device Trust,
  MFA code/authenticator/backup code). `/admin/login` reuses
  `src/components/auth/ClerkSignInForm.tsx`.
- **Local mode** (no key): `LocalAuthProvider` is the only store. Accounts are
  created on the device via `/signup` and hashed into `wryx-accounts`; the
  session is `wryx-session`. Legacy `freebuff-*` keys are purged at module load.
  **No demo accounts ship with the repo.**
- Admin = Clerk `publicMetadata.role === "admin"`, or an email in
  `VITE_ADMIN_EMAILS` (`VITE_CLERK_ADMIN_EMAILS` is a legacy alias). In local
  mode the allowlist is the only way to get admin, so add your email to
  `.env.local` before creating that account.
- Route guards: `RequireAuth` in `main.tsx` (workspace needs a session,
  `/admin/*` needs `role === "admin"`).
- The Clerk instance requires username + phone and an 8+ character password;
  sign-up then verifies email and SMS. New accounts start as members.
- Password rules are shared: `MIN_PASSWORD_LENGTH = 8` and the 0-4 score live in
  `src/utils/passwordStrength.ts` (matches the Clerk instance minimum);
  `src/components/PasswordStrengthMeter.tsx` renders the four-bar signal under
  new-password fields. The score is a hint; the minimum is what submit checks.
- Convex trusts Clerk via `convex/auth.config.ts` (`CLERK_JWT_ISSUER_DOMAIN` on
  the deployment + a "convex" JWT template).
- Local mode sends no Convex token. `convex/lib/callSecurity.ts` therefore
  resolves the caller from client-supplied name/email but checks it against
  stored thread members/participants; never trust a client-supplied role.

## Convex notes

- Use object-form functions (`query({ args, handler })`), `v.*` validators, and
  the existing index patterns. `convex/_generated/` is generated.
- `convex/schema.ts` has **two parallel models**. The UI bridge uses the flat
  demo tables: `zones`, `zoneMembers`, `chatMessages`, `inboxThreads`,
  `inboxMessages`, `crews`, `callRooms`, `callParticipants`, `voiceChannelPresence`,
  `watchParties`. `zones`/`chatMessages`/`inboxThreads`/`crews` carry an
  `ownerKey` (resolved server-side from the Convex identity, falling back to the
  local account id) so each account's workspace is private. The larger
  `workspaces`/`channels`/`messages`/`conversations`/`meetings` model lives in
  `convex/workspace.ts` (plus `users.ts`, `files.ts`, `livekit.ts`) and is not
  wired to the UI. Check before assuming a table is live.
- Jitsi carries call media (`convex/jitsi.ts`, `docs/jitsi-self-hosting.md`);
  `convex/livekit.ts` and `livekitRoomName` fields are legacy.
- Study backend (`convex/study.ts`) only exposes `listStudyFiles`; the old
  Groq/upload/quiz functions and `convex/studyAi.ts` were removed. Uploads use
  Convex storage. `studyFiles`/`study*` tables still exist in the schema.
- Set deployment secrets with `npx convex env set`; only `VITE_*` reaches the
  browser. `.env.example` still lists unused `GROQ_*`/`FILEBASE_*` vars — there
  is no LLM backend and uploads actually use Convex storage. `RESEND_API_KEY` is
  used by `convex/emails.ts`; PostHog is optional via `VITE_POSTHOG_KEY`.
- `convex/http.ts` exposes a REST surface on `<deployment>.convex.site`; several
  handlers intentionally return `501 not_implemented`.

## Styling and conventions

- Tailwind 4 with repo tokens in `src/index.css` (`--color-dark-*`, `font-*`,
  `gutter-*`) and `@utility` classes: `clay-panel|clay-card|clay-pill|clay-inset|
  clay-btn-primary`. Reuse them; no raw hex or arbitrary spacing.
- Icons are Material Symbols names via `src/components/Icon.tsx` (lucide is
  installed but secondary). Shared class strings live in `src/lib/ui.ts`.
- `@/*` → `src/*`; `MotionConfig reducedMotion="user"` is set in the shells.
- Workspace mutations go through `setState` in `App.tsx`; there is no store or
  query library for demo state.

## Gotchas

- Workspace state is stored **per account** under
  `wryxhub_workspace_v6:<accountId>` (`accountId` = Clerk `user_…` or the local
  account email), so a new account never loads the previous one's workspace.
  Buckets from older builds (`wryxhub_workspace_v4`, every
  `wryxhub_workspace_v5:*`) are deleted on load, not migrated.
  A bad shape sticks, so clear that account's key to reset. Blob URLs are
  stripped on save. Key helpers live in `src/utils/workspaceStorage.ts`.
- A brand-new account starts from `createFreshState()`: its own profile, the
  default zone catalog owned by it, and **no history** (no messages, inbox,
  notifications or moderation rows). Convex chat/inbox/crew/zone rows are keyed
  by `ownerKey` (`convex/lib/ownerKey.ts`), so one account never reads another's
  rows; `convex/http.ts` is unauthenticated and therefore sees none of them.
- Inbox edits persist per account now; Convex threads still win when configured.
- Vite's watcher ignores `.tmp-chrome/` and `.tmp-*` because Windows locks
  headless-Chrome files.
- Use `pnpm-lock.yaml`; `package-lock.json` is stale.
- Deploy is static: `pnpm build`, copy `dist/` to `/var/www/wryxhub`, use the
  root `nginx.conf` (SPA fallback, `/healthz`).
- **Vercel + Convex**: If `VITE_CONVEX_URL` is set in Vercel but the Convex
  deployment isn't reachable from the Vercel domain (CORS, wrong URL, network),
  `convexClient.query()` / `mutation()` hangs indefinitely. Fixed with
  `Promise.race` timeouts (5–8s) in:
  - `src/pages/Login.tsx:checkUsername()` (5s)
  - `src/pages/Login.tsx:handleSignUp` registerUser mutation (5s)
  - `src/lib/backendConvex.tsx:withTimeout()` helper (8s) used by friend actions
  - Add to other callers if they exhibit the same symptom.
- **Convex client init**: `src/lib/convexClient.ts` now validates `VITE_CONVEX_URL`
  format and logs clear warnings if missing/invalid.
- **Friend actions**: Mutations (`sendFriendRequest`, `respondToFriendRequest`,
  `removeFriend`, `claimUsername`) now have 8s timeouts via `withTimeout()` so
  "Adding..." / "Accepting..." buttons never stick on network failure.
- **Deploy checklist**:
  1. Set `VITE_CONVEX_URL` in Vercel Project Settings → Environment Variables
  2. Run `npx convex deploy` (or `npx convex dev` for preview) to push schema/functions
  3. Verify Convex dashboard shows the deployment URL matches `VITE_CONVEX_URL`
  4. `pnpm typecheck && pnpm test` before deploy
  5. Vercel redeploys automatically on push; `npx convex deploy` is separate
