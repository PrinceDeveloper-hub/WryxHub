<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->

---

## What this repo is

Single-package Vite 7 + React 19 + TypeScript SPA (pnpm, no workspace packages;
`pnpm-workspace.yaml` only holds `allowBuilds`). A Discord-style
community/creator workspace with three independent layers:

- **UI/demo state** — local-first. `src/App.tsx` (~2.5k lines) owns all
  workspace state, seeded from `src/data/mockData.ts` and persisted per account
  to `localStorage`.
- **Convex** — optional live backend, selected by `VITE_CONVEX_URL`.
- **Clerk** — optional auth, selected by `VITE_CLERK_PUBLISHABLE_KEY`;
  otherwise on-device accounts.

`README.md`, `docs/ROADMAP.md`, `knowledge.md`, and
`.github/copilot-instructions.md` contain stale claims (Express/MySQL/Drizzle
stack, `/app` routes, "no tests", `photocraft/`, `src/lib/study.ts`). Trust
`package.json`, `src/`, and `convex/`. `CLAUDE.md` is a standalone parallel
guide for the same territory (with older test counts).

Root folders **not** part of the root build/typecheck:

- `study/` — standalone AI Studio prototype (own `package.json`, `bun.lock`,
  Express server, Gemini). The live Study Zone is
  `src/views/StudyZoneView.tsx` + `src/components/study/`.
- `companion/windows/` — separate pnpm project for the WryxBridge Windows
  companion (loopback WebSocket + WSL PTY + real Ubuntu FS/system/APT). Not
  typechecked by root `pnpm typecheck`; run commands inside that folder
  (`pnpm install --frozen-lockfile`, `npx tsc`, `pnpm start`). `start` runs
  `dist/main.js`, so rebuild after editing its `src/`. Its own
  `pnpm-workspace.yaml` allowlists `esbuild` + `node-pty` build scripts.
- `wryxos/`, `wryxstudio/` — Rust crates built by `pnpm build:wasm` /
  `pnpm build:studio` (bash + Rust + wasm-pack); unrelated to normal UI work.
- `design/` — design prompts/HTML references.

## Commands

```bash
pnpm dev          # Vite dev server
pnpm typecheck    # tsc -b — main gate (tsconfig.app.json + tsconfig.node.json)
pnpm test         # tsx --test src/utils/*.test.ts (node:test, 22 files, 146 tests)
pnpm build        # tsc -b && vite build
npx convex dev    # separate terminal; pushes schema/functions + generates _generated
# WryxBridge companion (separate terminal): cd companion/windows; npx tsc; pnpm start
```

- No lint script; do not invent `pnpm lint`. Verify with `pnpm typecheck` +
  `pnpm test`.
- `pnpm typecheck` does **not** typecheck `convex/` — it has its own
  `convex/tsconfig.json`. Run `npx convex dev` (or `npx tsc -p convex`) after
  editing `convex/`. `convex/_generated/` is generated; don't hand-edit it, and a
  non-clean `git status` is expected while `npx convex dev` runs.
- `pnpm test` only globs `src/utils/*.test.ts`; put pure-logic tests there (no
  DOM/Vitest). `wryxBridgeLinux.test.ts` imports companion TS validators
  directly; `wryxosSystem.test.ts` intentionally logs `[Lifecycle] boot hook
  failed` — 146 passing is green.
- `tsc -b` is project-wide and incremental (`node_modules/.tmp`); no single-file
  check. `tsconfig.app.json` sets `strict`, `noUnusedLocals`,
  `noUnusedParameters`, `noFallthroughCasesInSwitch` — an unused import/parameter
  fails the build.
- Use `pnpm-lock.yaml` (pnpm). Copy `.env.example` to `.env.local` for local
  config; never commit `.env.local` or secrets. Only `VITE_*` reaches the browser.

## Architecture map

- **URLs are the source of truth.** `src/routes/paths.ts` maps screens ↔ paths
  (`/overview`, `/inbox`, `/friends`, `/discover`, `/crew`, `/streams`, `/music`,
  `/dev-zone`, `/design-zone`, `/settings`, `/call`, `/call/direct`,
  `/zones/<slug>`, `/streams/<id>`, `/admin/*`). `src/main.tsx` has one
  `WorkspaceRoute` catch-all so the workspace never remounts; `src/App.tsx` syncs
  `activeScreen` from the pathname in an effect via `resolveRoute`, and switches
  screens by navigating with `screenPath` / `zonePath`, never by setting
  `activeScreen` alone.
- `src/main.tsx` routes: public guest pages from `src/pages/guest/*` under
  `GuestLayout` (`/`, `/manifesto`, `/arsenal`, `/signal`), auth pages
  (`/login`, `/signup`, `/admin/login`), legacy `/app` redirects, then the
  catch-all workspace route. Views are `React.lazy` in `App.tsx` and wrapped in
  `ScreenErrorBoundary`.
