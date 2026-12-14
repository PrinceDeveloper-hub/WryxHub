# WryxHub — Project Knowledge

## What this is
WryxHub is a communication and community workspace demo: zones, chat, voice/video calls,
stream replays, a music lounge, an interactive "Dev Zone", and an admin console. It is one
React client. All app data lives in the browser in `localStorage` under
`wryxhub_workspace_v3`, seeded from `src/data/mockData.ts`, so the app runs without a backend.

## Stack
React 19 · Vite 7 · TypeScript 5.9 (strict) · Tailwind CSS 4 · framer-motion · lucide-react ·
React Router 7. Package manager is **pnpm** (`pnpm-lock.yaml`). A stale `package-lock.json`
also exists; ignore it. Node on this machine is v26.8.2.

Convex and Clerk packages are installed, and `convex/` holds a large schema plus functions
(admin, workspaces, messages, files, livekit, emails). **No `src/` file calls a Convex
function yet.** `src/main.tsx` only wraps the app in providers, and `src/lib/auth.ts` calls
`useConvexAuth`.

## Where code lives
```
src/
  main.tsx              # initTheme(), provider tree, top-level routes
  App.tsx               # ~1540 lines: all persisted state, handlers, screen switch, modals, toast
  types.ts              # Shared types, incl. WorkspaceScreen union
  index.css             # Tailwind 4 theme tokens, @utility clay-*, base rules
  data/mockData.ts      # Seed data + IMAGES paths
  views/                # One component per screen (Dashboard, Inbox, Music, VideoCall,
                        # DevZoneView, AdminViews, AuthView, Discover, Crew, Settings, ...)
  devzone/              # Dev Zone bridge: wasmBridge.ts (mount + events), morphDom.ts
  components/           # LeftSidebar, AdminLeftSidebar, TopHeader, Modals, ImagePickerModal,
                        # ChangeableImage, SafeImage, Icon, AuthShell, LocalAuthProvider,
                        # StorageUpload. There is NO components/ui folder.
  lib/                  # auth.ts, ui.ts (shared Tailwind class strings), posthog.tsx, theme.ts
  pages/                # Login.tsx (/login), AdminLogin.tsx (/admin/login), NotFound.tsx
  utils/                # workspaceLogic, musicLogic, musicEngine, imageLogic (+ *.test.ts)
  assets/images/*.jpg   # Avatars and banners
convex/                 # schema.ts + functions (see AGENTS.md); convex.config.ts uses Resend
public/wryxos_web.wasm  # Rust-compiled UI for the Dev Zone
docs/ROADMAP.md         # Old proposal for a Node/Express + MySQL rewrite. Not current code.
design/prompt.txt       # Design brief
nginx.conf              # Production nginx config for the static build
```

Images use root-relative URLs like `/src/assets/images/...` (`IMAGES` in
`src/data/mockData.ts`). Vite serves them in dev; the `copy-unbundled-src-assets` plugin in
`vite.config.ts` copies them into `dist` on build. Keep that plugin.

## Commands
```bash
pnpm install      # Dependencies
pnpm dev          # Vite dev server (5173 or the next free port)
pnpm typecheck    # tsc -b — the check to run after a change
pnpm build        # tsc -b && vite build
pnpm preview      # Preview the production build
npx convex dev    # Only if convex/ changes (needs a deployment)
```
No lint script. There is no working test command: `node --test src/utils/` fails with
`ERR_MODULE_NOT_FOUND` because the `*.test.ts` files import `./workspaceLogic` without an
extension. Verify changes with `pnpm typecheck`.

Deploy: `pnpm build`, copy `dist/` to the server, and use `nginx.conf` (SPA fallback, gzip,
asset caching, `/healthz`). It expects files in `/var/www/wryxhub`.

## Screens and navigation
- Routes live in `src/main.tsx`:
  - `/` and `/app` → `<App />`
  - `/admin`, `/admin/users`, `/admin/moderation`, `/admin/streams` → `<App initialScreen="admin-…" />`
  - `/login` → `pages/Login.tsx`
  - `/admin/login` → `pages/AdminLogin.tsx` (admins only)
  - `*` → `pages/NotFound.tsx`
- Inside the app there is no `Routes`; `state.activeScreen` (`WorkspaceScreen` in
  `src/types.ts`) picks the view. `navigate()` pushes `/app` or `/admin` with
  `history.replaceState` so the URL matches the screen.
- Add a screen: extend `WorkspaceScreen`, add `views/X.tsx`, branch on `state.activeScreen`
  in `App.tsx`.
