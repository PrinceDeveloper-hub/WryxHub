# AGENTS.md

WryxHub is a single Vite app (not a monorepo): React 19 + TypeScript + Tailwind v4. It has a
public guest site and a local-auth workspace. Signed-in data is mock state persisted in
`localStorage`; `convex/` has a full schema and functions but no UI call sites.

## Commands (PowerShell, repo root)

- `pnpm dev` — Vite at http://localhost:5173.
- `pnpm build` — `tsc -b && vite build`; the real gate. There is no lint, format, or CI script.
  A >500 kB chunk-size warning is expected, not a failure.
- `pnpm typecheck` — `tsc -b`.
- `pnpm test` — `tsx --test src/utils/*.test.ts`; runs the node:test files in `src/utils/`.
- If a pnpm command looks empty or reports `NativeCommandError` in PowerShell, check
  `cmd /c "pnpm typecheck & echo EXIT=%ERRORLEVEL%"`; tsc's banner goes to stderr even on success.
- Use pnpm. `package-lock.json` is stale, and `pnpm-workspace.yaml` only holds build allowlists,
  so do not treat this as a monorepo.
- `src/utils/*.test.ts` use `node:test` and run through `tsx`. Bare `node --test` fails on
  Node 26 with `ERR_MODULE_NOT_FOUND` (extensionless imports), so keep the tsx runner.
- `sed`/`head` are unavailable in this shell; use `node -e` or PowerShell for text edits.

## UI layout

- `src/pages/guest/*` + `src/components/guest/*` — public site under `GuestLayout`
  (`/`, `/manifesto`, `/arsenal`, `/signal`).
- `src/pages/{Login,AdminLogin,NotFound}.tsx` — entry/auth pages. `/login` uses
  `src/views/AuthView.tsx` (same design as the in-app auth screen); `/admin/login` uses
  `src/components/AuthShell.tsx`.
- `src/views/*` — workspace screens. `src/App.tsx` (~1500 lines) owns nearly all workspace state,
  handlers, modals, and the screen switch; `src/main.tsx` owns routes and providers.

## Auth (local only)

- No Clerk/OAuth. Session: `src/components/LocalAuthProvider.tsx` + localStorage
  `freebuff-session`; screens use `useAuth()` from `src/lib/auth.ts`. Never read the key
  directly or add a second auth context/key — an earlier split (`wryxhub.session` vs
  `freebuff-session`) blanked protected screens.
- Demo: `admin@admin.com` / `password` (admin), `user@user.com` / `User@123` (user).
- `/login` honors `?next=` and otherwise lands on `/app/zones/general`, for admins too. `/admin/login` is
  admin-only and discards a member session. `RequireAuth` sends guests to `/login`;
  `RequireAdmin` sends non-admins to `/app` and guests to `/admin/login`. Guards live in
  `src/main.tsx`.
- Legacy `clerkId` fields and the Clerk references in `IMPLEMENTATION_PLAN.md` are dead; ignore
  them.

## Routing and workspace state

- Live routes: guest pages, `/login`, `/admin/login`, `/app`, `/app/zones/:zoneSlug`,
  `/admin/*`, and `*` → `NotFound`. `/app` redirects to `/app/zones/general`, the default
  landing zone.
- `navigate()` replaces the path with `/app` or `/admin`; `selectZone()` pushes
  `/app/zones/<slug>`. A `popstate` listener maps paths back to a screen/zone. `/admin/users`
  and similar subpaths are initial-screen mappings only, not live routes.
- To add a screen: extend `WorkspaceScreen` in `src/types.ts`, add a branch in `App.tsx`, and
  optionally `ADMIN_SCREENS` in `src/main.tsx` plus `ADMIN_PATH_SCREENS` in `App.tsx`.
- `src/data/studyStarter.ts` adds a Study starter thread once, tracked by
  `studyStarterSeedVersion` in the workspace state; it only appends missing ids and never
  touches real messages.
- Workspace state persists under `wryxhub_workspace_v3`; a bad shape sticks, so clear that key
  to reset demo data. Zone URLs for missing/archived/private zones show an in-app fallback.

## Dev Zone (Rust WASM)

- `src/views/DevZoneView.tsx` mounts the Rust UI from `public/wryxos_web.wasm` through
  `src/devzone/wasmBridge.ts`: Rust renders HTML, the bridge morphs it into the DOM and sends
  clicks/inputs/submits back. The Rust source is not in this repo — replace the `.wasm` instead
  of reimplementing those screens in React.
