# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Single-package Vite 7 + React 19 + TypeScript SPA (pnpm; `pnpm-workspace.yaml`
only holds `allowBuilds`). A Discord-style community/creator workspace with three
independent layers:

1. **UI/demo state (local-first)** — `src/App.tsx` owns all workspace state, seeded from `src/data/mockData.ts` and persisted per account to `localStorage` (key: `wryxhub_workspace_v6:<accountId>`). No store or query library.
2. **Supabase (optional live backend)** — selected by `VITE_SUPABASE_URL` +
   `VITE_SUPABASE_PUBLISHABLE_KEY`. Only mounts when Clerk is also configured
   (the live backend needs a Clerk JWT).
3. **Clerk (optional auth)** — selected by `VITE_CLERK_PUBLISHABLE_KEY`; otherwise
   on-device accounts.

There is **no Convex in the app anymore** (removed in `4fa2573 replace the backend convex to supabase`). `README.md`, `docs/ROADMAP.md`, `knowledge.md`, `.github/copilot-instructions.md` and the vendored Convex skills under `.agents/skills/` + `.claude/skills/` are Convex-era/stale — do not follow them. `docs/SUPABASE_MIGRATION.md` describes the migration but quotes the pre-rename migration filenames; trust `src/`, `supabase/`, and `ls supabase/migrations/`. `AGENTS.md` is an equivalent copy of this file with the same content; keep `CLAUDE.md` authoritative.

Root folders **not** part of the root build/typecheck:

- `supabase/` — Deno Edge Functions (`functions/api`, `functions/jamendo`, `functions/study-files`) and SQL migrations; Deno is not installed here, so `pnpm typecheck` does not cover them.
- `study/` — standalone AI Studio prototype (own `package.json`, `bun.lock`, Express server, Gemini). The live Study Zone is `src/views/StudyZoneView.tsx` + `src/components/study/`.
- `companion/windows/` — separate pnpm project for the WryxBridge Windows companion (loopback WebSocket + WSL PTY + real Ubuntu FS/system/APT). Not typechecked by root `pnpm typecheck`; run commands inside that folder (`pnpm install --frozen-lockfile`, `npx tsc`, `pnpm start`). `start` runs `dist/main.js`, so rebuild after editing its `src/`.
- `wryxos/`, `wryxstudio/`, `rust/` — Rust crates built by `pnpm build:wasm` / `pnpm build:studio` (bash + Rust + wasm-pack); unrelated to normal UI work.
- `design/` — design prompts/HTML references.

## Commands

```bash
pnpm dev          # Vite dev server
pnpm typecheck    # tsc -b — main gate (tsconfig.app.json + tsconfig.node.json)
pnpm test         # tsx --test src/utils/*.test.ts (node:test, 28 files, 202 tests)
pnpm build        # tsc -b && vite build
supabase db push  # apply supabase/migrations
supabase functions deploy api jamendo study-files
# WryxBridge companion (separate terminal): cd companion/windows; npx tsc; pnpm start
```

- No lint script; do not invent `pnpm lint`. Verify with `pnpm typecheck` +
  `pnpm test`.
- `pnpm test` only globs `src/utils/*.test.ts`; put pure-logic tests there (no
  DOM/Vitest). `wryxBridgeLinux.test.ts` imports companion TS validators
  directly; `wryxosSystem.test.ts` intentionally logs `[Lifecycle] boot hook
  failed` — 202 passing is green.
- `tsc -b` is project-wide and incremental (`node_modules/.tmp`); no single-file
  check. `tsconfig.app.json` sets `strict`, `noUnusedLocals`,
  `noUnusedParameters`, `noFallthroughCasesInSwitch` — an unused import/parameter
  fails the build.
- Use `pnpm-lock.yaml` (pnpm). Copy `.env.example` to `.env.local`; never commit
  `.env.local` or secrets. Only `VITE_*` reaches the browser.
- **Env precedence gotcha**: Vite loads `.env.development.local` over
  `.env.local` in dev. An empty `VITE_CLERK_PUBLISHABLE_KEY=` there disables
  Clerk and therefore also the Supabase live backend (silent local-only mode).

## Architecture map