- `/zones/<slug>` opens `dashboard`, unless the zone is `dev` (`id` or name) →
  `dev-zone`, or `design` → `design-zone`. A zone with `slug === 'study'` renders
  `StudyZoneView` instead of `DashboardView`; study tabs are query params
  (`/zones/study?tab=...` via `useSearchParams`), not `/zones/study/<tab>`.
- Adding a screen: `WorkspaceScreen` in `src/types.ts` → `PAGE_PATHS` +
  `PATH_TO_SCREEN` + `screenPath` in `src/routes/paths.ts` (admin screens also
  need `ADMIN_PATHS`) → `src/views/XView.tsx` → lazy import + render branch in
  `src/App.tsx` → nav in `src/components/LeftSidebar.tsx` (or
  `AdminLeftSidebar.tsx`).
- `src/lib/backend.ts` defines the UI↔Convex bridge (`BackendActions`) plus a
  no-op fallback; `src/lib/backendConvex.tsx` implements it
  (`ConvexBackendProviders`), wraps errors in a boundary that falls back to the
  local demo, and logs failures via `fire()`. Convex data overrides demo state
  when present (`backendInbox ?? state.inbox`).
- **Study Zone is the exception**: `src/views/StudyZoneView.tsx` calls the REST
  client in `src/api/client.ts` (only active when `VITE_API_BASE_URL` points at
  the Convex `.convex.site` origin) instead of the bridge.
  `studyAiTutorAvailable = false` there because `POST /api/zones/study/ai-tutor`
  returns 501. Only Study Zone imports this client.
- Images use root-relative `/src/assets/images/...` (`IMAGES` in
  `src/data/mockData.ts`); the `copy-unbundled-src-assets` plugin in
  `vite.config.ts` copies them into `dist` — keep it. `public/` assets (WASM
  modules, wallpaper, boot BGM) are served/copied from the site root.
- **Dev Zone** (`src/devzone/wryxos/`, plain TS): `BootScreen.tsx` → boot
  cinematic (~30s timeline in `system/bootPresentation.ts`) → `system/boot.ts`
  boot manager → desktop `App.tsx`. `system/bootAudio.ts` plays
  `public/WryxOS_Signature_Professional_Boot_BGM.wav` once when the boot
  cinematic starts (a 10s self-fading phrase, not looped), retries playback on
  the first gesture if autoplay is blocked, and stops on
  failure/hand-off/unmount.
  The Rust/WASM pieces
  (`public/wryxos_web.*`, `src/devzone/wasmBridge.ts`) are legacy and not
  imported by the desktop — do not rebuild WASM to change Dev Zone UI.
  `DesignZoneView` mounts `src/devzone/wryxstudio/WryxStudio.tsx` as a
  full-screen layer (uses `public/wryxstudio.wasm`).
- **WryxOS Linux integration**: real Ubuntu WSL goes through `companion/windows`
  only (browser cannot call WSL directly). Protocol version `1.1` must match in
  `src/devzone/wryxos/system/companion.ts` and
  `companion/windows/src/types.ts`. `system/linuxSystem.ts` is the shared
  browser client for Ubuntu identity/home/FS/system/processes (used by File
  Manager's `Ubuntu (WSL)` mode and System Monitor's host view); Wryxterm Linux
  tabs use companion PTY sessions, and WryxPKG APT uses
  `system/linuxPackages.ts`. WryxFS (`/home/wryx/...`, KERNEXT,
  `BrowserApp`, package catalog) is a browser-only virtual workspace and must
  stay labeled as such — never report Linux success from browser/demo data.
  Companion FS/system handlers use fixed `sh -c` scripts with positional args
  and `wsl.exe -d <distro> --exec ...`, base64/stdin for file content, `sudo -n`
  then password stdin for APT. `docs/WRYXOS_AUDIT.md` records the audit.

## Avatars (live profile directory)

- `<UserAvatar userId={...} />` (`src/components/UserAvatar.tsx`) is the one
  avatar renderer: resolves the image from `AvatarDirectoryProvider` by primary
  `users` id, cache-busts replaced URLs via `?t=<avatarUpdatedAt>`
  (`withAvatarCacheBust` in `src/utils/avatar.ts`), falls back to initials.
  Friends list, Suggested Friends (Friends + Discover), the Inbox contact
  strip, chat header, message bubbles, and the Online Clan Members sidebar all
  use it — pass `userId`, not snapshot URLs.
