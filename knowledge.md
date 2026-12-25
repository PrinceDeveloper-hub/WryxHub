# Project Knowledge

## What this is

WryxHub is a single-package Discord-style community/creator workspace SPA.
Stack: Vite 7, React 19, TypeScript 5.9, Tailwind CSS 4, pnpm.

Three independent layers:

- **UI/demo state** — local-first. `src/App.tsx` owns workspace state, seeded from `src/data/mockData.ts` and persisted per account to `localStorage`.
- **Supabase** — optional live backend. Enabled by `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY`. Only mounts when Clerk is also configured, because the live backend needs a Clerk JWT.
- **Clerk** — optional auth. Enabled by `VITE_CLERK_PUBLISHABLE_KEY`; otherwise on-device accounts are used.

Trust `package.json`, `src/`, `supabase/`, `AGENTS.md`, and `docs/SUPABASE_MIGRATION.md` as the current source of truth.

Root folders **not** part of the root build/typecheck:

- `supabase/` — Deno Edge Functions (`functions/api`, `functions/jamendo`, `functions/study-files`) and SQL migrations. Deno is not installed here, so `pnpm typecheck` does not cover them.
- `study/` — standalone AI Studio prototype (own `package.json`, `bun.lock`, Express server).
- `companion/windows/` — separate pnpm project for the WryxBridge Windows companion (loopback WebSocket + WSL PTY + real Ubuntu FS/system/APT). Run `pnpm install --frozen-lockfile`, `npx tsc`, `pnpm start` inside it. `start` runs `dist/main.js`, so rebuild after editing `src/`.
- `wryxos/`, `wryxstudio/`, `rust/` — Rust/WASM crates built by `pnpm build:wasm` / `pnpm build:studio`; unrelated to normal UI work.
- `design/` — design prompts/HTML references.

## Commands

```bash
pnpm install      # install dependencies (pnpm-lock.yaml)
pnpm dev          # Vite dev server
pnpm typecheck    # tsc -b — main gate (tsconfig.app.json + tsconfig.node.json)
pnpm test         # tsx --test src/utils/*.test.ts (node:test)
pnpm build        # tsc -b && vite build
pnpm preview      # serve dist/
pnpm build:wasm   # Rust/WASM via bash + wasm-pack (not normal UI work)
pnpm build:studio # same for wryxstudio
supabase db push                  # apply supabase/migrations
supabase functions deploy api jamendo study-files
```

- No lint script; do not invent `pnpm lint`. Verify with `pnpm typecheck` + `pnpm test`.
- `pnpm test` only globs `src/utils/*.test.ts`. Put pure-logic tests there (no DOM/Vitest). `wryxBridgeLinux.test.ts` imports companion TS validators directly; `wryxosSystem.test.ts` intentionally logs `[Lifecycle] boot hook failed` — that line is expected, not a failure.
- `tsc -b` is project-wide and incremental (`node_modules/.tmp`); no single-file check. Strict flags `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch` are on, so unused imports/params fail the build.
- Copy `.env.example` to `.env.local`; never commit `.env.local`. Only `VITE_*` reaches the browser.
- **Env precedence gotcha:** Vite loads `.env.development.local` over `.env.local` in dev. An empty `VITE_CLERK_PUBLISHABLE_KEY=` there disables Clerk and therefore also the Supabase live backend (silent local-only mode).

## Key locations

```text
src/
  main.tsx              providers, route guards, WorkspaceRoute catch-all
  App.tsx               workspace state, handlers, route effect, lazy views
  types.ts              shared types and WorkspaceScreen union
  routes/paths.ts       screens <-> URLs, resolveRoute, admin paths
  views/                lazy-loaded screens (incl. StudyZoneView)
  pages/                public guest pages (pages/guest/*) and auth pages
  components/           sidebars, header, auth, modals, UserAvatar, Icon
  data/mockData.ts      demo seed data and IMAGES map
  api/client.ts         REST client used only by Study Zone
  api/jamendo.ts        Jamendo client
  lib/                  auth.ts, backend.ts, backendSupabase.tsx, adminEmails.ts, theme.ts
  lib/supabase/         client.ts, api.ts (invokeApi), live.ts (useApiQuery)
  lib/webrtc/           signaling, ICE servers; src/hooks/useWebRTC.ts
  utils/                pure logic and node:test files (src/utils/*.test.ts)
  devzone/wryxos/       TypeScript desktop OS
  devzone/wryxstudio/   WryxStudio layer (public/wryxstudio.wasm)
  index.css             Tailwind tokens and clay-* utilities
shared/                 pure rules shared with Edge Functions (mirrored in superseded copies under supabase/functions/_shared/)
supabase/
  migrations/           schema + RLS/storage/realtime (73 tables) + streams schema
  functions/api/        one router Edge Function; modules in core/
  functions/jamendo/    Jamendo proxy
  functions/study-files/ Study file list + signed URLs
  functions/_shared/    db.ts, schemaMap.ts, mirrored shared rules
nginx.conf, vercel.json static deploy config
```