- **URLs are the source of truth.** `src/routes/paths.ts` maps screens ↔ paths
  (`/overview`, `/inbox`, `/friends`, `/discover`, `/crew`, `/streams`, `/music`,
  `/dev-zone`, `/design-zone`, `/settings`, `/call`, `/call/direct`,
  `/zones/<slug>`, `/streams/<id>`, `/admin/*`). `src/main.tsx` has one
  `WorkspaceRoute` catch-all so the workspace never remounts; `src/App.tsx` syncs
  `activeScreen` from the pathname in an effect via `resolveRoute`, and switches
  screens by navigating with `screenPath` / `zonePath`, never by setting
  `activeScreen` alone.
- `src/main.tsx` routes: public guest pages from `src/pages/guest/*` under
  `GuestLayout` (`/`, `/manifesto`, `/arsenal`, `/signal`), auth pages
  (`/login`, `/signup`, `/admin/login`), legacy `/app` redirects, then the
  catch-all workspace route. Views are `React.lazy` in `App.tsx` and wrapped in
  `ScreenErrorBoundary`.
- `/zones/<slug>` opens `dashboard`, unless the zone is `dev` (`id` or name) →
  `dev-zone`, or `design` → `design-zone`. A zone with `slug === 'study'` renders
  `StudyZoneView` instead of `DashboardView`; study tabs are query params
  (`/zones/study?tab=...` via `useSearchParams`), not `/zones/study/<tab>`.
- Adding a screen: `WorkspaceScreen` in `src/types.ts` → `PAGE_PATHS` +
  `PATH_TO_SCREEN` + `screenPath` in `src/routes/paths.ts` (admin screens also
  need `ADMIN_PATHS`) → `src/views/XView.tsx` → lazy import + render branch in
  `src/App.tsx` → nav in `src/components/LeftSidebar.tsx` (or
  `AdminLeftSidebar.tsx`).
- `src/lib/backend.ts` defines the UI↔backend bridge (`BackendActions`) plus a
  no-op fallback; `src/lib/backendSupabase.tsx` implements it
  (`SupabaseBackendProviders`), wraps errors in a boundary that falls back to the
  local demo, and logs failures via `fire()`. Backend data overrides demo state
  when present (`backendInbox ?? state.inbox`). `src/lib/supabase/client.ts`
  creates the client (Clerk JWT via `accessToken`, `persistSession: false`);
  `src/lib/supabase/api.ts` (`invokeApi`) calls Edge Functions; `useApiQuery` in
  `src/lib/supabase/live.ts` refetches on Supabase Realtime Postgres Changes.
- **Study Zone is the exception**: `src/views/StudyZoneView.tsx` calls the HTTP
  client in `src/api/client.ts` instead of the bridge. File list comes from the
  Supabase `study-files` Edge Function; other routes need `VITE_API_BASE_URL`.
  `studyAiTutorAvailable = false` because `POST /api/zones/study/ai-tutor`
  returns 501. Only Study Zone imports this client.
- **Music** is Jamendo live discovery: `src/api/jamendo.ts` +
  `src/components/music/*` + `src/lib/wasmMusic.ts` (`wryxMusicEngine`);
  `INITIAL_MUSIC_TRACKS` in `mockData.ts` is intentionally empty, so
  `musicTracks`/`activeTrackId` can start empty (`activeTrackId: ''`).
  Shared Jamendo helpers live in `shared/jamendo.ts`.
- **Parties / Crews**: `src/lib/party.ts`, `supabase/functions/api/core/parties.ts`
  and `core/chat.ts` (crews), with shared rules in `shared/{partyRules,crewRules}.ts`.
  `shared/` is imported by frontend code AND mirrored in
  `supabase/functions/_shared/` for Edge Functions; the copies have drifted —
  update both when changing rules (`shared/jamendo.ts` is identical).
- Images use root-relative `/src/assets/images/...` (`IMAGES` in
  `src/data/mockData.ts`); the `copy-unbundled-src-assets` plugin in
  `vite.config.ts` copies them into `dist` — keep it. `public/` assets (WASM
  modules, wallpaper, boot BGM) are served/copied from the site root.
