# WryxHub — Project Knowledge

## What this is
WryxHub is one Vite app: a public guest site plus a signed-in workspace with zones, chat,
calls, stream replays, a music lounge, an interactive "Dev Zone" rendered by a Rust WASM UI,
and an admin console. It is a single React client, not a monorepo.

Signed-in data is mock state in the browser (`localStorage` key `wryxhub_workspace_v3`),
seeded from `src/data/mockData.ts`. The `convex/` backend has a full schema and functions,
but no `src/` file calls `api.*` and Convex is mounted unauthenticated. Treat it as unused.

## Stack
React 19 · Vite 7 · TypeScript 5.9 (strict) · Tailwind CSS 4 · framer-motion · lucide-react ·
React Router 7 · Convex 1.51 (installed, not wired). Package manager is **pnpm**. Ignore the
stale `package-lock.json`. `pnpm-workspace.yaml` only holds build allowlists.

## Commands (repo root, Git Bash on Windows)
```bash
pnpm install      # dependencies
pnpm dev          # Vite at http://localhost:5173
pnpm typecheck    # tsc -b
pnpm test         # tsx --test src/utils/*.test.ts
pnpm build        # tsc -b && vite build — the real gate
pnpm preview      # preview the production build
```
- No lint, format, or CI script. A chunk >500 kB warning during build is expected.
- `src/utils/*.test.ts` use `node:test` and run through `tsx`. Bare `node --test` fails on
  Node 26 with `ERR_MODULE_NOT_FOUND` (extensionless imports), so keep the tsx runner.
- If a pnpm command looks empty or reports `NativeCommandError`, tsc writes its banner to
  stderr even on success. Check with `cmd /c "pnpm typecheck & echo EXIT=%ERRORLEVEL%"`.
- `sed`/`head` may be unavailable in this shell; use `node -e` or PowerShell for text edits.

Deploy is static: `pnpm build`, copy `dist/` to `/var/www/wryxhub`, use the root
`nginx.conf` (SPA fallback, gzip, asset caching, `/healthz`).

## Where code lives
```
src/
  main.tsx              # initTheme(), providers, all routes and guards
  App.tsx               # ~1500 lines: all workspace state, handlers, screen switch, modals
  types.ts              # shared types, incl. the WorkspaceScreen union
  index.css             # Tailwind 4 @theme tokens, clay-* utilities, base rules
  data/mockData.ts      # seed zones, messages, replays + IMAGES paths
  views/                # one component per screen (Dashboard, Inbox, Music, VideoCall,
                        # DevZone, AdminViews, Crew, Discover, Settings, Streams, Overview,
                        # ReplayPlayer, AuthView)
  pages/                # Login.tsx, AdminLogin.tsx, NotFound.tsx, guest/ site pages
  components/           # sidebars, TopHeader, Modals, AuthShell, LocalAuthProvider, Icon,
                        # SafeImage, ChangeableImage, ImagePickerModal, StorageUpload, guest/
  hooks/useTheme.ts     # theme state + persistence
  devzone/              # wasmBridge.ts (mount + events), morphDom.ts
  lib/                  # auth.ts, ui.ts, posthog.tsx, theme.ts
  utils/                # zoneLogic (slugs, access, create/repair zones), workspaceLogic,
                        # musicLogic, musicEngine, imageLogic, galleryLogic
  assets/images/*.jpg   # avatars and banners
convex/                 # schema and functions; not called from the frontend
public/wryxos_web.wasm  # Rust-compiled UI for the Dev Zone
```
There is no `src/components/ui/` folder, and `components.json` points at paths that do not
exist. Do not follow shadcn CLI assumptions. The `@/` alias points at `src/`.

Images use root-relative URLs such as `/src/assets/images/...` (`IMAGES` in
`src/data/mockData.ts`). The `copy-unbundled-src-assets` plugin in `vite.config.ts` copies them
into `dist` on build. Keep that plugin.

## Routes (all in `src/main.tsx`)
- Guest site under `GuestLayout`: `/` (Launchpad), `/manifesto`, `/arsenal`, `/signal`.
- `/login` renders `src/views/AuthView.tsx` (the "Welcome back" page) wired to local auth;
  it honors `?next=` and otherwise lands on `/app`, for admins too.
- `/admin/login` is the separate admin-only page using `src/components/AuthShell.tsx`. It
  discards a member session.
- `/app` → `<App />` inside `RequireAuth` (guests go to `/login`).
- `/app/zones/:zoneSlug` → `<App />` opened on that zone. Each zone has its own URL, data and
  members. A missing, archived or private zone (non-member) shows the in-app fallback card.
- `/admin/*` → `<App />` inside `RequireAdmin` (non-admins go to `/app`, guests to
  `/admin/login`). `ADMIN_SCREENS` maps `/admin`, `/admin/users`, `/admin/moderation`,
  `/admin/streams` to an initial screen.
- `*` → `pages/NotFound.tsx`.

Inside the workspace, `state.activeScreen` (`WorkspaceScreen`) picks the view. `selectZone()`
pushes `/app/zones/<slug>`, `navigate()` replaces the path with `/app` or `/admin`, and a
`popstate` listener maps the path back to a screen and zone. Subpaths such as `/admin/users`
only set the first screen; they are not live routes.

