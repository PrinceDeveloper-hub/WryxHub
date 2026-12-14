# WryxHub — Agent Instructions

## What this is
Single-package Vite app (React 19 + TypeScript + Tailwind 4). Public guest site + signed-in workspace with zones, chat, calls, stream replays, music lounge, Dev Zone (Rust WASM), and admin console. **Not a monorepo** — ignore `package-lock.json` and `pnpm-workspace.yaml` (build allowlists only).

Signed-in data is **mock state in localStorage** (`wryxhub_workspace_v4`), seeded from `src/data/mockData.ts`. The `convex/` backend has a full schema and functions, now being wired with Clerk auth. Convex functions are called from the frontend via `useBackend()` hook.

## Commands (repo root, Git Bash on Windows)

```bash
pnpm install        # dependencies
pnpm dev            # Vite at http://localhost:5173
pnpm typecheck      # tsc -b (the ONLY automated gate)
pnpm test           # tsx --test src/utils/*.test.ts
pnpm build          # tsc -b && vite build — real gate
pnpm preview        # preview production build
npx convex dev      # separate terminal; pushes schema/functions to Convex
```

- No lint, format, or CI script. A chunk >500 kB warning during build is expected.
- `src/utils/*.test.ts` use `node:test` via `tsx`. Bare `node --test` fails on Node 26 (extensionless imports).
- If `pnpm` command looks empty or `NativeCommandError`, check `cmd /c "pnpm typecheck & echo EXIT=%ERRORLEVEL%"` — tsc writes banner to stderr even on success.
- `sed`/`head` unavailable; use `node -e` or PowerShell for text edits.
- Deploy: `pnpm build`, copy `dist/` to `/var/www/wryxhub`, use root `nginx.conf` (SPA fallback, gzip, asset caching, `/healthz`).

## Key Architecture

```
src/
  main.tsx              # initTheme(), providers, ALL routes and guards
  App.tsx               # ~1500 lines: all workspace state, handlers, screen switch, modals
  types.ts              # shared types, incl. WorkspaceScreen union
  index.css             # Tailwind 4 @theme tokens, clay-* utilities, base rules
  data/mockData.ts      # seed zones, messages, replays + IMAGES paths
  views/                # one component per screen (Dashboard, Inbox, Music, VideoCall,
                        # DevZone, AdminViews, Crew, Discover, Settings, Streams, Overview,
                        # ReplayPlayer, AuthView)
  pages/                # Login.tsx, AdminLogin.tsx, NotFound.tsx, guest/ site pages
  components/           # sidebars, TopHeader, Modals, AuthShell, LocalAuthProvider, Icon,
                        # SafeImage, ChangeableImage, ImagePickerModal, StorageUpload, guest/,
                        # auth/ClerkSignInForm.tsx, ClerkSignUpForm.tsx
  hooks/useTheme.ts     # theme state + persistence
  devzone/              # wasmBridge.ts (mount + events), morphDom.ts
  lib/                  # auth.ts, ui.ts, posthog.tsx, theme.ts, backend.ts, backendConvex.tsx,
                        # convexClient.ts
  utils/                # zoneLogic, workspaceLogic, musicLogic, musicEngine, imageLogic, galleryLogic
  assets/images/*.jpg   # avatars and banners
convex/                 # schema, auth.config.ts (Clerk JWT), convex.config.ts, functions
public/wryxos_web.wasm  # Rust-compiled UI for Dev Zone
```

- `@/` alias → `src/`. `components.json` points at non-existent `src/components/ui/` — **do not follow shadcn CLI assumptions**.
- Images use root-relative URLs `/src/assets/images/...` (`IMAGES` in `mockData.ts`). `vite.config.ts` plugin `copy-unbundled-src-assets` copies them to `dist` on build — **keep it**.

## Routes (all in `src/main.tsx`)

- Guest site under `GuestLayout`: `/` (Launchpad), `/manifesto`, `/arsenal`, `/signal`.
- `/login` → `AuthView` (wired to Clerk/local auth), honors `?next=`, lands on `/app` (admins too).
- `/admin/login` → separate admin-only page using `AuthShell`; discards member session.
- `/app` → `<App />` inside `RequireAuth` (guests → `/login`).
- `/app/zones/:zoneSlug` → `<App />` opened on that zone. Missing/archived/private zone shows in-app fallback.
- `/admin/*` → `<App />` inside `RequireAuth admin` (non-admins → `/app`, guests → `/admin/login`).
- `ADMIN_SCREENS` maps `/admin`, `/admin/users`, `/admin/moderation`, `/admin/streams` to initial screen.
- `*` → `NotFound`.

Inside workspace: `state.activeScreen` (`WorkspaceScreen`) picks the view. `selectZone()` pushes `/app/zones/<slug>`, `navigate()` replaces path with `/app` or `/admin`, `popstate` listener maps path back to screen/zone. Subpaths like `/admin/users` only set first screen — **not live routes**.