- **Dev Zone** (`src/devzone/wryxos/`, plain TS): `BootScreen.tsx` → boot
  cinematic (~30s timeline in `system/bootPresentation.ts`) → `system/boot.ts`
  boot manager → desktop `App.tsx`. `system/bootAudio.ts` plays
  `public/WryxOS_Signature_Professional_Boot_BGM.wav` once when the boot
  cinematic starts (a 10s self-fading phrase, not looped), retries playback on
  the first gesture if autoplay is blocked, and stops on
  failure/hand-off/unmount. That `.wav` is currently deleted in the working tree;
  boot handles the failed load. The Rust/WASM pieces (`public/wryxos_web.*`,
  `src/devzone/wasmBridge.ts`) are legacy and not imported by the desktop — do
  not rebuild WASM to change Dev Zone UI. Note the Dev Zone includes a simulated
  Linux/filesystem sandbox (`src/devzone/wryxos/data/initialFs.ts`) that *mentions*
  Convex/schema files and `convex/` paths; it is browser-only mock data and must
  never be read as evidence about the real backend or committed to.
  `DesignZoneView` mounts `src/devzone/wryxstudio/WryxStudio.tsx` as a
  full-screen layer (uses `public/wryxstudio.wasm`).
- **WryxOS Linux integration**: real Ubuntu WSL goes through `companion/windows`
  only (browser cannot call WSL directly). Protocol version `1.1` must match in
  `src/devzone/wryxos/system/companion.ts` and
  `companion/windows/src/types.ts`. `system/linuxSystem.ts` is the shared
  browser client for Ubuntu identity/home/FS/system/processes (used by File
  Manager's `Ubuntu (WSL)` mode and System Monitor's host view); Wryxterm Linux
  tabs use companion PTY sessions, and WryxPKG APT uses
  `system/linuxPackages.ts`. WryxFS (`/home/wryx/...`, KERNEXT, `BrowserApp`,
  package catalog) is a browser-only virtual workspace and must stay labeled as
  such — never report Linux success from browser/demo data. Companion FS/system
  handlers use fixed `sh -c` scripts with positional args and
  `wsl.exe -d <distro> --exec ...`, base64/stdin for file content, `sudo -n`
  then password stdin for APT. `docs/WRYXOS_AUDIT.md` records the audit.

## Avatars (live profile directory)

- `<UserAvatar userId={...} />` (`src/components/UserAvatar.tsx`) is the one
  avatar renderer: resolves the image from `AvatarDirectoryProvider` by primary
  `users` id, cache-busts replaced URLs via `?t=<avatarUpdatedAt>`
  (`withAvatarCacheBust` in `src/utils/avatar.ts`), falls back to initials.
  Friends list, Suggested Friends (Friends + Discover), the Inbox contact
  strip, chat header, message bubbles, and the Online Clan Members sidebar all
  use it — pass `userId`, not snapshot URLs.
- `backend.userProfiles` (`src/lib/backendSupabase.tsx`) builds the directory
  from reactive rows (viewer, friends, requests, suggestions, thread
  members/messages); `src/App.tsx` merges the viewer's local Settings avatar on
  top so uploads render before the request round-trip. An avatar change on the
  `users` row re-runs every subscribed query, so clients refresh without a
  reload — don't add manual cache invalidation.
- Settings upload → `backend.actions.updateAvatar()` → the `users.updateAvatar`
  API action patches `avatarUrl` + `avatarUpdatedAt`. Persist user references,
  not images: new inbox messages store `authorUserId`, DM thread members store
  `userId`, and `inbox.ts` hydrates avatars from `users` on read; legacy
  `avatarUrl` snapshots are fallbacks only.
- `getSuggestedUsers` (`friends.*` in `supabase/functions/api/core/friends.ts`)
  excludes accepted friends and pending requests, so a user never appears in
  both Friends and Suggested.

## Auth

`src/lib/auth.ts` exports the one `useAuth`; it picks an implementation once at
build time, so hook order is stable. Screens must use it (or `useLocalAuth` /
`clerkConfigured` from the same layer) and never read session storage keys
directly.

- **Clerk mode** (key set): `main.tsx` mounts `ClerkProvider` (+
  `SupabaseAuthBridge` + `SupabaseBackendGate` when Supabase is configured).
  `/login` and `/signup` render `src/pages/Login.tsx` (username + phone handling,
  password, Device Trust, MFA); `/admin/login` uses
  `src/components/auth/ClerkSignInForm.tsx`.
- **Local mode** (no key): `LocalAuthProvider` is the only store. Accounts are
  created on the device via `/signup` and hashed into `wryx-accounts`; the
  session is `wryx-session`. Legacy `freebuff-*` keys are purged at module load.
  **No demo accounts ship with the repo.** Local mode sends no Clerk JWT, so the
  Supabase live backend stays off.
- Admin = Clerk `publicMetadata.role === "admin"`, or an email in
  `VITE_ADMIN_EMAILS` (`VITE_CLERK_ADMIN_EMAILS` is a legacy alias; see
  `src/lib/adminEmails.ts`). In local mode the allowlist is the only way to get
  admin, so add your email to `.env.local` before creating that account.
