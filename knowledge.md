# WryxHub Project Knowledge

## What this is
WryxHub is a single-package Discord-style community/creator workspace SPA. It uses Vite 7, React 19, TypeScript 5.9, Tailwind CSS 4, and pnpm. It has no workspace packages.

It has three independent layers:
- **UI/demo state** — local-first. `src/App.tsx` owns all workspace state, seeded from `src/data/mockData.ts` and saved per account to `localStorage` under `wryxhub_workspace_v6:<accountId>`.
- **Convex** — optional live backend, enabled by `VITE_CONVEX_URL`.
- **Clerk** — optional auth, enabled by `VITE_CLERK_PUBLISHABLE_KEY`. Without it, the app uses on-device accounts.

Trust `package.json`, `src/`, and `convex/`. Some prose docs contain stale stack and route claims.

## Commands
```bash
pnpm install      # install dependencies
pnpm dev          # Vite dev server
pnpm typecheck    # tsc -b — main gate
pnpm test         # node:test via tsx on src/utils/*.test.ts (no DOM)
pnpm build        # tsc -b && vite build
pnpm preview      # serve built dist/
npx convex dev    # separate terminal; pushes schema/functions
pnpm build:wasm   # needs bash + Rust + wasm-pack; not needed for Dev Zone UI
```
There is no lint script. Use `pnpm typecheck` and `pnpm test`. `tsc -b` is project-wide and incremental. `npx convex dev` rewrites `convex/_generated/`, so a dirty git status is expected while it runs.

## Key code locations
- `src/main.tsx` — providers, auth/route guards, one workspace catch-all route (`WorkspaceRoute`).
- `src/App.tsx` — all workspace state, handlers, lazy view imports, screen switch.
- `src/routes/paths.ts` — URL ↔ screen map (`PAGE_PATHS`, `PATH_TO_SCREEN`, `ADMIN_PATHS`, `STUDY_SECTION_PATHS`).
- `src/types.ts` — shared types, including `WorkspaceScreen`.
- `src/views/` — one component per screen. `src/layouts/AppShell.tsx` is the persistent shell. `src/pages/` has login, guest, and 404 pages.
- `src/lib/backend.ts` — UI↔backend bridge and no-op fallback. `src/lib/backendConvex.tsx` — live Convex bridge.
- `src/lib/study.ts` — direct Convex function references for Study Zone (bypasses the bridge).
- `src/lib/auth.ts` — single `useAuth`. `src/components/LocalAuthProvider.tsx` — local auth. `src/pages/Login.tsx` — Clerk and local login/signup wiring.
- `src/devzone/wryxos/` — plain-TS Dev Zone desktop (window manager, terminal, VFS, apps).
- `src/utils/` — pure logic and node:test files (`zoneLogic`, `workspaceLogic`, `workspaceStorage`, `freshWorkspace`, `passwordStrength`, `musicLogic`, `imageLogic`).
- `src/index.css` — Tailwind 4 tokens and `clay-*` utilities. `src/lib/ui.ts` — shared class strings. `src/components/Icon.tsx` — Material Symbols icons.
- `convex/` — schema, functions, `http.ts` REST surface, `lib/ownerKey.ts`, `lib/callSecurity.ts`. `convex/studyAi.ts` uses Groq (`GROQ_API_KEY`).
- `@/*` maps to `src/*`. Images use `/src/assets/images/...` (`IMAGES` in `src/data/mockData.ts`). Keep the `copy-unbundled-src-assets` plugin in `vite.config.ts`.

## Routing and conventions
- URLs are the source of truth. Navigate with `navigate()` / `selectZone()`; never set `activeScreen` alone. `App.tsx` reads the URL in an effect and updates screen state.
- Adding a screen: `WorkspaceScreen` in `src/types.ts` → paths in `src/routes/paths.ts` → `src/views/XView.tsx` → lazy import + branch in `src/App.tsx` → nav in `src/components/LeftSidebar.tsx`. Add `ADMIN_PATHS` for admin screens and `STUDY_SECTION_PATHS` for study tabs.
- Views are `React.lazy` and wrapped in `ScreenErrorBoundary`. The shell locks viewport height; panes scroll.
- Pure-logic tests go in `src/utils/*.test.ts` (node:test, no DOM/Vitest).
- TypeScript is strict with `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch`: an unused import or parameter fails the build.
- Styling uses Tailwind 4 tokens (`--color-dark-*`, `font-*`, `gutter-*`) and `@utility` classes (`clay-panel`, `clay-card`, `clay-pill`, `clay-inset`, `clay-btn-primary`). No raw hex or new colors. Keep the dark clay / pastel-gradient identity.
- Icons use Material Symbols names via `Icon.tsx`; lucide-react is secondary.
- `MotionConfig reducedMotion="user"` is set in the shells.
- Workspace mutations go through `setState` in `App.tsx`; there is no store or query library for demo state.
- Read `node_modules/convex/docs/what-to-use-when.md` and the relevant guide before writing Convex code. Use object-form functions (`query({ args, handler })`), `v.*` validators, and existing index patterns. Do not edit `convex/_generated/`.