`@/*` maps to `src/*`. Images use root-relative `/src/assets/images/...` (`IMAGES` in `mockData.ts`); keep the `copy-unbundled-src-assets` plugin in `vite.config.ts` so they are copied into `dist`. `public/` assets (WASM, wallpaper, boot BGM) are served from the site root.

## Routing and navigation

- URLs are the source of truth. `src/routes/paths.ts` maps screens to paths (`/overview`, `/inbox`, `/friends`, `/discover`, `/crew`, `/streams`, `/streams/setup`, `/music`, `/dev-zone`, `/design-zone`, `/settings`, `/call`, `/call/direct`, `/zones/<slug>`, `/streams/live/<externalId>`, `/streams/<replayId>`, `/admin/*`).
- `src/main.tsx` has one `WorkspaceRoute` catch-all so the workspace never remounts. `src/App.tsx` syncs `activeScreen` from the pathname in an effect via `resolveRoute`. Switch screens by navigating with `screenPath` / `zonePath`, never by setting `activeScreen` alone.
- Public guest pages from `src/pages/guest/*` render under `GuestLayout` (`/`, `/manifesto`, `/arsenal`, `/signal`). Auth pages: `/login`, `/signup`, `/admin/login`. Legacy `/app` redirects.
- `/zones/<slug>` opens `dashboard`, unless the zone is `dev` (`id` or name) → `dev-zone`, or `design` → `design-zone`. A zone with `slug === 'study'` renders `StudyZoneView`; study tabs are query params (`/zones/study?tab=...`), not `/zones/study/<tab>`.
- Adding a screen: extend `WorkspaceScreen` in `src/types.ts` → update `PAGE_PATHS`, `PATH_TO_SCREEN`, `screenPath` in `src/routes/paths.ts` (admin screens also need `ADMIN_PATHS`) → create `src/views/XView.tsx` → lazy import + render branch in `src/App.tsx` → nav in `src/components/LeftSidebar.tsx` (or `AdminLeftSidebar.tsx`).
- Views are `React.lazy` in `App.tsx` and wrapped in `ScreenErrorBoundary`. The shell locks viewport height; individual panes scroll.

## Supabase backend

- `supabase/functions/api` is one Edge Function router: POST `{ fn: "module.action", args }`. Modules are registered in `index.ts`: `users`, `friends`, `inbox`, `chat`, `calls`, `signaling`, `voiceChannels`, `watchParty`, `music`, `parties`, `admin`, `study`, `files`, `workspace`, `emails`, `streams`. It uses the service-role client server-side; clients never choose their own user id and never hold service keys.
- Clients have SELECT-only RLS; all writes go through the `api` function. RLS helpers in the migration: `app_clerk_sub`, `app_user_id`, crew/party membership, `app_call_participates`. RLS expects Clerk session tokens with `role: "authenticated"` and `sub` = Clerk user id.
- 73 normalized tables, UUID primary keys, snake_case columns mapped to camelCase fields via `supabase/functions/_shared/schemaMap.ts`. Cross-record references stay text natural keys (no FK constraints), resolved through `entity_registry`.
- `src/lib/backend.ts` defines the UI↔backend bridge (`BackendActions`) plus a no-op fallback. `src/lib/backendSupabase.tsx` implements it (`SupabaseBackendProviders`), wraps errors in a boundary that falls back to the local demo, and logs failures via `fire()`. Backend data overrides demo state when present (`backendInbox ?? state.inbox`).
- `src/lib/supabase/client.ts` creates the client (Clerk JWT via `accessToken`, `persistSession: false`). `src/lib/supabase/api.ts` (`invokeApi`) calls Edge Functions, races every call with a 10s default timeout (`BackendApiError`), caps concurrent calls at 4, and retries transient gateway/CORS errors for `dedupe: true` reads. `src/lib/supabase/live.ts` (`useApiQuery`) refetches on Supabase Realtime Postgres Changes and removes its channel on unmount. When reading `/admin/*` or new backend calls, keep client and server checks in sync.
- `supabase/config.toml` sets `verify_jwt = false`; each Edge Function verifies the Clerk JWT itself (JWKS via `AUTH_THIRD_PARTY_CLERK_DOMAIN`). Never trust a client-supplied role.
- Storage buckets: `avatars`, `community-images`, `inbox-attachments`, `study-files`; uploads go directly to Supabase Storage (15 MB cap).
- Edge Function secrets (`supabase secrets set ...`, never `VITE_*`): `AUTH_THIRD_PARTY_CLERK_DOMAIN`, `CLERK_SECRET_KEY`, `RESEND_API_KEY`, `JAMENDO_CLIENT_ID`, optional `TURN_*`, `APP_SITE_URL`. `SUPABASE_SERVICE_ROLE_KEY` is injected automatically.
- Manual dashboard setup (see `docs/SUPABASE_MIGRATION.md`): enable Clerk as a Supabase third-party auth provider and customize the Clerk session JWT to include `"role": "authenticated"`. Nothing has been verified against the live project yet.
- `study-files` Edge Function serves the Study file list with signed URLs. The live Study Zone calls `src/api/client.ts`, not the bridge; other routes need `VITE_API_BASE_URL`. `studyAiTutorAvailable = false` because `POST /api/zones/study/ai-tutor` returns 501. Only Study Zone imports that client.
- **Shared rules drift:** `shared/{partyRules,crewRules}.ts` are imported by frontend code and mirrored in `supabase/functions/_shared/`. Update both copies when changing rules. `shared/jamendo.ts` is identical.
- Admin actions keep their previous server-side behavior; the UI `/admin` route guard is the only admin gate. Do not trust a client-supplied role.