**To add a screen:** extend `WorkspaceScreen` in `src/types.ts`, add `src/views/X.tsx`, add branch in `App.tsx`, optionally `ADMIN_SCREENS` in `main.tsx` + `ADMIN_PATH_SCREENS` in `App.tsx`.

## Auth (Clerk or Local Fallback)

`VITE_CLERK_PUBLISHABLE_KEY` selects the auth implementation at build time (`src/lib/auth.ts` exports one `useAuth` either way, so hook order is stable):

- **Clerk mode** (key set): `src/main.tsx` mounts `ClerkProvider` + `ConvexProviderWithClerk`. Login pages are **our own forms**, not Clerk's prebuilt cards: `src/pages/Login.tsx` renders `src/components/auth/ClerkSignInForm.tsx` / `ClerkSignUpForm.tsx`, which drive `useSignIn()` / `useSignUp()` from `@clerk/react` v6 headlessly. Includes password sign-in, Device Trust (`needs_client_trust`) and MFA second factors (email/SMS code, authenticator, backup code). `/admin/login` reuses the same sign-in form and checks the role. Routes guarded by `RequireAuth` (`/`, `/app` need session; `/admin/*` needs `role === "admin"`). Demo accounts in Clerk dev instance (password `WryxHubDemo2026!`): `trishit@wryxhub.dev` (admin) and `member@wryxhub.dev` (member). Admin = `publicMetadata.role === "admin"` or email in `VITE_CLERK_ADMIN_EMAILS`. Convex trusts Clerk via `convex/auth.config.ts` (`CLERK_JWT_ISSUER_DOMAIN` on deployment + "convex" JWT template).
- **Local mode** (no Clerk key): `LocalAuthProvider` (localStorage); sign in with `admin@admin.com` / `password`. Files: `src/components/LocalAuthProvider.tsx`.

- Session key: `freebuff-session` (localStorage). **Never read the key directly** and **do not add a second auth context/key** — earlier split (`wryxhub.session` vs `freebuff-session`) blanked protected screens.
- `.env.local` (untracked) holds Convex/Filebase/Resend/PostHog/Clerk keys; `.env.example` lists names. **Only `VITE_*` reaches browser — never put secrets there.**

## Conventions

- TypeScript strict: `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch` — one unused import fails build.
- Import with `@/...` or relative paths; match the file you edit.
- Style **only** with Tailwind utilities + theme tokens in `src/index.css` (`--color-dark-*`, `--font-display`, gutter/radius tokens). Reuse `clay-panel`, `text-dark-*`, `font-label` and shared classes in `src/lib/ui.ts`. **Do not hard-code new colors.**
- `clay-*` shadows are `@utility` definitions → variants like `hover:clay-card` work.
- Icons = Material Symbols names via `src/components/Icon.tsx`; lucide-react also installed.
- Preserve **dark clay / pastel-gradient identity**. No generic dashboard styling.
- Before writing Convex code: read `node_modules/convex/docs/what-to-use-when.md`, then relevant guide in `node_modules/convex/docs/`. Version may differ from training data.
- `convex/schema.ts` is real schema; ignore tiny `schema` in `convex.json`. `convex/_generated/` is generated — **do not edit**.
- `npx convex dev` is separate from `pnpm dev`, pushes to deployment in `.env.local` (`CONVEX_DEPLOYMENT`), re-adds rules block in `CLAUDE.md` (commit it).

## Gotchas

- `App.tsx` owns almost all workspace state. Loads once at start, saves on every change. Bad shape under `wryxhub_workspace_v4` sticks — **clear that key to reset demo**.
- Other localStorage keys: `freebuff-session` (auth), `freebuff-theme` (initial paint), `wryxhub-theme` (mirrored by `useTheme`), `wryx-theme` (Dev Zone).
- Dev Zone (`views/DevZoneView.tsx`) renders from `public/wryxos_web.wasm`: Rust renders HTML, `wasmBridge.ts` morphs into host and sends clicks/inputs/submits back. **Rust source not in repo** — rebuild crate and replace `.wasm` to change that UI. Its theme toggle changes shared `dark` class on `<html>`, so both token sets must stay in `src/index.css`.
- Music never autoplays (browser rules). `musicEngine.ts` uses Web Audio + HTMLAudio fallback. Uploaded tracks use `blob:` URLs that break on reload.
- `README.md` describes older Express/MySQL/Drizzle/Socket.IO stack; `docs/ROADMAP.md` is old proposal. **Neither matches current code. Trust `package.json` and the code.**
- Legacy `clerkId` fields in schema are from earlier iteration; Convex now trusts Clerk JWT.
- `vite.config.ts` ignores `**/.tmp-chrome/**` and `**/.tmp-*/**` in dev watcher (Windows locks headless-Chrome files → EBUSY).
- Shell is Git Bash on Windows. Use POSIX commands and forward-slash paths (bash treats `\` as escape).