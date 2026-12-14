# WryxHub — Project Knowledge

## What this is
WryxHub is a demo communication and community workspace: zones, chat, voice/video calls,
stream replays, a music lounge, and an admin console. It is one React client. All data lives
in the browser in `localStorage` under `wryxhub_workspace_v3`, seeded from mock data, so the
app runs without a backend.

## Stack
React 19 · Vite 7 · TypeScript (strict) · Tailwind CSS 4 · framer-motion · lucide-react.
Package manager is **pnpm** (`pnpm-lock.yaml`). There is also an unused `package-lock.json`; ignore it.
Convex and Clerk packages are installed, and `convex/` holds schema and functions, but **no `src/`
file calls a Convex function**. `main.tsx` only wraps the app in providers.

## Where code lives
```
src/
  main.tsx              # initTheme(), provider tree (Clerk+Convex, Convex only, or local mock)
  App.tsx               # ~1500 lines: all persisted state, handlers, screen switch, modals, toast
  types.ts              # Shared types, incl. WorkspaceScreen union
  index.css             # Tailwind 4 theme tokens, @utility clay-*, base rules
  data/mockData.ts      # Seed data + IMAGES paths
  views/                # One component per screen (Dashboard, Inbox, Music, DevZoneView, AdminViews, AuthView, ...)
  devzone/              # WryxOS Dev Zone bridge: wasmBridge.ts (mount + events), morphDom.ts
  components/           # LeftSidebar, AdminLeftSidebar, TopHeader, Modals, ImagePickerModal,
                        # ChangeableImage, SafeImage, Icon (Material Symbols), LocalAuthProvider,
                        # AuthShell, StorageUpload
  lib/                  # auth.ts (unified auth hook), posthog.tsx, theme.ts
  pages/Login.tsx       # /login page (mock form or Clerk SignIn)
  pages/NotFound.tsx    # Custom 404 page (clay dark UI)
  utils/                # workspaceLogic, musicLogic, musicEngine, imageLogic  (+ node:test *.test.ts)
  assets/images/*.jpg   # Avatars and banners
convex/                 # Schema + functions (users, members, rooms, reports, files, livekit, resend)
design/                 # Only prompt.txt is left; the old HTML mockups were removed
docs/                   # Docs
nginx.conf              # Production nginx config for the static build
```

Images use root-relative URLs like `/src/assets/images/...` (`IMAGES` in `src/data/mockData.ts`).
Vite serves them in dev; the `copy-unbundled-src-assets` plugin in `vite.config.ts` copies them
into `dist` on build. Keep that plugin.

## Commands
```bash
pnpm install      # Dependencies
pnpm dev          # Vite dev server (5173 or next free port)
pnpm typecheck    # tsc -b — the check to run after a change
pnpm build        # tsc -b && vite build
pnpm preview      # Preview production build
npx convex dev    # Only if the schema in convex/ changes (needs a deployment)
```
No lint script. No test runner script: the `*.test.ts` files use `node:test` (Node 26 supports TS)
and are not wired to `package.json`. Verify with `pnpm typecheck`.

Deploy: `pnpm build`, copy `dist/` to the server, and use `nginx.conf` (SPA fallback, gzip,
asset caching, `/healthz`). It expects the files in `/var/www/wryxhub`.

## Screens and navigation
- Routes live in `src/main.tsx`:
  - `/` and `/app` → `<App />`
  - `/admin`, `/admin/users`, `/admin/moderation`, `/admin/streams` → `<App initialScreen="admin-…" />`
  - `/login` → `pages/Login.tsx`
  - `/admin/login` → `pages/AdminLogin.tsx` (admins only)
  - `*` → `pages/NotFound.tsx` (404)
- Inside the app there is still no `Routes`; `state.activeScreen` (`WorkspaceScreen` in
  `src/types.ts`) picks the view. `navigate()` pushes `/app` or `/admin` with
  `history.replaceState` so the URL matches the screen.
- `views/AuthView.tsx` holds the in-app `sign-in` / `sign-up` mock screens. `pages/Login.tsx` is the
  route-based page with the `AuthShell` layout.