- `backend.userProfiles` (`src/lib/backendConvex.tsx`) builds the directory
  from reactive Convex rows (viewer, friends, requests, suggestions, thread
  members/messages); `src/App.tsx` merges the viewer's local Settings avatar on
  top so uploads render before the mutation round-trip. An avatar change on the
  `users` row re-runs every subscriber query, so all clients refresh without a
  reload — don't add manual cache invalidation.
- Settings upload → `backend.actions.updateAvatar()` → the `updateAvatar`
  mutation in `convex/users.ts` patches `avatarUrl` + `avatarUpdatedAt`. Persist
  user references, not images: new inbox messages store `authorUserId`, DM thread
  members store `userId`, and `convex/inbox.ts` hydrates avatars from `users` on
  read; legacy `avatarUrl` snapshots are fallbacks only.
- `getSuggestedUsers` (`convex/friends.ts`) excludes accepted friends and
  pending requests, so a user never appears in both Friends and Suggested.

## Auth

`src/lib/auth.ts` exports the one `useAuth`; it picks an implementation once at
build time, so hook order is stable. Screens must use it (or `useLocalAuth` /
`clerkConfigured` from the same layer) and never read session storage keys
directly.

- **Clerk mode** (key set): `main.tsx` mounts `ClerkProvider` (+
  `ConvexProviderWithClerk` when Convex is configured). `/login` and `/signup`
  render `src/pages/Login.tsx` (username + phone handling, password, Device
  Trust, MFA); `/admin/login` uses `src/components/auth/ClerkSignInForm.tsx`.
- **Local mode** (no key): `LocalAuthProvider` is the only store. Accounts are
  created on the device via `/signup` and hashed into `wryx-accounts`; the
  session is `wryx-session`. Legacy `freebuff-*` keys are purged at module load.
  **No demo accounts ship with the repo.**
- Admin = Clerk `publicMetadata.role === "admin"`, or an email in
  `VITE_ADMIN_EMAILS` (`VITE_CLERK_ADMIN_EMAILS` is a legacy alias; see
  `src/lib/adminEmails.ts`). In local mode the allowlist is the only way to get
  admin, so add your email to `.env.local` before creating that account.
- Route guards: `RequireAuth` in `main.tsx` (workspace needs a session,
  `/admin/*` needs `role === "admin"`).
- Clerk requires username + phone and an 8+ character password; new accounts
  start as members after email/SMS verification.
- Password rules are shared: `MIN_PASSWORD_LENGTH = 8` and the 0-4 score live in
  `src/utils/passwordStrength.ts` (matches the Clerk instance minimum);
  `src/components/PasswordStrengthMeter.tsx` renders the four-bar signal under
  new-password fields. The score is a hint; the minimum is what submit checks.
- Convex trusts Clerk via `convex/auth.config.ts` (`CLERK_JWT_ISSUER_DOMAIN` on
  the deployment + a Clerk "convex" JWT template; `main.tsx` caches a failed
  template fetch). Local mode sends no Convex token (`useLocalConvexAuth` is
  unauthenticated), so `convex/lib/ownerKey.ts` resolves the owner from the
  verified identity subject when present, else the client-supplied account id.
  Never trust a client-supplied role.

## Convex notes

- Use object-form functions (`query({ args, handler })`), `v.*` validators, and
  existing index patterns. `convex/convex.config.ts` registers the
  `@convex-dev/resend` component and declares `CLERK_JWT_ISSUER_DOMAIN` as
  required deployment env. Convex agent skills are vendored under
  `.agents/skills/` and `.claude/skills/`.
- `convex/schema.ts` has **two parallel models** (55 tables). The UI bridge uses
  the flat demo tables: `zones`, `zoneMembers`, `chatMessages`, `inboxThreads`,
  `inboxMessages`, `crews`, `callRooms`, `callParticipants`,
  `voiceChannelPresence`, `watchParties`, plus study tables. `zones` /
  `chatMessages` / `inboxThreads` / `crews` / `users` carry `ownerKey` so each
  account's workspace is private. The larger
  `workspaces`/`channels`/`messages`/`conversations`/`meetings` model lives in
  `convex/workspace.ts` (plus `users.ts`, `files.ts`) and is not wired to the UI.
  Check before assuming a table is live.
- Call media is native browser WebRTC: `src/lib/webrtc/*` + `src/hooks/useWebRTC.ts`
  keep one `RTCPeerConnection` per remote participant (P2P mesh, 2–8 people).
  `convex/signaling.ts` stores SDP/ICE rows in `callSignals`; the client
  subscribes with `watchQuery` and addresses participant document ids, never
  client-supplied user ids. `convex/calls.ts` owns room lifecycle.