## Music, parties, calls

- **Music** is Jamendo live discovery: `src/api/jamendo.ts` + `src/components/music/*` + `src/lib/wasmMusic.ts` (`wryxMusicEngine`). `INITIAL_MUSIC_TRACKS` in `mockData.ts` is intentionally empty, so `musicTracks`/`activeTrackId` can start empty (`activeTrackId: ''`). Jamendo proxy is the `jamendo` Edge Function (`JAMENDO_CLIENT_ID` secret, never returned to the browser; `JAMENDO_CLIENT_SECRET` unused). Shared Jamendo helpers live in `shared/jamendo.ts` (copied in `_shared/`).
- Music never autoplays; playback engine is in `src/utils/musicEngine.ts`.
- **Parties / Crews:** `src/lib/party.ts`, `supabase/functions/api/core/parties.ts` and `core/chat.ts` (crews), with shared rules in `shared/{partyRules,crewRules}.ts`. A party's `externalId` is also the `callRooms.clientKey`, so joining a party joins its WebRTC room.
- **Calls** use native browser WebRTC: `src/lib/webrtc/*` + `src/hooks/useWebRTC.ts` keep one `RTCPeerConnection` per remote participant (P2P mesh, 2–8 people). `src/lib/webrtc/signaling.ts` + `signaling.*` actions store SDP/ICE rows in `call_signals` (Realtime); address participants by participant document id, never client-supplied user ids. `src/lib/pip/callPip.ts` is the call PiP; `src/components/calling/CallEngineProvider.tsx` owns the call engine.
- Voice channels reuse the same rooms (`clientKey` `voice-<zone externalId>`, scope `voice-channel`) with `voice_channel_presence` heartbeats (60s TTL).
- Calls use public STUN (`src/lib/webrtc/iceServers.ts`). TURN credentials are minted server-side by `signaling.getTurnCredentials` when `TURN_URLS`/`TURN_USERNAME`/`TURN_CREDENTIAL` or `TURN_SECRET`/`TURN_DOMAIN` are set. Without TURN, callers behind restrictive NAT/CGNAT may fail.
- `useWebRTC` logs ICE/connection transitions (`[webrtc] …`) — check the console when diagnosing one-way/no audio.

## Streams & Replays

- Client helpers: `src/utils/streams.ts` (status, room shape, capacity, readable error mapping) with tests in `src/utils/streams.test.ts`. Views: `StreamsLibraryView`, `StreamSetupView`, `LiveWatchView`, `ReplayPlayerView`, admin `AdminStreamsScreen`.
- Server: `supabase/functions/api/core/streams.ts` is the authority for capacity and state transitions (`listLiveStreams`, `getStream`, `createStream`, `endStream`, `joinStream`, `leaveStream`, `sendStreamSignal`, `processClip`, `createClip`). Tables in `20261222000002_streams_schema.sql`: `stream_rooms`, `stream_viewers`, `stream_signals`, `stream_clips`, `stream_recordings`, `stream_rate_limits`. `DEFAULT_MAX_VIEWERS = 20`; WebRTC P2P signaling reuses `stream_signals`.
- The UI must never offer actions the backend will reject; keep client and server checks in sync.

