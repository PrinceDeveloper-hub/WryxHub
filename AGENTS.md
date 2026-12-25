# AGENTS.md

Compact, agent-focused guidance for WryxHub. CLAUDE.md is the long-form guide but is stale in places (e.g. its icon and test-count sections). If any doc conflicts with code/config, trust the executable source.

## Stack & commands

Single-package Vite 7 + React 19 + TypeScript SPA (pnpm; `pnpm-workspace.yaml` only holds `allowBuilds`). No Convex (removed) — README/ROADMAP/knowledge/.github are Convex-era/stale.

```bash
pnpm dev          # Vite dev server
pnpm typecheck    # tsc -b — main gate (tsconfig.app.json + tsconfig.node.json)
pnpm test         # tsx --test src/utils/*.test.ts (node:test; only globs src/utils/*.test.ts; put pure-logic tests there — no DOM/Vitest)
pnpm build        # tsc -b && vite build
supabase db push  # apply supabase/migrations
supabase functions deploy api jamendo study-files
# WryxBridge companion (separate terminal): cd companion/windows; pnpm install --frozen-lockfile; npx tsc; pnpm start
pnpm build:wasm   # Rust/WASM via bash + wasm-pack (not normal UI work)
pnpm build:studio # same for wryxstudio
```

- No lint script; do not invent `pnpm lint`. Verify with `typecheck` + `test`.
- `tsc -b` is project-wide + incremental (`node_modules/.tmp`); no single-file check. `tsconfig.app.json` sets `strict`, `noUnusedLocals`, `noUnusedParameters`, `noFallthroughCasesInSwitch` — an unused import/parameter fails the build.
- `@/*` → `src/*` (tsconfig + vite alias).
- Copy `.env.example` to `.env.local`; never commit `.env.local`/secrets. Only `VITE_*` reaches the browser.
- **Env gotcha**: Vite loads `.env.development.local` over `.env.local` in dev. Empty `VITE_CLERK_PUBLISHABLE_KEY=` there disables Clerk → Supabase live backend off (silent local-only mode).
- `.env.local` still carries leftover Convex keys (`VITE_CONVEX_URL` etc.) — ignore them, Convex is gone.

## What's not part of root build/typecheck

`supabase/`, `study/`, `companion/windows/`, `wryxos/`, `wryxstudio/`, `rust/`, `design/`. Run commands inside those folders (e.g. `companion/windows` has its own lockfile and `start` runs `dist/main.js` → rebuild after editing its `src/`).

## Layers

1. **UI/demo state (local-first)** — `src/App.tsx` owns workspace state, seeded from `src/data/mockData.ts`, persisted per account to `localStorage` key `wryxhub_workspace_v6:<accountId>`. No store/query library; mutations via `setState` in `App.tsx`.
2. **Supabase** (optional live backend) — `VITE_SUPABASE_URL` + `VITE_SUPABASE_PUBLISHABLE_KEY`; only mounts when Clerk is also configured (needs a Clerk JWT).
3. **Clerk** (optional auth) — `VITE_CLERK_PUBLISHABLE_KEY`; otherwise on-device accounts.

## Routing & adding screens

URLs are source of truth. `src/routes/paths.ts` maps screens ↔ paths; `src/main.tsx` has one `WorkspaceRoute` catch-all so the workspace never remounts; `src/App.tsx` syncs `activeScreen` from pathname via `resolveRoute` and switches screens by navigating (`screenPath`/`zonePath`), never by setting `activeScreen` alone.

Adding a screen: `WorkspaceScreen` in `src/types.ts` → `PAGE_PATHS` + `PATH_TO_SCREEN` + `screenPath` in `src/routes/paths.ts` (admin screens also need `ADMIN_PATHS`) → `src/views/XView.tsx` → lazy import + render branch in `src/App.tsx` → nav in `LeftSidebar.tsx` (or `AdminLeftSidebar.tsx`). Views are `React.lazy` in `App.tsx`, wrapped in `ScreenErrorBoundary`.

`/zones/<slug>` opens `dashboard`, unless `dev` → `dev-zone`, `design` → `design-zone`; `slug === 'study'` renders `StudyZoneView`; study tabs are query params (`/zones/study?tab=...`).

## Auth

`src/lib/auth.ts` exports one `useAuth` (picked once at build time); screens use it / `useLocalAuth` / `clerkConfigured`, never read session storage keys directly.