- `pages/AdminLogin.tsx` is the separate admin sign-in. In Clerk mode it requires
  `publicMetadata.role = "admin"` on the Clerk user; in local mode only `admin@admin.com` /
  `password` is accepted. `/admin` itself is not gated yet, so the gate lives in that page only.
- Import Clerk's `SignIn` statically. Loading it inside `useEffect` breaks the hook order and
  throws "Element type is invalid".
- Auth pages use Tailwind classes only. Shared class strings live in `src/lib/ui.ts`
  (`fieldGroup`, `fieldInput`, `solidButton`, `authDivider`, ...). `src/index.css` has no plain
  component classes.
- Add a screen: extend `WorkspaceScreen`, add `views/X.tsx`, branch on `state.activeScreen` in `App.tsx`.
- `dev-zone` renders `views/DevZoneView.tsx` across the center and right columns (`lg:col-span-2`).
  The screens (boot, hub, OS desktop) come from Rust: `public/wryxos_web.wasm` renders HTML,
  `src/devzone/wasmBridge.ts` morphs it into the host and sends clicks, inputs and submits back to
  Rust. The Rust source is NOT in this repo; to change the UI, rebuild the crate and replace the
  `.wasm`. The rendered HTML uses `material-symbols-outlined` spans (a Tailwind utility here) and
  `light-*` / `dark:*` token pairs, so both token sets stay in `src/index.css`. Its theme toggle
  switches the shared `dark` class on `<html>`, so it also affects the rest of the app.

## Auth modes (important)
`main.tsx` picks a mode from env vars:
1. `VITE_CONVEX_URL` + `VITE_CLERK_PUBLISHABLE_KEY` set → Clerk + Convex (production).
2. Only `VITE_CONVEX_URL` → Convex + `LocalAuthProvider`.
3. Neither → pure localStorage mode with `LocalAuthProvider`.

`.env.local` **already sets both variables**, so `pnpm dev` runs in Clerk mode by default. The demo
credentials `admin@admin.com` / `password` only work in a mode that uses `LocalAuthProvider`.
To force mock auth, remove/blank the two `VITE_*` keys in `.env.local` (do not commit secrets).

## Conventions
- TypeScript strict with `noUnusedLocals` / `noUnusedParameters`. `verbatimModuleSyntax` is off.
- The `@/` alias points at `src/`; `src/main.tsx`, `Login.tsx`, and `lib/` use it. Older files use
  relative imports. Both work.
- Style only with Tailwind utilities. Use the theme tokens in `src/index.css` (`--color-dark-*`,
  `--font-*`, `--text-*`, `--spacing-gutter-*`, `--radius-*`) and the `clay-*` utilities. Do not
  hard-code new colors.
- The `clay-*` shadows are defined with `@utility` in `src/index.css`. They are real Tailwind
  utilities, so `hover:clay-card` and other variants work. Add new surface styles the same way.
- Material Symbols need the `font-material` token (defined in `@theme`) plus
  `[font-feature-settings:"liga"]`; `Icon.tsx` already applies both.
- Icons are Material Symbols names via `src/components/Icon.tsx` (lucide is also installed and used
  in `Login.tsx`).
- Before writing Convex code, read `node_modules/convex/docs/what-to-use-when.md` (see `AGENTS.md`).
  Gate new Convex calls on a real deployment.

## Gotchas
- `App.tsx` owns almost all state; most handlers and persistence live there.
- State loads once at start and saves on every change. A bad shape under `wryxhub_workspace_v3` can
  stick; clear that key to reset the demo.
- Music never autoplays (browser rules). `musicEngine.ts` uses Web Audio and falls back to HTMLAudio.
  Uploaded tracks use `blob:` URLs that break on reload.
- `README.md` is UTF-16 and describes an old Node/Express/MySQL stack. `IMPLEMENTATION_PLAN.md` is an
  old plan. Do not treat either as current.
- `AGENTS.md` mentions `src/lib/localAuth.ts`; that file does not exist (the helpers are inside
  `src/components/LocalAuthProvider.tsx` and `src/lib/auth.ts`).
- `convex/auth.config.ts` needs a real Clerk domain before Convex auth works.
- Dev shell is Git Bash on Windows. Use POSIX commands and forward-slash paths.
