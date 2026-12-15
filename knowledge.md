# WryxHub Project Knowledge

## What This Project Is
- Single-package Vite + React app (no workspace packages)
- Discord-style community/creator demo
- Screens switched by `activeScreen: WorkspaceScreen` state in `src/App.tsx`
- Data from `src/data/mockData.ts`
- React Router only used for auth/404 pages

The workspace is local-first: full mock state in the browser (`localStorage`, one bucket per
account under `wryxhub_workspace_v6:<accountId>`), seeded from `src/data/mockData.ts`. When
`VITE_CONVEX_URL` is set,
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
| `pnpm typecheck` | `tsc -b` — the main automated gate |
| `pnpm test` | `tsx --test src/utils/*.test.ts` — 20 unit tests, no DOM |
| `pnpm preview` | Serve the built `dist/` |
| `npx convex dev` | Separate terminal; pushes schema/functions |

**Note:** There is no lint script. Do not invent `pnpm lint`. Use `pnpm typecheck` and
`pnpm test`. Tests live next to the logic they cover in `src/utils/` (Node's built-in
`node:test`, not Vitest): `workspaceLogic`, `musicLogic`, `zoneLogic`, `imageLogic`.
All 20 pass as of this writing.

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

To add a screen: extend `WorkspaceScreen` in `src/types.ts`, add its URL in
`src/routes/paths.ts` (`PAGE_PATHS` and `PATH_TO_SCREEN`), add `src/views/X.tsx`, add a
`lazy()` import and a render branch in `App.tsx`, and (for admins) an `ADMIN_PATHS` entry.

## Routing, layout and screen isolation

Every page and every zone has its own URL. `src/routes/paths.ts` is the single map:
`/overview`, `/inbox`, `/discover`, `/crew`, `/streams`, `/streams/<replayId>`, `/music`,
`/dev-zone`, `/call`, `/settings`, `/admin[/users|/moderation|/streams]`, and
`/zones/<slug>` (plus `/zones/study/<chat|files|ai-tutor|center>`). Old `/app` and
`/app/zones/<slug>` links redirect.

- `src/main.tsx` registers the public/auth routes and one `WorkspaceRoute` catch-all, so
the workspace instance never remounts when the URL changes. `resolveRoute()` decides
whether a path is a workspace page or the 404 page.
- `src/App.tsx` owns the state. An effect reads the path and sets `activeScreen`,
`activeZoneId`, `activeReplayId` and the Study sub-tab; `navigate()` and `selectZone()`
write the URL and let that effect move the screen. Do not set `activeScreen` as the only
way to navigate.
- `src/layouts/AppShell.tsx` is the persistent layout: mobile zone panel, `LeftSidebar` or
`AdminLeftSidebar`, and the workspace grid. The shell is locked to the viewport
(`h-screen overflow-hidden`); only inner panes scroll (`flex-1 min-h-0 overflow-y-auto`).
- Every view is imported with `React.lazy` in `App.tsx`, so each screen is its own chunk.
`ScreenErrorBoundary` wraps the active screen, so one broken module cannot take down the
other routes.

## Dev Zone / WryxOS

The Dev Zone desktop runs as normal TypeScript in `src/devzone/wryxos/`. It is a small
operating system: boot screen, lock screen, wallpaper, dock, desktop icons, draggable
windows with minimize/maximize/close, a taskbar, notifications and nine apps.

```
WryxOS.tsx        shell: phases, window manager, taskbar, notifications
Window.tsx        draggable window frame (clamped to the desktop)
apps.ts           AppId union + dock metadata
vfs.ts            in-memory file system (port of wryxos/src/fs.rs)
terminal.ts       command engine (port of wryxos/src/terminal.rs)
apps/*.tsx        Terminal, Files, Editor, Browser, Music, Paint,
                  Calculator, Task Manager, Settings
```

All apps share one `VirtualFileSystem`, so a file saved in the Editor appears in Files and
the Terminal. `src/views/DevZoneView.tsx` renders `WryxOS` and the route is lazy, so no
other page loads this code (`DevZoneView` is its own ~52 kB chunk).

The old WASM path still exists in `src/devzone/wasmBridge.ts`, but
`public/wryxos_web.wasm` is a 1.7 KB placeholder: it exports `wryx_out_ptr` as a
**WebAssembly global** (the Rust source exports a function), never sets the pointer and
renders empty HTML. That is what threw `this.exports.wryx_out_ptr is not a function`.
The bridge accepts both shapes, checks the required exports, and throws a readable error
when the module renders nothing. Rebuilding the Rust crate needs Rust with the
`wasm32-unknown-unknown` target plus `wasm-pack`: `pnpm build:wasm`.

## Calls: direct vs group

- 1-on-1 calls from Inbox use `src/views/DirectCallView.tsx` (compact card, mic/camera/
screen-share dock, DM drawer) with browser `getUserMedia`/`getDisplayMedia`. Screen is
`direct-call`.
- `VideoCallView` is only for group calls and zone voice channels; it uses Jitsi through
`backend.actions.getJitsiConfig` (`JITSI_DOMAIN` + `JITSI_JWT_SECRET` on the deployment).
When Jitsi is not configured, `LocalMediaStage` shows the local camera/avatar instead of a
blocking "Call media is not configured" panel.

## HTTP API

