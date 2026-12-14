# WryxHub Project Knowledge

## What This Project Is
- Single-package Vite + React app (no workspace packages)
- Discord-style community/creator demo
- Screens switched by `activeScreen: WorkspaceScreen` state in `src/App.tsx`
- Data from `src/data/mockData.ts`
- React Router only used for auth/404 pages

The workspace is local-first: full mock state in the browser (`localStorage` key
`wryxhub_workspace_v4`), seeded from `src/data/mockData.ts`. When `VITE_CONVEX_URL` is set,
`src/lib/backendConvex.tsx` provides a `useBackend()` bridge so messages, inbox threads,
zones and calls are also written to Convex and streamed back live. Without it, the no-op
backend in `src/lib/backend.ts` keeps every screen working from local state.

## Stack
React 19 · Vite 7 · TypeScript 5.9 (strict) · Tailwind CSS 4 · framer-motion · lucide-react ·
React Router 7 · Clerk (`@clerk/react` v6) · Convex 1.51 · PostHog. Package manager is
**pnpm** (lockfile `pnpm-lock.yaml`). Ignore the stale `package-lock.json`.
`pnpm-workspace.yaml` only holds build allowlists (e.g. `livekit-server-sdk`).

## Commands
| Command | Description |
|---|---|
| `pnpm dev` | Vite dev server |
| `pnpm build` | `tsc -b && vite build` |
| `pnpm typecheck` | `tsc -b` — the only automated gate |
| `npx convex dev` | Separate terminal; pushes schema/functions |

**Note:** No lint or test script. Do not invent `pnpm test`/`pnpm lint`; use `pnpm typecheck` instead.

## Key Code Locations
- `src/App.tsx` — root state: navigation, toasts, modals, every screen's callbacks
- `src/views/*.tsx` — screen components
- `src/components/` — shell (`TopHeader`, `LeftSidebar`, `MotionShell`) and UI primitives
- `src/data/mockData.ts` — all demo content/seed state. Mutations go through `setState` in `App.tsx`; no store/query layer/API client
- `src/types.ts` — shared interfaces, source of truth for shapes
- `convex/` — schema, `auth.config.ts` (Clerk JWT), `convex.config.ts`, functions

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
  lib/                  # auth.ts, ui.ts, posthog.tsx, theme.ts, backend.ts (bridge types +
                        # no-op), backendConvex.tsx (live Convex bridge), convexClient.ts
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

Deploy is static: `pnpm build`, copy `dist/` to `/var/www/wryxhub`, use the root
`nginx.conf` (SPA fallback, gzip, asset caching, `/healthz`).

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
  `canManageZone`: creator, zone Owner or zone Admin. Seeded zones use
  `DEMO_OWNER_EMAIL = 'user@user.com'`, so edit/archive/remove controls stay hidden when you
  sign in locally as `admin@admin.com`. That is expected, not a broken UI.
- Messages carry `zoneId`; `filterChannelMessages` and the send handler keep zones separate.
- Old saved zones are repaired on load by `normalizeZone`; duplicate slugs are made unique.
- `convex/zones.ts` and the `zones`/`zoneMembers`/`zoneInvitations`/`zoneMessages`/
  `zoneMessageReactions` tables hold the server API. `src/lib/backendConvex.tsx` maps Convex rows
  to `ZoneItem`; that table stores only display fields, so `slug`, `visibility`, `createdBy` and
  `members` are rebuilt there with demo defaults from `src/utils/zoneLogic.ts`
  (`slugifyZoneName`, `DEMO_OWNER_EMAIL`, `createZoneMembers`). Server callers pass their own
  user key; Convex does not derive identity from a Clerk token for zone writes.

## Auth is Clerk or local fallback
- `VITE_CLERK_PUBLISHABLE_KEY` picks the implementation once at build time. `src/lib/auth.ts`
  exports a single `useAuth` either way, so hook order never changes.
- **Clerk mode** (key set): `src/main.tsx` mounts `ClerkProvider` + `ConvexProviderWithClerk`.
  Login pages are our own forms, not Clerk's prebuilt cards: `src/pages/Login.tsx` renders
  `src/components/auth/ClerkSignInForm.tsx` / `ClerkSignUpForm.tsx`, which drive `useSignIn()` /
  `useSignUp()` headlessly (password, Device Trust `needs_client_trust`, MFA code/authenticator/
  backup code). Convex trusts Clerk through `convex/auth.config.ts` (`CLERK_JWT_ISSUER_DOMAIN` on
  the deployment plus a "convex" JWT template).
- Admin = `publicMetadata.role === "admin"` or an email listed in `VITE_CLERK_ADMIN_EMAILS`.
  Clerk demo accounts (password `WryxHubDemo2026!`): `trishit@wryxhub.dev` (admin) and
  `member@wryxhub.dev` (member).
- **Local mode** (no Clerk key): `src/components/LocalAuthProvider.tsx` checks demo accounts and
  keeps the session in `localStorage` key `freebuff-session`. Sign in with
  `admin@admin.com` / `password`.
- Screens call `useAuth()` from `src/lib/auth.ts`, a thin adapter. Never read the session key
  directly and do not add a second auth context or storage key. An earlier split
  (`wryxhub.session` vs `freebuff-session`) blanked protected screens.
- The Clerk dev instance marks username and phone as required and enforces a 15-character
  password, so the sign-up form asks for both. SMS verification needs a provider configured
  on the instance. Seeded demo accounts skip email/SMS/Device Trust because those attributes
  were created as reserved through the Backend API.
- Sign out lives in the sidebar profile menu and returns to `/login`.
- `.env.local` is untracked and holds Convex/Filebase/Resend/PostHog/Clerk keys;
  `.env.example` lists their names. Only `VITE_*` reaches the browser — never put secrets there.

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
  A bad shape under `wryxhub_workspace_v4` sticks; clear that key to reset the demo. Blob URLs
  are stripped when saving because they do not survive a reload.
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