## Auth

- `src/lib/auth.ts` exports the one `useAuth`. It picks an implementation once at build time, so hook order is stable. Screens must use it (or `useLocalAuth` / `clerkConfigured` from the same layer) and never read session storage keys directly.
- **Clerk mode:** `main.tsx` mounts `ClerkProvider` (+ `SupabaseAuthBridge` + `SupabaseBackendGate` when Supabase is configured). `/login` and `/signup` render `src/pages/Login.tsx` (username + phone handling, password, Device Trust, MFA); `/admin/login` uses `src/components/auth/ClerkSignInForm.tsx`. The Clerk JWT goes to Supabase via the `accessToken` callback and `realtime.setAuth()` (refreshed every 30s).
- **Local mode:** `LocalAuthProvider` is the only store. Accounts are created on the device via `/signup` and hashed into `wryx-accounts`; the session is `wryx-session`. Legacy `freebuff-*` keys are purged at module load. No demo accounts ship with the repo. Local mode sends no Clerk JWT, so the Supabase live backend stays off.
- Admin = Clerk `publicMetadata.role === "admin"`, or an email in `VITE_ADMIN_EMAILS` (`VITE_CLERK_ADMIN_EMAILS` is a legacy alias; see `src/lib/adminEmails.ts`). In local mode the allowlist is the only way to get admin, so add your email to `.env.local` before creating that account.
- Route guards: `RequireAuth` in `main.tsx` (workspace needs a session, `/admin/*` needs `role === "admin"`).
- Clerk requires username + phone and an 8+ character password; new accounts start as members after email/SMS verification.
- Password rules are shared: `MIN_PASSWORD_LENGTH = 8` and the 0–4 score live in `src/utils/passwordStrength.ts`; `src/components/PasswordStrengthMeter.tsx` renders the four-bar signal under new-password fields.
- Dev-only self-heal in `main.tsx`: a stale `__clerk_db_jwt` cookie makes Clerk return 401 `dev_browser_unauthenticated`; the fetch guard clears those cookies and reloads once. Manual fix for a stuck browser: clear cookies/localStorage for the dev origin.

## Dev Zone / WryxOS

- `src/devzone/wryxos/` is plain TypeScript: `BootScreen.tsx` → boot cinematic (~30s timeline in `system/bootPresentation.ts`) → `system/boot.ts` boot manager → desktop `App.tsx`.
- `system/bootAudio.ts` plays `public/WryxOS_Signature_Professional_Boot_BGM.wav` once when the boot cinematic starts (a 10s self-fading phrase, not looped), retries on the first gesture if autoplay is blocked, and stops on failure/hand-off/unmount. That `.wav` is currently deleted in the working tree; boot handles the failed load.
- The Rust/WASM pieces (`public/wryxos_web.*`, `src/devzone/wasmBridge.ts`) are legacy and not imported by the desktop — do not rebuild WASM to change Dev Zone UI.
- `DesignZoneView` mounts `src/devzone/wryxstudio/WryxStudio.tsx` as a full-screen layer (uses `public/wryxstudio.wasm`).
- **WryxOS Linux integration:** real Ubuntu WSL goes through `companion/windows` only (the browser cannot call WSL directly). Protocol version `1.1` must match in `src/devzone/wryxos/system/companion.ts` and `companion/windows/src/types.ts`. `system/linuxSystem.ts` is the shared browser client for Ubuntu identity/home/FS/system/processes (File Manager's `Ubuntu (WSL)` mode and System Monitor's host view); Wryxterm Linux tabs use companion PTY sessions; WryxPKG APT uses `system/linuxPackages.ts`. WryxFS (`/home/wryx/...`, KERNEXT, `BrowserApp`, package catalog) is a browser-only virtual workspace and must stay labeled as such — never report Linux success from browser/demo data. Companion FS/system handlers use fixed `sh -c` scripts with positional args and `wsl.exe -d <distro> --exec ...`, base64/stdin for file content, `sudo -n` then password stdin for APT. `docs/WRYXOS_AUDIT.md` records the audit.

## Avatars and presence

