# WryxHub — Project Knowledge

## What this is
WryxHub is one Vite app: a public guest site plus a signed-in workspace with zones, chat,
voice/video calls, stream replays, a music lounge, an interactive "Dev Zone" driven by a WASM
UI, and an admin console. It is a single React client, not a monorepo. Signed-in data is mock
state kept in the browser in `localStorage` under `wryxhub_workspace_v3`, seeded from
`src/data/mockData.ts`. The `convex/` backend exists but no `src/` file imports `convex/react`
or `api`, so treat it as unconnected.

## Stack
React 19 · Vite 7 · TypeScript 5.9 (strict) · Tailwind CSS 4 · framer-motion · lucide-react ·
React Router 7 · Convex 1.51 (installed, not wired). Package manager is **pnpm**. Ignore the
stale `package-lock.json`.

## Commands (repo root)
```bash
pnpm install      # dependencies
pnpm dev          # Vite at http://localhost:5173
pnpm typecheck    # tsc -b — run this after a change
pnpm build        # tsc -b && vite build — the real gate
pnpm preview      # preview the production build
```
No lint script. No test script. Do not run bare `node --test src/utils/*.test.ts`: those files
use extensionless imports and fail on Node 26 with `ERR_MODULE_NOT_FOUND`. Use
`pnpm typecheck` to verify changes. Only touch `npx convex dev` when `convex/` changes and a
deployment is configured.

Deploy: `pnpm build`, then copy `dist/` to `/var/www/wryxhub` and use `nginx.conf` (SPA
fallback, gzip, asset caching, `/healthz`).

## Where code lives
```
src/
  main.tsx              # initTheme(), provider tree, all routes
  App.tsx               # ~1520 lines: all workspace state, handlers, screen switch, modals, toast
  types.ts              # shared types, incl. the WorkspaceScreen union
  index.css             # Tailwind 4 @theme tokens, clay-* utilities, base rules
  data/mockData.ts      # seed zones, messages, replays + IMAGES paths
  views/                # one component per screen (Dashboard, Inbox, Music, VideoCall,
                        # DevZone, Admin, Crew, Discover, Settings, Streams, Overview, Replay)
  pages/                # Login.tsx, AdminLogin.tsx, NotFound.tsx, guest/ site pages
  components/           # sidebars, TopHeader, Modals, AuthShell, LocalAuthProvider, Icon,
                        # SafeImage, ChangeableImage, ImagePickerModal, StorageUpload, guest/
  hooks/                # useTheme.ts
  devzone/              # wasmBridge.ts (mount + events), morphDom.ts
  lib/                  # auth.ts, ui.ts, posthog.tsx, theme.ts
  utils/                # zoneLogic (slugs, access, create/repair zones), workspaceLogic,
                        # musicLogic, musicEngine, imageLogic, galleryLogic
  assets/images/*.jpg   # avatars and banners
convex/                 # schema and functions; not called from the frontend
public/wryxos_web.wasm  # Rust-compiled UI for the Dev Zone
```
There is no `src/components/ui/` folder. The `@/` alias points at `src/`.

Images use root-relative URLs such as `/src/assets/images/...` (`IMAGES` in
`src/data/mockData.ts`). Vite serves them in dev; the `copy-unbundled-src-assets` plugin in
`vite.config.ts` copies them into `dist` on build. Keep that plugin.

## Routes (all in `src/main.tsx`)
- Guest site: `/` (Launchpad), `/manifesto`, `/arsenal`, `/signal`, under `GuestLayout`.
- `/login` renders the original "Welcome back" page (`src/views/AuthView.tsx`) wired to local
  auth; it switches between sign-in and sign-up in place. `/admin/login` is the separate admin
  page using `src/components/AuthShell.tsx`.
- `/app` → `<App />` inside `RequireAuth`. Sign-in lands here, for admins too; `/admin/*`
  stays a separate URL.
- `/app/zones/:zoneSlug` → `<App />` opened on that zone. Each zone has its own page,
  data, members and URL. Refresh and direct links work; back/forward follow the address bar.
  A missing, archived or private zone (non-member) shows the in-app fallback card.
- `/admin/*` → `<App />` inside `RequireAdmin`; `ADMIN_SCREENS` maps `/admin`, `/admin/users`,
  `/admin/moderation`, `/admin/streams` to an initial screen. A member without the admin role
  goes to `/app`; a guest goes to `/admin/login`.
- `*` → `pages/NotFound.tsx`.

Inside the workspace `state.activeScreen` (`WorkspaceScreen`) picks the view. `selectZone()`
pushes `/app/zones/<slug>`, `navigate()` replaces the path with `/app` or `/admin`, and a
`popstate` listener maps the path back to a screen and zone. Subpaths such as `/admin/users`
only set the first screen, they are not live routes.

To add a screen: extend `WorkspaceScreen` in `src/types.ts`, add `src/views/X.tsx`, add a
branch in `App.tsx`, and optionally an `ADMIN_SCREENS` entry for a deep link.