- Clerk mode: `main.tsx` mounts `ClerkProvider` (+ `SupabaseAuthBridge` + `SupabaseBackendGate` when Supabase configured). `/login`/`/signup` → `src/pages/Login.tsx`; `/admin/login` → `src/components/auth/ClerkSignInForm.tsx`.
- Local mode: `LocalAuthProvider`; accounts via `/signup` hashed into `wryx-accounts`; session `wryx-session`; legacy `freebuff-*` keys purged; no demo accounts ship; local mode sends no Clerk JWT → Supabase backend off.
- Admin = Clerk `publicMetadata.role === "admin"` or email in `VITE_ADMIN_EMAILS` (`VITE_CLERK_ADMIN_EMAILS` legacy alias). In local mode the allowlist is the only way — add your email to `.env.local` before creating that account.
- Route guards: `RequireAuth` in `main.tsx` (workspace needs session; `/admin/*` needs `role === "admin"`).
- Clerk requires username + phone + 8+ char password; new accounts start as members after email/SMS verification.
- Password rules: `MIN_PASSWORD_LENGTH = 8`, 0-4 score in `src/utils/passwordStrength.ts`; `PasswordStrengthMeter` renders four-bar signal.
- Clerk trusts Supabase via third-party auth: Clerk session JWT sent via `accessToken` callback + `realtime.setAuth()` (refreshed every 30s). `supabase/config.toml` `verify_jwt = false`; each Edge Function verifies the Clerk JWT itself (JWKS via `AUTH_THIRD_PARTY_CLERK_DOMAIN`). RLS expects tokens with `role: "authenticated"` and `sub` = Clerk user id. Never trust client-supplied role.
- Dev self-heal: stale `__clerk_db_jwt` cookie → 401 `dev_browser_unauthenticated`; fetch guard clears cookies + reloads once. Manual fix: clear cookies/localStorage for dev origin.

## Supabase backend

- `supabase/migrations/` — schema + RLS/storage/realtime. Current files: `20261221160906_wryxhub_schema.sql`, `20261221161106_rls_storage_realtime.sql`, `20261222000001_fix_realtime_messages_parties.sql`, `20261222000002_streams_schema.sql`.
- `supabase/functions/api` is one Edge Function router: POST `{ fn: "module.action", args }`; modules in `index.ts` (`*`, `b2` at root level; `core/*` in `core/`: `users`, `friends`, `inbox`, `chat`, `calls`, `signaling`, `voiceChannels`, `watchParty`, `music`, `parties`, `streams`, `admin`, `study`, `files`, `workspace`, `emails`). Uses service-role client server-side; clients never choose own user id or hold service keys.
- Clients have SELECT-only RLS; **all writes go through the `api` function**.
- Edge Function secrets (`supabase secrets set ...`, never `VITE_*`): `AUTH_THIRD_PARTY_CLERK_DOMAIN`, `CLERK_SECRET_KEY`, `RESEND_API_KEY`, `JAMENDO_CLIENT_ID`, optional `TURN_*`, `APP_SITE_URL`. `SUPABASE_SERVICE_ROLE_KEY` injected by Supabase.
- `supabase/functions/jamendo` proxies Jamendo (`JAMENDO_CLIENT_ID`); `supabase/functions/study-files` serves Study file list with signed URLs.
- Storage buckets: `avatars`, `community-images`, `inbox-attachments`, `study-files`; uploads direct to Supabase Storage (15 MB cap).
- Root `shared/` (partyRules, crewRules, jamendo, participantResolver, signalRetention) is imported by frontend code AND mirrored in `supabase/functions/_shared/` for Edge Functions; the copies have drifted — update both when changing rules (`shared/jamendo.ts` is byte-identical to its mirror).
- `supabase/.temp/` holds CLI local-state (project-ref, pooler URL, versions) — not source. Root `schema.txt`/`schema_backup.txt`/`_old*.sql`/`streams-integration-checklist.ts` are scratch artifacts, not migrations/source (tsconfig only includes `src`).

## Bridge & Study Zone exception

`src/lib/backend.ts` defines the UI↔backend bridge (`BackendActions`) plus no-op fallback; `src/lib/backendSupabase.tsx` implements it (`SupabaseBackendProviders`), wraps errors in a boundary falling back to local demo, logs failures via `fire()`. Backend data overrides demo state when present (`backendInbox ?? state.inbox`).

Study Zone is the exception: `src/views/StudyZoneView.tsx` calls the HTTP client in `src/api/client.ts` (not the bridge). File list from Supabase `study-files` Edge Function; other routes need `VITE_API_BASE_URL`. `studyAiTutorAvailable = false` (`POST /api/zones/study/ai-tutor` returns 501). Only Study Zone imports this client.

## Supabase callers can hang

`invokeApi` races every call with a 10s default timeout (`BackendApiError`; override per-call via `options.timeoutMs`); `src/pages/Login.tsx` races `checkUsername`/`registerUser` with 5s timeouts. Add the same guard to any new caller that can hang.

## WebRTC calls

Native browser P2P mesh (2–8 people); one `RTCPeerConnection` per remote participant (`src/lib/webrtc/*` + `src/hooks/useWebRTC.ts`). `src/lib/webrtc/signaling.ts` stores SDP/ICE rows in `call_signals`; address participants by participant document id, never client-supplied user ids. `src/lib/pip/callPip.ts` = call PiP; `src/components/calling/CallEngineProvider.tsx` owns the call engine. `useWebRTC` logs ICE/connection transitions (`[webrtc] …`) — check console for one-way/no audio. Voice channels reuse rooms (`clientKey` `voice-<zone externalId>`, scope `voice-channel`) with `voice_channel_presence` heartbeats (60s TTL). Public STUN (`src/lib/webrtc/iceServers.ts`); TURN credentials minted server-side by `signaling.getTurnCredentials` when `TURN_*` set.

