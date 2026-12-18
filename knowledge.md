# Project Knowledge


## What this is
WryxHub is a single-package Discord-style community/creator workspace SPA built with Vite 7, React 19, TypeScript 5.9, Tailwind CSS 4, and pnpm.

It has three independent layers:
- **UI/demo state** — local-first. `src/App.tsx` owns workspace state, seeded from `src/data/mockData.ts` and persisted to `localStorage` per account.
- **Convex** — optional live backend, enabled by `VITE_CONVEX_URL`.
- **Clerk** — optional auth, enabled by `VITE_CLERK_PUBLISHABLE_KEY`; otherwise on-device accounts are used.

Trust `package.json`, `src/`, and `convex/`. Some docs (`README.md`, `docs/ROADMAP.md`, `IMPLEMENTATION_PLAN.md`) contain stale stack or route claims.

## Commands
```bash
pnpm dev          # Vite dev server
pnpm typecheck    # tsc -b — main gate
pnpm test         # tsx --test src/utils/*.test.ts (node:test, no DOM)
pnpm build        # tsc -b && vite build
pnpm preview      # serve dist/
npx convex dev    # separate terminal; pushes schema/functions
```
There is no lint script. Tests live in `src/utils/*.test.ts`. `npx convex dev` can rewrite tracked `convex/_generated/` files, so a clean git status during dev is not expected.

## Key locations
```text
src/
  main.tsx              providers, route guards, WorkspaceRoute catch-all
  App.tsx               workspace state, handlers, route effect, modals
  types.ts              shared types and WorkspaceScreen union
  routes/paths.ts       screens <-> URLs, resolveRoute, admin/study paths
  layouts/AppShell.tsx  persistent shell and scrolling panes
  views/                lazy-loaded screen components
  components/           sidebars, header, auth, modals, Study components, Icon
  data/mockData.ts      demo seed data and IMAGES map
  lib/                  auth.ts, backend.ts, backendConvex.tsx, study.ts, ui.ts
  utils/                pure logic and node:test files
  devzone/wryxos/       TypeScript desktop OS, window manager, terminal, VFS
  index.css             Tailwind tokens and clay-* utilities
  assets/images/        root-relative image assets
convex/                 schema, functions, auth config, HTTP API
public/                 static assets and legacy wryxos_web.* files
nginx.conf              static SPA deployment config
```
`@/*` maps to `src/*`. Images use `/src/assets/images/...`; keep the `copy-unbundled-src-assets` plugin in `vite.config.ts`.

## Routing and navigation
- URLs are the source of truth. `src/routes/paths.ts` maps screens to paths: `/overview`, `/inbox`, `/friends`, `/discover`, `/crew`, `/streams`, `/music`, `/dev-zone`, `/design-zone`, `/call`, `/call/direct`, `/settings`, `/admin/*`, `/zones/<slug>`, `/zones/study/<tab>`, `/streams/<id>`, `/login`, `/signup`. Public guest pages `/`, `/manifesto`, `/arsenal`, `/signal` render outside the workspace shell.
- `src/main.tsx` keeps one workspace route mounted so the shell does not remount. `src/App.tsx` reads the URL in an effect and sets `activeScreen`, `activeZoneId`, `activeReplayId`, and Study tab state.
- Never navigate by only setting `activeScreen`. Use URL navigation and let the effect update state.
- Adding a screen: extend `WorkspaceScreen` in `src/types.ts`; update `PAGE_PATHS` and `PATH_TO_SCREEN` in `src/routes/paths.ts`; create `src/views/XView.tsx`; add a lazy import and render branch in `src/App.tsx`; add nav in `src/components/LeftSidebar.tsx`. Admin screens also need `ADMIN_PATHS`; Study tabs need `STUDY_SECTION_PATHS`.
- Views are lazy imports wrapped in `ScreenErrorBoundary`. The shell locks viewport height; individual panes scroll.

## Backend and Convex
- `src/lib/backend.ts` defines the UI-to-Convex bridge and no-op fallback.
- `src/lib/backendConvex.tsx` implements the live bridge, wraps failures, falls back to local demo state, and logs via `fire()`.
- Convex data overrides demo state when present, e.g. `backendInbox ?? state.inbox`.
- **Study Zone exception:** its components call Convex directly through `makeFunctionReference` in `src/lib/study.ts`, not through `BackendActions`.
- Before changing Convex code, read `node_modules/convex/docs/what-to-use-when.md` and the relevant guide in `node_modules/convex/docs/`. Use object-form functions (`query({ args, handler })`), `v.*` validators, and existing indexes. `convex/_generated/` is generated.
- `convex/schema.ts` has two parallel models. The live UI bridge uses flat demo tables: `zones`, `zoneMembers`, `chatMessages`, `inboxThreads`, `inboxMessages`, `crews`, `callRooms`, `callParticipants`, `voiceChannelPresence`, `watchParties`. `zones`, `chatMessages`, `inboxThreads`, and `crews` carry `ownerKey` resolved server-side, keeping each account's workspace private.
- The larger `workspaces` / `channels` / `messages` / `conversations` / `meetings` model in `convex/workspace.ts` is not wired to the UI.
- Call media is native browser WebRTC (P2P mesh, 2–8 participants) signaled through `convex/signaling.ts` + `callSignals`. `src/lib/webrtc/*` and `src/hooks/useWebRTC.ts` own the peer connections. Voice channels reuse the same rooms with `voiceChannelPresence` heartbeats (60s TTL). TURN is optional via `TURN_SECRET`/`TURN_DOMAIN`; STUN-only otherwise. No external media SDK or hosted SFU is used.
- Study AI uses Groq through `GROQ_API_KEY` (`OPENAI_API_KEY` fallback) in `convex/studyAi.ts`. Uploads use Convex storage with a 15 MB cap.
- `convex/http.ts` is an unauthenticated REST surface on `<deployment>.convex.site`; several handlers return `501 not_implemented`. `src/api/client.ts` is not used by the app.
- Set deployment secrets with `npx convex env set`. Only `VITE_*` reaches the browser.