`convex/http.ts` (served on `<deployment>.convex.site`) exposes `/api/overview`, `/api/inbox`,
`/api/discover`, `/api/crew`, `/api/streams`, `/api/music`, `/api/settings`, `/api/admin` and
`/api/zones/<zoneId>/messages|settings`, `/api/zones/gaming/parties`,
`/api/zones/study/files|ai-tutor`, `/api/zones/dev/wryxos/init`. Handlers without a table
return `501 not_implemented`. The typed client is `src/api/client.ts`; it is active only
when `VITE_API_BASE_URL` is set, otherwise the app keeps using local demo state.

## Zones
- `ZoneItem` (`src/types.ts`) holds `id`, `slug`, `name`, `description`, `visibility`,
  `createdBy`, `members`, `archivedAt` and the display fields. `INITIAL_ZONES` has the seven
  default zones; every new zone uses `createZone()`.
- Slugs are unique per workspace (`uniqueZoneSlug`). Renaming a zone keeps its slug so links
  stay valid. Duplicate names are rejected by `validateZoneName`.
- `canAccessZone`: public zones are open; private zones need membership or the creator.
  `canManageZone`: creator, zone Owner or zone Admin. A fresh account's default zones are
  rewritten by `createFreshState()` to be owned by that account, so edit/archive/remove
  controls work on the account's own zones.
- Messages carry `zoneId`; `filterChannelMessages` and the send handler keep zones separate.
- Old saved zones are repaired on load by `normalizeZone`; duplicate slugs are made unique.
- `convex/zones.ts` and the `zones`/`zoneMembers`/`zoneInvitations`/`zoneMessages`/
  `zoneMessageReactions` tables hold the server API. `src/lib/backendConvex.tsx` maps Convex rows
  to `ZoneItem`; that table stores only display fields, so `slug`, `visibility`, `createdBy` and
  `members` are rebuilt there with demo defaults from `src/utils/zoneLogic.ts`
  (`slugifyZoneName`, `DEMO_OWNER_EMAIL`, `createZoneMembers`).
- The demo tables used by the UI bridge (`zones`, `chatMessages`, `inboxThreads`, `crews`) are
  private per account: `convex/lib/ownerKey.ts` resolves the owner from the Convex identity
  (`identity.subject`, i.e. the Clerk `user_…`) and only falls back to the client-supplied account
  id in local mode. Reads filter on it, so a new account sees an empty workspace.

## Auth is Clerk or local fallback
- `VITE_CLERK_PUBLISHABLE_KEY` picks the implementation once at build time. `src/lib/auth.ts`
  exports a single `useAuth` either way, so hook order never changes.
- **Clerk mode** (key set): `src/main.tsx` mounts `ClerkProvider` + `ConvexProviderWithClerk`.
  Login pages are our own forms, not Clerk's prebuilt cards: `src/pages/Login.tsx` renders
  `src/components/auth/ClerkSignInForm.tsx` / `ClerkSignUpForm.tsx`, which drive `useSignIn()` /
  `useSignUp()` headlessly (password, Device Trust `needs_client_trust`, MFA code/authenticator/
  backup code). Convex trusts Clerk through `convex/auth.config.ts` (`CLERK_JWT_ISSUER_DOMAIN` on
  the deployment plus a "convex" JWT template).
- Admin = `publicMetadata.role === "admin"` or an email listed in `VITE_ADMIN_EMAILS`
  (`VITE_CLERK_ADMIN_EMAILS` is a legacy alias).
- **Local mode** (no Clerk key): `src/components/LocalAuthProvider.tsx` validates accounts created
  on the device and keeps the session in `localStorage` key `wryx-session` (accounts live in
  `wryx-accounts`; accounts need a password of at least 8 characters). No demo accounts ship with
  the repo — sign up at `/signup`. Add your email to `VITE_ADMIN_EMAILS` to get the admin role.
- Screens call `useAuth()` from `src/lib/auth.ts`, a thin adapter over `LocalAuthProvider` in
  local mode. Never read the session key directly and do not add a second auth context or
  storage key. An earlier split of auth stores blanked protected screens.
- Password rules live in `src/utils/passwordStrength.ts` (`MIN_PASSWORD_LENGTH = 8`, matching the
  Clerk instance's `min_length`, plus a 0-4 score). `PasswordStrengthMeter` renders the four-bar
  signal under new-password fields; the score is a hint, the minimum is what the submit handlers
  enforce.
- The Clerk dev instance marks username and phone as required, so the sign-up form asks for both.
  SMS verification needs a provider configured on the instance. New accounts register as members.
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
  State is per account (`wryxhub_workspace_v6:<accountId>`); a new account starts from
  `createFreshState()` with its own display name and handle, the default zones owned by it, and
  no history. A bad shape under one account's key sticks; clear that key to reset it. Buckets
  from older builds (`wryxhub_workspace_v4`, every `wryxhub_workspace_v5:*`) are deleted on
  load, not migrated. Blob URLs are stripped when saving because they do not survive a reload.
- Other `localStorage` keys: `wryx-session` / `wryx-accounts` (local auth),
  `freebuff-theme` (initial paint) and `wryxhub-theme` (mirrored by `useTheme`),
  `wryx-theme` (Dev Zone). Legacy `freebuff-session` / `freebuff-accounts` are purged on load.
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