## Zones
- `ZoneItem` (`src/types.ts`) holds `id`, `slug`, `name`, `description`, `visibility`,
  `createdBy`, `members`, `archivedAt` and the existing display fields. The seven default zones
  are in `INITIAL_ZONES`; every new zone uses the same `createZone()` helper.
- Slugs are unique per workspace (`uniqueZoneSlug`). Renaming a zone keeps its slug so links
  stay valid. Duplicate names are rejected by `validateZoneName`.
- `canAccessZone`: public zones are open; private zones need membership or the creator.
  `canManageZone`: creator, zone Owner or zone Admin. The Manage modal and delete/archive
  handlers use these checks.
- Messages carry `zoneId`; `filterChannelMessages` and the send handler keep zones separate.
- Old saved zones are repaired on load by `normalizeZone` (adds slug, visibility, members)
  and duplicate slugs are made unique.
- Backend: `convex/zones.ts` and the `zones`/`zoneMembers`/`zoneInvitations`/`zoneMessages`/
  `zoneMessageReactions` tables in `convex/schema.ts` hold the server API (create, read, update,
  archive, delete, membership, invites, messages, replies, reactions). It follows the same
  pattern as the rest of `convex/` and is **not wired to the frontend** yet; the running app
  still persists workspace state in `localStorage`. Callers pass their own user key because no
  identity provider is configured.

## Auth is local-only
- No Clerk or OAuth. `src/components/LocalAuthProvider.tsx` checks demo accounts and keeps the
  session in `localStorage` key `freebuff-session`.
- Screens call `useAuth()` from `src/lib/auth.ts`; that is a thin adapter. Never read the key
  directly and do not add a second auth context or storage key.
- Demo accounts: `admin@admin.com` / `password` (admin), `user@user.com` / `User@123` (user).
  Admin sign-in succeeds only for the admin account.
- Sign out lives in the sidebar profile menu and returns to `/login`. The sidebar no longer
  has the old Admin / Sign In footer buttons. `navigate()` blocks `admin-*` screens for
  non-admin users.
- `src/main.tsx` wraps the app in `LocalAuthProvider`. When `VITE_CONVEX_URL` is set it also
  mounts `ConvexProviderWithAuth` with a local adapter that reports
  `isAuthenticated: false` and returns no token. Convex is never authenticated.
- `.env.local` holds real keys (Convex, Filebase, Resend). Never commit it.

## Conventions
- TypeScript strict with `noUnusedLocals` and `noUnusedParameters`: one unused import fails
  the build.
- Import with `@/...` or relative paths; match the file you edit.
- Style only with Tailwind utilities and the theme tokens in `src/index.css` (`--color-dark-*`,
  `--font-display`, gutter/radius tokens). Reuse `clay-panel`, `text-dark-*`, `font-label` and
  the shared class strings in `src/lib/ui.ts`. Do not hard-code new colors.
- `clay-*` shadows are `@utility` definitions, so variants such as `hover:clay-card` work. Add
  new surface styles the same way.
- Icons are Material Symbols names through `src/components/Icon.tsx`; it applies the
  `font-material` token and the `ligatures` feature setting. lucide-react is also installed.
- Preserve the dark clay / pastel-gradient identity. Do not substitute generic dashboard
  styling.
- Before writing Convex code, read `node_modules/convex/docs/what-to-use-when.md`, then the
  relevant guide in `node_modules/convex/docs/`. This version may differ from training data.

## Gotchas
- `App.tsx` owns almost all workspace state. State loads once at start and saves on every
  change. A bad shape under `wryxhub_workspace_v3` sticks; clear that key to reset the demo.
- Other `localStorage` keys: `freebuff-session` (auth), `freebuff-theme` and `wryx-theme`
  (themes).
- `dev-zone` renders `views/DevZoneView.tsx`. The screens come from `public/wryxos_web.wasm`:
  Rust renders HTML, `src/devzone/wasmBridge.ts` morphs it into the host and sends clicks,
  inputs and submits back. The Rust source is not in this repo; rebuild the crate and replace
  the `.wasm` to change that UI. Its theme toggle changes the shared `dark` class on `<html>`,
  so both token sets must stay in `src/index.css`.
- Music never autoplays (browser rules). `musicEngine.ts` uses Web Audio and falls back to
  HTMLAudio. Uploaded tracks use `blob:` URLs that break on reload.
- `README.md` describes an older Node/Express/MySQL stack and `docs/ROADMAP.md` is an old
  proposal. Neither matches the current code.
- `vite.config.ts` ignores `**/.tmp-chrome/**` and `**/.tmp-*/**` in the dev watcher because
  Windows locks those files (EBUSY).
- The shell is Git Bash on Windows. Use POSIX commands and forward-slash paths. `sed` and
  `head` are not available; use `node -e` or PowerShell for text edits.