## Auth
- `src/lib/auth.ts` exports the one `useAuth`; it selects the implementation once at build time. Screens must use it and never read session storage keys directly.
- **Clerk mode:** mount `ClerkProvider` + `ConvexProviderWithClerk`. `/login` and `/signup` use custom forms wired headlessly to Clerk (`src/pages/Login.tsx`, `src/components/auth/ClerkSignInForm.tsx`). Convex trusts Clerk via `convex/auth.config.ts`.
- **Local mode:** `LocalAuthProvider` is the only store. Accounts are created at `/signup`, hashed in `wryx-accounts`, and the session is `wryx-session`. No demo accounts ship with the repo.
- Admin is Clerk `publicMetadata.role === "admin"`, or an email in `VITE_ADMIN_EMAILS` (legacy alias: `VITE_CLERK_ADMIN_EMAILS`). In local mode, add your email to `.env.local` before creating that account.
- Route guards: `RequireAuth` for workspace access; `/admin/*` requires admin. New Clerk accounts start as members.
- Password rules are shared: `MIN_PASSWORD_LENGTH = 8` and an 0-4 score in `src/utils/passwordStrength.ts`; `PasswordStrengthMeter` renders the hint. Submit handlers enforce the minimum.
- Local mode sends no Convex token. `convex/lib/callSecurity.ts` resolves callers from client-supplied identity but verifies against stored members; never trust a client-supplied role.

## Dev Zone
`src/devzone/wryxos/` is plain TypeScript: boot/lock screens, desktop, dock, window manager, taskbar, notifications, terminal, VFS, and apps. All apps share one `VirtualFileSystem`. The Rust/WASM files in `public/wryxos_web.*` and `src/devzone/wasmBridge.ts` are legacy and not imported by the desktop. Do not rebuild WASM to change Dev Zone UI.

## Styling and conventions
- Tailwind CSS 4 tokens are in `src/index.css` (`--color-dark-*`, `font-*`, gutter/radius tokens) with `@utility` classes: `clay-panel`, `clay-card`, `clay-pill`, `clay-inset`, `clay-btn-primary`. Reuse them; avoid raw hex and arbitrary spacing.
- Icons are Material Symbols names through `src/components/Icon.tsx`; lucide is secondary.
- Shared class strings live in `src/lib/ui.ts`. Preserve the dark clay/pastel visual identity.
- TypeScript is strict with `noUnusedLocals`, `noUnusedParameters`, and `noFallthroughCasesInSwitch`; unused imports or parameters fail the build.
- Motion respects `MotionConfig reducedMotion="user"`.
- Workspace mutations go through `setState` in `App.tsx`; no store or query library for demo state.

## Gotchas
- Workspace state is stored per account under `wryxhub_workspace_v6:<accountId>` (`user_…` in Clerk or local account email). New accounts use `createFreshState()`: own profile, default zones owned by it, and no message/inbox/notification/moderation history.
- Older buckets (`wryxhub_workspace_v4`, every `wryxhub_workspace_v5:*`) are deleted on load, not migrated. A bad shape sticks until that account's key is cleared. Blob URLs are stripped on save.
- Storage key helpers live in `src/utils/workspaceStorage.ts`. Other relevant keys include `wryx-session`, `wryx-accounts`, `freebuff-theme`, `wryxhub-theme`, and `wryx-theme`. Legacy `freebuff-*` auth keys are purged at module load.
- Music never autoplays; `musicEngine.ts` uses Web Audio with HTMLAudio fallback. Uploaded blob URLs break on reload.
- Vite's watcher ignores `.tmp-chrome/` and `.tmp-*` because Windows locks headless-Chrome files.
- Use `pnpm-lock.yaml`. The shell is Git Bash on Windows: use POSIX commands and forward-slash paths.
- Static deploy: run `pnpm build`, copy `dist/` to `/var/www/wryxhub`, and serve with root `nginx.conf` (SPA fallback, `/healthz`).