To add a screen: extend `WorkspaceScreen` in `src/types.ts`, add `src/views/X.tsx`, add a
branch in `App.tsx`, and optionally an `ADMIN_SCREENS` entry in `main.tsx` plus an
`ADMIN_PATH_SCREENS` entry in `App.tsx`.

## Zones
- `ZoneItem` (`src/types.ts`) holds `id`, `slug`, `name`, `description`, `visibility`,
  `createdBy`, `members`, `archivedAt` and the display fields. `INITIAL_ZONES` has the seven
  default zones; every new zone uses `createZone()`.
- Slugs are unique per workspace (`uniqueZoneSlug`). Renaming a zone keeps its slug so links
  stay valid. Duplicate names are rejected by `validateZoneName`.
- `canAccessZone`: public zones are open; private zones need membership or the creator.
  `canManageZone`: creator, zone Owner or zone Admin.
- Messages carry `zoneId`; `filterChannelMessages` and the send handler keep zones separate.
- Old saved zones are repaired on load by `normalizeZone`; duplicate slugs are made unique.
- `convex/zones.ts` and the `zones`/`zoneMembers`/`zoneInvitations`/`zoneMessages`/
  `zoneMessageReactions` tables hold the server API, following the same pattern as the rest of
  `convex/`. It is not wired to the frontend. Callers pass their own user key because there is
  no identity provider.

## Auth is local-only
- No Clerk or OAuth. `src/components/LocalAuthProvider.tsx` checks demo accounts and keeps the
  session in `localStorage` key `freebuff-session`.
- Screens call `useAuth()` from `src/lib/auth.ts`, a thin adapter. Never read the key directly
  and do not add a second auth context or storage key. An earlier split
  (`wryxhub.session` vs `freebuff-session`) blanked protected screens.
- Demo accounts: `admin@admin.com` / `password` (admin), `user@user.com` / `User@123` (user).
  Admin sign-in succeeds only for the admin account.
- Sign out lives in the sidebar profile menu and returns to `/login`.
- `src/main.tsx` wraps the app in `LocalAuthProvider`. When `VITE_CONVEX_URL` is set it also
  mounts `ConvexProviderWithAuth` with an adapter that reports `isAuthenticated: false` and
  returns a null token. Convex is never authenticated.
- `.env.local` is untracked and holds Convex/Filebase/Resend/PostHog keys; `.env.example` lists
  their names. Only `VITE_*` reaches the browser — never put secrets there.

## Conventions
- TypeScript strict with `noUnusedLocals`, `noUnusedParameters`,
  `noFallthroughCasesInSwitch`: one unused import fails the build.
- Import with `@/...` or relative paths; match the file you edit.
- Style only with Tailwind utilities and the theme tokens in `src/index.css` (`--color-dark-*`,
  `--font-display`, gutter/radius tokens). Reuse `clay-panel`, `text-dark-*`, `font-label` and
  the shared class strings in `src/lib/ui.ts`. Do not hard-code new colors.
- `clay-*` shadows are `@utility` definitions, so variants such as `hover:clay-card` work.
- Icons are Material Symbols names through `src/components/Icon.tsx`; lucide-react is also
  installed.
- Preserve the dark clay / pastel-gradient identity. Do not substitute generic dashboard
  styling.
- Before writing Convex code, read `node_modules/convex/docs/what-to-use-when.md`, then the
  relevant guide in `node_modules/convex/docs/`. This version may differ from training data.
  `convex/schema.ts` is the real schema; ignore the tiny `schema` object in `convex.json`.
  `convex/_generated/` is generated — do not edit it.
- `npx convex dev` is separate from `pnpm dev`, pushes to the deployment named by
  `CONVEX_DEPLOYMENT` in `.env.local`, and re-adds the rules block in `CLAUDE.md` (commit it).

## Gotchas
- `App.tsx` owns almost all workspace state. It loads once at start and saves on every change.
  A bad shape under `wryxhub_workspace_v3` sticks; clear that key to reset the demo.
- Other `localStorage` keys: `freebuff-session` (auth), `freebuff-theme` (initial paint) and
  `wryxhub-theme` (mirrored by `useTheme`), `wryx-theme` (Dev Zone).
- The Dev Zone renders `views/DevZoneView.tsx`. The screens come from `public/wryxos_web.wasm`:
  Rust renders HTML, `src/devzone/wasmBridge.ts` morphs it into the host and sends clicks,
  inputs and submits back. The Rust source is not in this repo; rebuild the crate and replace
  the `.wasm` to change that UI. Its theme toggle changes the shared `dark` class on `<html>`,
  so both token sets must stay in `src/index.css`.
- Music never autoplays (browser rules). `musicEngine.ts` uses Web Audio and falls back to
  HTMLAudio. Uploaded tracks use `blob:` URLs that break on reload.
- `README.md` describes an older Express/MySQL/Drizzle/Socket.IO stack and `docs/ROADMAP.md` is
  an old proposal. Neither matches the current code. Trust `package.json` and the code.
- Legacy `clerkId` fields and Clerk references in docs are dead; ignore them.
- `vite.config.ts` ignores `**/.tmp-chrome/**` and `**/.tmp-*/**` in the dev watcher because
  Windows locks those headless-Chrome files (EBUSY).
- The shell is Git Bash on Windows. Use POSIX commands and forward-slash paths: bash treats
  `\` as an escape.