## Auth
- `useAuth` from `src/lib/auth.ts` picks Clerk or local mode once at build time. Screens must use it; never read session storage keys directly.
- Clerk mode: `ClerkProvider` + `ConvexProviderWithClerk`. Login/signup use our own forms driving Clerk headlessly. Convex trusts Clerk via `convex/auth.config.ts` (`CLERK_JWT_ISSUER_DOMAIN` + "convex" JWT template).
- Local mode: on-device accounts hashed in `wryx-accounts`, session in `wryx-session`; legacy `freebuff-*` keys are purged at load. No demo accounts ship.
- Password rules: `MIN_PASSWORD_LENGTH = 8` in `src/utils/passwordStrength.ts`. `PasswordStrengthMeter` shows a 0–4 hint; submit checks the minimum.
- Admin = Clerk `publicMetadata.role === "admin"` or an email in `VITE_ADMIN_EMAILS` (`VITE_CLERK_ADMIN_EMAILS` is a legacy alias). In local mode the allowlist is the only way to get admin.
- Route guards in `src/main.tsx`: workspace needs a session, `/admin/*` needs admin.
- Local mode sends no Convex token. `convex/lib/callSecurity.ts` resolves the caller from client-supplied name/email but verifies it against stored members/participants. Never trust a client-supplied role.

## Backend and data notes
- Convex data overrides demo state when present (`backendInbox ?? state.inbox`). `src/lib/backendConvex.tsx` wraps errors and falls back to local demo.
- `convex/schema.ts` has two parallel models. The UI bridge uses the flat demo tables: `zones`, `zoneMembers`, `chatMessages`, `inboxThreads`, `inboxMessages`, `crews`, `callRooms`, `callParticipants`, `voiceChannelPresence`, `watchParties`. The larger `workspaces`/`channels`/`messages`/`conversations`/`meetings` model is not wired to the UI. Check before assuming a table is live.
- `zones`, `chatMessages`, `inboxThreads`, `crews` carry `ownerKey` (`convex/lib/ownerKey.ts`), resolved from the Convex identity with fallback to the local account id, so each account's workspace is private.
- **Study Zone is an exception**: its components call Convex directly through `makeFunctionReference` in `src/lib/study.ts`. Add new study functions there, not to `BackendActions`.
- `src/api/client.ts` is a typed REST client for `convex/http.ts`, but nothing imports it. `convex/http.ts` is unauthenticated and many handlers return `501 not_implemented`.
- Calls: 1-on-1 uses `src/views/DirectCallView.tsx` with browser media APIs. Group/zone calls use Jitsi (`convex/jitsi.ts`, `JITSI_DOMAIN` + `JITSI_JWT_SECRET`). `convex/livekit.ts` and `livekitRoomName` fields are legacy.
- Uploads use Convex storage (15 MB cap). Study AI uses Groq (`GROQ_API_KEY`, `OPENAI_API_KEY` fallback).
- Set deployment secrets with `npx convex env set`. Only `VITE_*` reaches the browser. Never put secrets in `VITE_*`.

## Gotchas
- A new account starts from `createFreshState()`: own profile, default zone catalog owned by it, no history. Workspace keys are per account. Older buckets (`wryxhub_workspace_v4`, `wryxhub_workspace_v5:*`) are deleted on load, not migrated. Clear the account's `v6` key to reset a bad shape. Blob URLs are stripped on save. Key helpers live in `src/utils/workspaceStorage.ts`.
- Inbox edits persist per account. Convex threads still win when configured.
- Music never autoplays. `musicEngine.ts` uses Web Audio with HTMLAudio fallback. Uploaded blob URLs break on reload.
- The Dev Zone desktop is plain TS in `src/devzone/wryxos/`. The Rust/WASM assets (`public/wryxos_web.*`, `src/devzone/wasmBridge.ts`) are legacy and not imported by the desktop. Do not rebuild WASM to change Dev Zone UI.
- Vite's watcher ignores `.tmp-chrome/` and `.tmp-*` because Windows locks headless-Chrome files.
- Use pnpm and `pnpm-lock.yaml`. `.env.local` is untracked; `.env.example` lists variable names.
- Deploy is static: `pnpm build`, copy `dist/` to `/var/www/wryxhub`, use the root `nginx.conf` (SPA fallback, `/healthz`).
- The shell is Git Bash on Windows: use POSIX commands and forward-slash paths.