- Route guards: `RequireAuth` in `main.tsx` (workspace needs a session,
  `/admin/*` needs `role === "admin"`).
- Clerk requires username + phone and an 8+ character password; new accounts
  start as members after email/SMS verification.
- Password rules are shared: `MIN_PASSWORD_LENGTH = 8` and the 0-4 score live in
  `src/utils/passwordStrength.ts`; `src/components/PasswordStrengthMeter.tsx`
  renders the four-bar signal under new-password fields.
- Dev-only self-heal in `main.tsx`: a stale `__clerk_db_jwt` cookie makes Clerk
  return 401 `dev_browser_unauthenticated`; the fetch guard clears those cookies
  and reloads once. Manual fix for a stuck browser: clear cookies/localStorage
  for the dev origin.
- Clerk trusts Supabase via third-party auth: the Clerk session JWT is sent to
  Supabase through the `accessToken` callback and `realtime.setAuth()` (refreshed
  every 30s). `supabase/config.toml` sets `verify_jwt = false`; each Edge Function
  verifies the Clerk JWT itself (JWKS via `AUTH_THIRD_PARTY_CLERK_DOMAIN`). The
  Supabase RLS policies expect Clerk session tokens with `role: "authenticated"`
  and `sub` = Clerk user id. Never trust a client-supplied role.

## Supabase backend

- `supabase/migrations/` (schema + RLS/storage/realtime) — 73 normalized tables,
  UUID primary keys, snake_case columns mapped to camelCase app fields via
  `supabase/functions/_shared/schemaMap.ts`; cross-record references stay text
  natural keys (no FK constraints), resolved through `entity_registry`. The
  current filenames are `20261221160906_wryxhub_schema.sql` and
  `20261221161106_rls_storage_realtime.sql`; an
  `20261222000001_fix_realtime_messages_parties.sql` migration was added after
  that. Check `ls supabase/migrations/` before assuming names.
- `supabase/functions/api` is one Edge Function router: POST
  `{ fn: "module.action", args }`; modules registered in `index.ts` (`users`,
  `friends`, `inbox`, `chat`, `calls`, `signaling`, `voiceChannels`,
  `watchParty`, `music`, `parties`, `admin`, `study`, `files`, `workspace`,
  `emails`). It uses the service-role client server-side; clients never choose
  their own user id or hold service keys. It verifies the Clerk JWT itself with
  `jose` against the Clerk JWKS (see `AUTH_THIRD_PARTY_CLERK_DOMAIN`).
- Clients have SELECT-only RLS; **all writes go through the `api` function**.
  RLS policy helpers in the migrations (`app_clerk_sub`, `app_user_id`,
  crew/party membership, `app_call_participates`).
- `supabase/functions/jamendo` proxies Jamendo (`JAMENDO_CLIENT_ID` secret);
  `supabase/functions/study-files` serves the Study file list with signed URLs.
- Edge Function secrets (`supabase secrets set ...`, never `VITE_*`):
  `AUTH_THIRD_PARTY_CLERK_DOMAIN`, `CLERK_SECRET_KEY`, `RESEND_API_KEY`,
  `JAMENDO_CLIENT_ID`, optional `TURN_*`, `APP_SITE_URL`.
  `SUPABASE_SERVICE_ROLE_KEY` is injected by Supabase.
- Manual dashboard setup (see `docs/SUPABASE_MIGRATION.md`): enable Clerk as a
  Supabase third-party auth provider and customize the Clerk session JWT to
  include `"role": "authenticated"`. Nothing here has been verified against the
  live project yet.
- Data import from Convex: `scripts/migrate-convex-to-supabase.mjs` (needs
  `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`, optional `--storage-map`).
- Call media is native browser WebRTC: `src/lib/webrtc/*` +
  `src/hooks/useWebRTC.ts` keep one `RTCPeerConnection` per remote participant
  (P2P mesh, 2–8 people). `src/lib/webrtc/signaling.ts` + `signaling.*` actions
  store SDP/ICE rows in `call_signals` (Realtime); address participants by
  participant document id, never client-supplied user ids.
  `src/lib/pip/callPip.ts` is the call PiP; `src/components/calling/CallEngineProvider.tsx`
  owns the call engine.