- `views/AuthView.tsx` holds the in-app `sign-in` / `sign-up` mock screens.
  `pages/Login.tsx` is the route-based page with the `AuthShell` layout.
- `pages/AdminLogin.tsx` is the separate admin sign-in. In Clerk mode it requires
  `publicMetadata.role = "admin"`; in local mode only `admin@admin.com` / `password` works.
  `/admin` itself is not guarded, so the gate lives in that page only.
- Import Clerk's `SignIn` statically. Loading it inside `useEffect` breaks hook order and
  throws "Element type is invalid".
- Auth pages use Tailwind classes only. Shared class strings live in `src/lib/ui.ts`
  (`fieldGroup`, `fieldInput`, `solidButton`, `authDivider`, ...).
- `dev-zone` renders `views/DevZoneView.tsx` across the center and right columns
  (`lg:col-span-2`). The screens (boot, hub, OS desktop) come from Rust:
  `public/wryxos_web.wasm` renders HTML, `src/devzone/wasmBridge.ts` morphs it into the host
  and sends clicks, inputs and submits back to Rust. The Rust source is NOT in this repo; to
  change that UI you must rebuild the crate and replace the `.wasm`. Its HTML uses
  `material-symbols-outlined` spans and `light-*` / `dark:*` token pairs, so both token sets
  must stay in `src/index.css`. Its theme toggle switches the shared `dark` class on `<html>`,
  so it affects the rest of the app.

## Auth modes (important)
`src/main.tsx` picks a mode from env vars:
1. `VITE_CONVEX_URL` + `VITE_CLERK_PUBLISHABLE_KEY` set → Clerk + Convex (production).
2. Only `VITE_CONVEX_URL` → Convex + `LocalAuthProvider`.
3. Neither → pure localStorage mode with `LocalAuthProvider`.

**Current state:** `.env.local` sets `VITE_CONVEX_URL` and has the Clerk keys commented out,
so `pnpm dev` runs in **mode 2**. The demo credentials `admin@admin.com` / `password` work in
modes 2 and 3. Set `VITE_CLERK_PUBLISHABLE_KEY` to switch to Clerk. Never commit secrets.
`src/lib/auth.ts` is the single auth hook used by views; it reads the `freebuff-session` key.

## Conventions
- TypeScript strict with `noUnusedLocals` / `noUnusedParameters`. `verbatimModuleSyntax` is off.
- The `@/` alias points at `src/`. Both `@/...` and relative imports work; match the file you
  edit.
- Style only with Tailwind utilities. Use the theme tokens in `src/index.css`
  (`--color-dark-*`, `--font-*`, `--text-*`, `--spacing-gutter-*`, `--radius-*`) and the
  `clay-*` utilities. Do not hard-code new colors.
- The `clay-*` shadows are `@utility` definitions, so variants such as `hover:clay-card` work.
  Add new surface styles the same way.
- Material Symbols need the `font-material` token from `@theme` plus
  `[font-feature-settings:"liga"]`; `Icon.tsx` applies both.
- Icons are Material Symbols names via `src/components/Icon.tsx`. lucide-react is also
  installed and used in `Login.tsx`.
- Before writing Convex code, read `node_modules/convex/docs/what-to-use-when.md` (see
  `AGENTS.md`). Gate new Convex calls on a real deployment.

## Gotchas
- `App.tsx` owns almost all state; most handlers and persistence live there.
- State loads once at start and saves on every change. A bad shape under
  `wryxhub_workspace_v3` sticks; clear that key to reset the demo.
- Other localStorage keys: `freebuff-session` (auth), `freebuff-theme` (app theme),
  `wryx-theme` (Dev Zone theme).
- Music never autoplays (browser rules). `musicEngine.ts` uses Web Audio and falls back to
  HTMLAudio. Uploaded tracks use `blob:` URLs that break on reload.
- `README.md` is UTF-16 and describes an old Node/Express/MySQL stack.
  `IMPLEMENTATION_PLAN.md` and `docs/ROADMAP.md` are old plans. Do not treat any of these as
  current.
- `AGENTS.md` is partly stale: it lists `src/components/ui/`, `src/pages/admin/`,
  `src/lib/convex.ts` and `src/lib/localAuth.ts`, none of which exist. Auth helpers are in
  `src/components/LocalAuthProvider.tsx` and `src/lib/auth.ts`.
- `convex/auth.config.ts` needs a real Clerk domain before Convex auth works.
- `vite.config.ts` ignores `**/.tmp-chrome/**` and `**/.tmp-*/**` in the watcher because
  Windows locks those files (EBUSY).
- Dev shell is Git Bash on Windows. Use POSIX commands and forward-slash paths.