- Its theme toggle changes the shared `dark` class on `<html>` and uses `wryx-theme`; keep both
  light and dark token sets in `src/index.css`.

## Design system

- Tailwind v4 tokens are in `src/index.css` under `@theme` (`--color-dark-*`, `--font-display`,
  gutter/radius tokens). Reuse `clay-panel`, `text-dark-*`, `font-label`, and `src/lib/ui.ts`.
  Preserve the dark clay / pastel-gradient identity instead of generic dashboard styling.
- `@/*` resolves to `src/*`. `components.json` points at `src/components/ui` and `src/lib/utils`,
  neither of which exists — do not follow shadcn CLI assumptions.
- Images are root-relative `/src/assets/images/...` strings (`IMAGES` in
  `src/data/mockData.ts`), not imports. `vite.config.ts` copies `src/assets` to
  `dist/src/assets`; keep that plugin.
- Theme keys: `freebuff-theme` (initial paint) is mirrored by `useTheme` to `wryxhub-theme`;
  the Dev Zone uses `wryx-theme`.

## Backend (Convex)

- `src/main.tsx` mounts `ConvexProviderWithAuth` when `VITE_CONVEX_URL` is set, with
  `isAuthenticated: false` and a null token. The Study Zone is the first UI that uses Convex:
  `src/lib/study.ts` builds function references and `src/components/study/*` calls them.
- Study functions (`convex/study.ts`, `convex/studyAi.ts`, `convex/studyExtract.ts`) take the
  signed-in email as `actorEmail`/`ownerEmail` and trust it, like `convex/zones.ts`. This is not
  a security boundary until a real identity provider is connected.
- Study tables: `studyFiles`, `studyFileChunks`, `studyConversations`, `studyMessages`,
  `studyAiUsage`, `studyQuizzes`, `studyQuizAttempts`, `studyGoals`, `studyTasks`. File bytes
  use Convex storage.
- Study AI reads `OPENAI_API_KEY`, `OPENAI_MODEL` (default `gpt-4o-mini`) and optional
  `OPENAI_BASE_URL` from the Convex deployment env, never from the browser. Without a key the
  UI shows a configuration error. Set with `npx convex env set OPENAI_API_KEY <key>`.
- `pdf-parse` is pinned to 1.1.1 and imported from `pdf-parse/lib/pdf-parse.js`; v2 pulls in
  canvas code that fails in the Convex Node runtime. DOCX/PPTX text uses `mammoth` and `jszip`.
- Functions take `userId`/`actorId` arguments and trust them (see the note in `convex/zones.ts`).
  There is no identity provider, so this is not an auth boundary.
- `convex/schema.ts` is the real schema; ignore the tiny `schema` object in `convex.json`.
  `convex/_generated/` is generated — do not edit it.
- `npx convex dev` is separate from `pnpm dev`, pushes to the deployment named by
  `CONVEX_DEPLOYMENT` in `.env.local`, and re-adds the rules block in `CLAUDE.md` (commit it).
- Before writing Convex code, read `node_modules/convex/docs/what-to-use-when.md`, then the
  relevant guide in `node_modules/convex/docs/`; this Convex version may differ from training
  data.
- `.env.local` is untracked and holds Convex/Filebase/Resend/PostHog keys; `.env.example` lists
  their names. Only `VITE_*` reaches the browser — never put secrets there.
- `.env.local` currently points at the `wryxhub-study` dev deployment (`gallant-condor-373`).
  The old `kindhearted-spoonbill-239` deployment is not owned by the logged-in account and cannot
  be pushed to.
- `pnpm-workspace.yaml` holds `allowBuilds` entries. The two placeholders were invalid values;
  they are now explicit `false`.

## Build / deploy gotchas

- `tsconfig.app.json` enables `strict`, `noUnusedLocals`, `noUnusedParameters`,
  `noFallthroughCasesInSwitch`: one unused import/local fails `pnpm build`.
- `README.md` (Express/MySQL/Drizzle/Socket.IO) and `docs/ROADMAP.md` describe an older app;
  `knowledge.md` is the closest deep-dive but still claims no `src/` file imports
  `convex/react` (`main.tsx` does). Trust `package.json` and the code.
- Deploy is static: `pnpm build`, copy `dist/` to `/var/www/wryxhub`, use the root `nginx.conf`
  (SPA fallback, `/src/assets/` cache, `/healthz`).
- The Vite dev watcher ignores `.tmp-*` because Windows locks headless-Chrome files (EBUSY).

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