- Voice channels reuse the same rooms (`clientKey` `voice-<zone externalId>`,
  scope `voice-channel`) with `voice_channel_presence` heartbeats (60s TTL).
  Calls use public STUN (`src/lib/webrtc/iceServers.ts`); TURN credentials are
  minted server-side by `signaling.getTurnCredentials` when `TURN_URLS` /
  `TURN_USERNAME` / `TURN_CREDENTIAL` or `TURN_SECRET` / `TURN_DOMAIN` are set.
  `useWebRTC` logs ICE/connection transitions (`[webrtc] …`) — check the console
  when diagnosing one-way/no audio.
- Storage buckets: `avatars`, `community-images`, `inbox-attachments`,
  `study-files`; uploads go directly to Supabase Storage (15 MB cap).

## Styling and conventions

- Tailwind 4 with repo tokens in `src/index.css` (`--color-dark-*`, `--font-*`,
  `gutter-*`) and `@utility` classes: `clay-panel|clay-card|clay-pill|clay-inset|
  clay-btn-primary` (plus `clay-btn-teal|clay-btn-danger`). Reuse them; no raw
  hex or arbitrary spacing in app UI. Scoped cinematic CSS (`boot.css`,
  `study.css`) is the exception and uses literal colors.
- Icons are Material Symbols ligatures via `src/components/Icon.tsx` (render the
  name as text; lucide is installed but secondary). Shared class strings live in
  `src/lib/ui.ts`.
- Presence has one source of truth: `resolvePresence` / `isUserOnline` /
  `presenceLabel` in `src/utils/username.ts`, with a 45s staleness gate that
  mirrors the server's `presenceOf` so a stale cached `'online'` row never
  keeps a green dot. Dots, labels, online counts and the Friends filter must
  read from it — never raw `friend.status`.
- `@/*` → `src/*` (tsconfig + vite alias). Workspace mutations go through
  `setState` in `App.tsx`; there is no store or query library for demo state.
- Theming: `src/lib/theme.ts` (`initTheme` before first render), PostHog via
  `src/lib/posthog.tsx` (`VITE_POSTHOG_KEY`).

## Gotchas

- Workspace state is stored **per account** under
  `wryxhub_workspace_v6:<accountId>` (`accountId` = Clerk `user_…` or the local
  account email), so a new account never loads the previous one's workspace.
  Buckets from older builds (`wryxhub_workspace_v4`, every
  `wryxhub_workspace_v5:*`) are deleted on load, not migrated. A bad shape
  sticks, so clear that account's key to reset. Blob URLs are stripped on save.
  Key helpers live in `src/utils/workspaceStorage.ts`.
- A brand-new account starts from `createFreshState()` in `App.tsx`: its own
  profile, the default zone catalog owned by it (`ownDefaultZones` in
  `src/utils/freshWorkspace.ts`), and **no history** (no messages, inbox,
  notifications or moderation rows). Backend rows keyed by `ownerKey` keep
  accounts isolated.
- Inbox edits persist per account; live backend threads still win when
  configured.
- Vite's watcher ignores `.tmp-chrome/` and `.tmp-*` (Windows-locked headless
  Chrome files) and dev responses send `Cache-Control: no-store`; dev startup
  unregisters stale service workers and clears `wryxos-cache-*`; keep all of it.
- **Supabase callers can hang**: `invokeApi` already races every call with an 8s
  timeout (`BackendApiError`); `src/pages/Login.tsx` races
  `checkUsername` / `registerUser` with 5s timeouts. Add the same guard to any
  new caller that can hang.
- `src/main.tsx` reloads once on `vite:preloadError` (new deploy/chunk replaced)
  and, in dev, self-heals a stale Clerk dev-browser token; keep the reload
  throttles.
- Deploy is static: `pnpm build` → copy `dist/` to `/var/www/wryxhub` with the
  root `nginx.conf` (SPA fallback, `/healthz`). `vercel.json` runs `pnpm build`
  and rewrites all paths to `/index.html`; set `VITE_*` vars in Vercel project
  env. Supabase migrations/functions deploy separately (`supabase db push`,
  `supabase functions deploy`).
- `supabase/.temp/` holds CLI local-state files (`project-ref`, pooler URL,
  versions); not source. Root also has `schema.txt`/`schema_backup.txt` and
  `_old*.sql` dumps from the migration — scratch artifacts, not migrations.
- `wryxosSystem.test.ts` intentionally logs `[Lifecycle] boot hook failed` —
  that is expected and green.