## Streams & Replays

Native WebRTC livestreaming, separate from Party/call signaling. `src/utils/streams.ts` caps rooms at `DEFAULT_MAX_VIEWERS = 20` (recording peer excluded). Migration `20261222000002_streams_schema.sql` owns `stream_rooms`, `stream_viewers`, `stream_signals`, `stream_clips`, `stream_recordings`, `stream_rate_limits`; `supabase/functions/api/core/streams.ts` is the `streams` API module. Realtime/signaling scope is `stream-<external_id>` (room name `wryxhub-stream-<sanitized clientKey>`); never touch Party tables or `call_signals`. `src/lib/webrtc/streamSignaling.ts` retries signaling with delays `[250, 750]` (hangup/media-update non-retryable).

Routes: `/streams` → `StreamsLibraryView`, `/streams/setup` → `StreamSetupView`, `/streams/live/<externalId>` → `LiveWatchView`, `/streams/<replayId>` → `ReplayPlayerView`, `/admin/streams` → `AdminStreamsScreen`. Stream engine is `src/hooks/useStream.ts`.

## Styling & icons

Tailwind 4; `src/index.css` imports `./tokens.css`. Repo tokens: `src/index.css` (`--color-dark-*`, `--font-*`, `--spacing-gutter-*`) and `src/tokens.css` (clay surface/shadow vars, `.clay-surface-*`, `.auth-theme-scope`/`.workspace-theme-scope` overrides). `@utility` classes in `src/index.css`: `duration-state-change`, `no-scrollbar`, `clay-panel|clay-card|clay-pill|clay-inset|clay-btn-primary|clay-btn-teal|clay-btn-danger`. Reuse them; no raw hex or arbitrary spacing. Scoped cinematic CSS (`boot.css`, `study.css`) uses literal colors — exception.

Icons: `src/components/Icon.tsx` renders Lucide SVGs (Material Symbols ligatures removed). Shared class strings in `src/lib/ui.ts`.

## Presence

One source of truth: `resolvePresence` / `isUserOnline` / `presenceLabel` in `src/utils/username.ts`, with a 45s staleness gate mirroring the server's `presenceOf`. Dots, labels, online counts, Friends filter read from it — never raw `friend.status`.

## Avatars

`<UserAvatar userId={...} />` (`src/components/UserAvatar.tsx`) is the one avatar renderer: resolves image from `AvatarDirectoryProvider` by primary `users` id, cache-busts via `?t=<avatarUpdatedAt>` (`withAvatarCacheBust` in `src/utils/avatar.ts`), falls back to initials. Pass `userId`, not snapshot URLs. Settings upload → `backend.actions.updateAvatar()` → `users.updateAvatar` patches `avatarUrl` + `avatarUpdatedAt`. Persist user references, not images (new inbox messages store `authorUserId`; DM thread members store `userId`; `inbox.ts` hydrates avatars from `users` on read; legacy `avatarUrl` snapshots are fallbacks only).

## Gotchas

- Workspace state stored per account under `wryxhub_workspace_v6:<accountId>` (accountId = Clerk `user_…` or local email); a new account never loads the previous one's workspace. Older buckets (`wryxhub_workspace_v4`, every `wryxhub_workspace_v5:*`) deleted on load, not migrated. A bad shape sticks — clear that account's key to reset. Blob URLs stripped on save. Helpers: `src/utils/workspaceStorage.ts`.
- Brand-new account starts from `createFreshState()` in `App.tsx`: own profile, default zone catalog (`ownDefaultZones` in `src/utils/freshWorkspace.ts`), no history. Backend rows keyed by `ownerKey` keep accounts isolated.
- `src/main.tsx` reloads once on `vite:preloadError` (throttle key `wryxhub:preload-reload-at`) and in dev self-heals a stale Clerk dev-browser token; keep the reload throttles.
- Vite dev: `Cache-Control: no-store`; watcher ignores `.tmp-chrome/` and `.tmp-*` (Windows-locked headless Chrome); startup unregisters stale service workers and clears `wryxos-cache-*` — keep all of it.
- Deploy is static: `pnpm build` → copy `dist/` to `/var/www/wryxhub` with root `nginx.conf` (SPA fallback `try_files $uri $uri/ /index.html`, `/healthz`, 25m upload limit, immutable `/assets/`); `vercel.json` uses Vite, runs `pnpm build`, outputs `dist`, and rewrites all paths to `/index.html`; set `VITE_*` vars in Vercel project env. Supabase migrations/functions deploy separately.
- `wryxosSystem.test.ts` intentionally logs `[Lifecycle] boot hook failed` — expected, green.
- `wryxBridgeLinux.test.ts` imports companion TS validators directly.