- `<UserAvatar userId={...} />` (`src/components/UserAvatar.tsx`) is the one avatar renderer. It resolves the image from `AvatarDirectoryProvider` by primary `users` id, cache-busts replaced URLs via `?t=<avatarUpdatedAt>` (`withAvatarCacheBust` in `src/utils/avatar.ts`), and falls back to initials. Friends list, Suggested Friends, Inbox contact strip, chat header, message bubbles, and Online Clan Members sidebar all use it — pass `userId`, not snapshot URLs.
- `backend.userProfiles` (`src/lib/backendSupabase.tsx`) builds the directory from reactive rows (viewer, friends, requests, suggestions, thread members/messages). `src/App.tsx` merges the viewer's local Settings avatar on top. An avatar change on the `users` row re-runs every subscribed query, so clients refresh without a reload — do not add manual cache invalidation.
- Settings upload → `backend.actions.updateAvatar()` → the `users.updateAvatar` API action patches `avatarUrl` + `avatarUpdatedAt`. Persist user references, not images: new inbox messages store `authorUserId`, DM thread members store `userId`, and `inbox.ts` hydrates avatars from `users` on read; legacy `avatarUrl` snapshots are fallbacks only.
- `getSuggestedUsers` (`friends.*` in `supabase/functions/api/core/friends.ts`) excludes accepted friends and pending requests, so a user never appears in both Friends and Suggested.
- Presence has one source of truth: `resolvePresence` / `isUserOnline` / `presenceLabel` in `src/utils/username.ts`, with a 45s staleness gate mirroring the server's `presenceOf`. Dots, labels, online counts and the Friends filter must read from it — never raw `friend.status`.

## Styling and conventions

- Tailwind 4 tokens are in `src/index.css` (`--color-dark-*`, `--font-*`, `gutter-*`) with `@utility` classes: `clay-panel`, `clay-card`, `clay-pill`, `clay-inset`, `clay-btn-primary`, plus `clay-btn-teal`, `clay-btn-danger`. Reuse them; avoid raw hex or arbitrary spacing in app UI. Scoped cinematic CSS (`boot.css`, `study.css`) is the exception and uses literal colors.
- Icons: `src/components/Icon.tsx` maps Material-style icon names to `lucide-react` SVGs (no icon font, no ligature text). Add missing names to `ICON_MAP`. Shared class strings live in `src/lib/ui.ts`.
- Workspace mutations go through `setState` in `App.tsx`; there is no store or query library for demo state.
- Theming: `src/lib/theme.ts` (`initTheme` before first render). PostHog via `src/lib/posthog.tsx` (`VITE_POSTHOG_KEY`).

## Gotchas

- Workspace state is stored **per account** under `wryxhub_workspace_v6:<accountId>` (`accountId` = Clerk `user_…` or the local account email), so a new account never loads the previous one's workspace. Buckets from older builds (`wryxhub_workspace_v4`, every `wryxhub_workspace_v5:*`) are deleted on load, not migrated. A bad shape sticks, so clear that account's key to reset. Blob URLs are stripped on save. Key helpers live in `src/utils/workspaceStorage.ts`.
- A brand-new account starts from `createFreshState()` in `App.tsx`: its own profile, the default zone catalog owned by it (`ownDefaultZones` in `src/utils/freshWorkspace.ts`), and **no history** (no messages, inbox, notifications or moderation rows). Backend rows keyed by `ownerKey` keep accounts isolated.
- Inbox edits persist per account; live backend threads still win when configured.
- Other storage keys: `wryx-session`, `wryx-accounts`, theme keys (`wryxhub-theme`, `wryx-theme`, `freebuff-theme`).
- **Supabase callers can hang:** `invokeApi` already races every call with a 10s default timeout; `src/pages/Login.tsx` races `checkUsername` / `registerUser` with 5s timeouts. Add the same guard to any new caller that can hang.
- `src/main.tsx` reloads once on `vite:preloadError` (new deploy/chunk replaced) and, in dev, self-heals a stale Clerk dev-browser token; keep the reload throttles.
- Vite's watcher ignores `.tmp-chrome/` and `.tmp-*` (Windows-locked headless Chrome files) and dev responses send `Cache-Control: no-store`; dev startup unregisters stale service workers and clears `wryxos-cache-*`. Keep all of it.
- Deploy is static: `pnpm build` → copy `dist/` to `/var/www/wryxhub` with root `nginx.conf` (SPA fallback, `/healthz`). `vercel.json` runs `pnpm build` and rewrites all paths to `/index.html`; set `VITE_*` vars in Vercel project env. Supabase migrations/functions deploy separately (`supabase db push`, `supabase functions deploy`). Before deploying, run `pnpm build` on the exact commit being deployed: a merge leftover (conflict markers like `<<<<<<<`) in tracked `src/` files breaks the TypeScript build with TS1185.
- The shell is Git Bash on Windows: use POSIX commands and forward-slash paths.