- Voice channels reuse the same rooms (`clientKey` `voice-<zone externalId>`,
  scope `voice-channel`) with `voiceChannelPresence` heartbeats (60s TTL).
  Calls connect peer-to-peer over public STUN (`src/lib/webrtc/iceServers.ts`).
  Optional TURN relay credentials are minted server-side by
  `signaling.getTurnCredentials` when the deployment sets
  `TURN_URLS`/`TURN_USERNAME`/`TURN_CREDENTIAL` (managed providers) or
  `TURN_SECRET`/`TURN_DOMAIN` (coturn REST auth); without a relay, callers
  behind restrictive symmetric-NAT/CGNAT networks may need a different
  network/hotspot to connect. `useWebRTC` logs ICE/connection state transitions
  (`[webrtc] …`) — check the console when diagnosing one-way/no audio.
- Study backend is `convex/study.ts`, which now exposes only `listStudyFiles`
  (read by `convex/http.ts` `/api/zones/study/files`). Upload/AI tutor/quiz
  functions were removed; `.env.example`'s `GROQ_*` vars are unused.
- Email helpers in `convex/emails.ts` call the `resend` SDK directly with
  `RESEND_API_KEY` (the `@convex-dev/resend` component is registered but
  `convex/resend/send.ts` is currently unreferenced).
- `convex/http.ts` exposes an unauthenticated REST surface on
  `<deployment>.convex.site` (CORS `*`; dispatches `api.admin`, `api.chat`,
  `api.inbox`, `api.study`; many endpoints return `501 not_implemented`). Because
  it has no identity, `ownerKey`-scoped rows are invisible there.
- Set deployment secrets with `npx convex env set`; only `VITE_*` reaches the
  browser. `.env.example` also lists unused Filebase/S3 names — uploads use
  Convex storage (15 MB cap).

## Styling and conventions

- Tailwind 4 with repo tokens in `src/index.css` (`--color-dark-*`, `--font-*`,
  `gutter-*`) and `@utility` classes: `clay-panel|clay-card|clay-pill|clay-inset|
  clay-btn-primary` (plus `clay-btn-teal|clay-btn-danger`). Reuse them; no raw
  hex or arbitrary spacing in app UI. Scoped cinematic CSS (`boot.css`,
  `study.css`) is the exception and uses literal colors.
- Icons are Material Symbols names via `src/components/Icon.tsx` (lucide is
  installed but secondary). Shared class strings live in `src/lib/ui.ts`.
- Presence has one source of truth: `resolvePresence` / `isUserOnline` /
  `presenceLabel` in `src/utils/username.ts`, with a 45s staleness gate that
  mirrors the server's `presenceOf` so a stale cached `'online'` row never
  keeps a green dot. Dots, labels, online counts and the Friends filter must
  read from it — never raw `friend.status`.
- `@/*` → `src/*` (tsconfig + vite alias). Workspace mutations go through
  `setState` in `App.tsx`; there is no store or query library for demo state.

## Gotchas

- Workspace state is stored **per account** under
  `wryxhub_workspace_v6:<accountId>` (`accountId` = Clerk `user_…` or the local
  account email), so a new account never loads the previous one's workspace.
  Buckets from older builds (`wryxhub_workspace_v4`, every
  `wryxhub_workspace_v5:*`) are deleted on load, not migrated. A bad shape
  sticks, so clear that account's key to reset. Blob URLs are stripped on save.
  Key helpers live in `src/utils/workspaceStorage.ts`.
- A brand-new account starts from `createFreshState()` in `App.tsx`: its own
  profile, the default zone catalog owned by it (`ownDefaultZones` in
  `src/utils/freshWorkspace.ts`), and **no history** (no messages, inbox,
  notifications or moderation rows). Convex chat/inbox/crew/zone rows keyed by
  `ownerKey` keep accounts isolated.
- Inbox edits persist per account; Convex threads still win when configured.
- Vite's watcher ignores `.tmp-chrome/` and `.tmp-*` (Windows-locked headless
  Chrome files) and dev responses send `Cache-Control: no-store`; keep both.
- **Vercel + Convex**: an unreachable Convex deployment makes `query()` /
  `mutation()` hang. `src/lib/convexClient.ts` validates `VITE_CONVEX_URL`;
  `src/lib/backendConvex.tsx` wraps friend actions in `withTimeout()` (8s) and
  `src/pages/Login.tsx` races `checkUsername` / `registerUser` with 5s timeouts.
  Add the same guard to any new caller that can hang.
- Deploy is static: `pnpm build` → copy `dist/` to `/var/www/wryxhub` with the
  root `nginx.conf` (SPA fallback, `/healthz`). `vercel.json` runs `pnpm build`,
  rewrites all paths to `/index.html`, and uses `VITE_CONVEX_URL` from project
  env. `npx convex deploy` is separate from the Vercel build.
