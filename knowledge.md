# Project Knowledge

## What this is
WryxHub is a single-package Discord-style community/creator workspace SPA built with Vite 7, React 19, TypeScript 5.9, Tailwind CSS 4, and pnpm.

It has three independent layers:
- **UI/demo state** — local-first. `src/App.tsx` owns workspace state, seeded from `src/data/mockData.ts` and persisted per account to `localStorage`.
- **Convex** — optional live backend, enabled by `VITE_CONVEX_URL`.
- **Clerk** — optional auth, enabled by `VITE_CLERK_PUBLISHABLE_KEY`; otherwise on-device accounts are used.

Trust `package.json`, `src/`, `convex/`, and `AGENTS.md`. `README.md`, `docs/ROADMAP.md`, and `knowledge.md`-style summaries in other docs can contain stale stack or route claims.

Standalone root folders not part of the root build/typecheck:
- `study/` — separate AI Studio prototype with its own package manager and server.
- `companion/windows/` — separate Node project for the WryxOS Windows companion.
- `wryxos/`, `wryxstudio/` — Rust/WASM crates built with `pnpm build:wasm` / `pnpm build:studio` (bash + Rust + wasm-pack); unrelated to normal UI work.
- `design/` — design prompts and HTML references.

## Commands
```bash
pnpm install      # install dependencies (pnpm-lock.yaml)
pnpm dev          # Vite dev server
pnpm typecheck    # tsc -b — main gate
pnpm test         # tsx --test src/utils/*.test.ts (node:test, no DOM; 28 files, 202 tests)
pnpm build        # tsc -b && vite build
pnpm preview      # serve dist/
pnpm build:wasm   # bash wryxos/build.sh (WryxOS Rust/WASM)
pnpm build:studio # bash wryxstudio/build.sh (WryxStudio WASM)
npx convex dev    # separate terminal; pushes schema/functions and generates _generated
```
There is no lint script; do not invent one. Verify changes with `pnpm typecheck` and `pnpm test`. `pnpm typecheck` does not typecheck `convex/`; run `npx convex dev` or `npx tsc -p convex` after editing Convex code. `npx convex dev` can rewrite `convex/_generated/` files, so a non-clean git status is expected while it runs. Copy `.env.example` to `.env.local` for local config; never commit `.env.local`. Only `VITE_*` reaches the browser.

## Key locations
```text
src/
  main.tsx              providers, route guards, WorkspaceRoute catch-all
  App.tsx               workspace state, handlers, route effect, modals
  types.ts              shared types and WorkspaceScreen union
  routes/paths.ts       screens <-> URLs, resolveRoute, admin paths
  layouts/AppShell.tsx  persistent shell and scrolling panes
  views/                lazy-loaded screen components
  pages/                public guest pages and auth pages
  components/           sidebars, header, auth, modals, Study components, Icon
  data/mockData.ts      demo seed data and IMAGES map
  lib/                  auth.ts, backend.ts, backendConvex.tsx, ui.ts, adminEmails.ts
  api/client.ts         REST client for convex/http.ts (only Study Zone uses it)
  utils/                pure logic and node:test files (src/utils/*.test.ts)
  devzone/wryxos/       TypeScript desktop OS, window manager, terminal, VFS
  devzone/wryxstudio/   WryxStudio layer (uses public/wryxstudio.wasm)
  index.css             Tailwind tokens and clay-* utilities
  assets/images/        root-relative image assets
convex/                 schema, functions, auth config, HTTP API
shared/                 pure rules used by both UI and Convex (jamendo.ts, partyRules.ts,
                        crewRules.ts, participantResolver.ts, signalRetention.ts)
rust/music-core/        Rust crate + prebuilt pkg/ for music queue logic
public/                 static assets, wallpaper, boot BGM, WASM modules
nginx.conf              static SPA deployment config
```
`@/*` maps to `src/*`. Images use `/src/assets/images/...`; keep the `copy-unbundled-src-assets` plugin in `vite.config.ts`.

## Routing and navigation
- URLs are the source of truth. `src/routes/paths.ts` maps screens to paths: `/overview`, `/inbox`, `/friends`, `/discover`, `/crew`, `/party`, `/party/<id>`, `/streams`, `/music`, `/music/discover`, `/music/library`, `/music/artists/<id>`, `/music/albums/<id>`, `/dev-zone`, `/design-zone`, `/call`, `/call/direct`, `/settings`, `/admin/*`, `/zones/<slug>`, `/streams/<id>`, `/login`, `/signup`. Public guest pages `/`, `/manifesto`, `/arsenal`, `/signal` render under `GuestLayout`.
- `src/main.tsx` keeps one workspace route mounted so the shell never remounts. `src/App.tsx` syncs `activeScreen` from the pathname in an effect via `resolveRoute`; switch screens by navigating with `screenPath` / `zonePath`, never by setting `activeScreen` alone.
- `/zones/<slug>` opens `dashboard`, unless the zone is `dev` (`id` or name) → `dev-zone`, or `design` → `design-zone`. A zone with `slug === 'study'` renders `StudyZoneView`; study tabs are query params (`/zones/study?tab=...`), not `/zones/study/<tab>`.
- Adding a screen: extend `WorkspaceScreen` in `src/types.ts`; update `PAGE_PATHS` and `PATH_TO_SCREEN` in `src/routes/paths.ts`; create `src/views/XView.tsx`; add a lazy import and render branch in `src/App.tsx`; add nav in `src/components/LeftSidebar.tsx` (or `AdminLeftSidebar.tsx`). Admin screens also need `ADMIN_PATHS` in `src/routes/paths.ts`.
- Views are lazy imports wrapped in `ScreenErrorBoundary`. The shell locks viewport height; individual panes scroll.

## Backend and Convex
- Before changing Convex code, read `node_modules/convex/docs/what-to-use-when.md` and the relevant guide in `node_modules/convex/docs/`. Use object-form functions (`query({ args, handler })`), `v.*` validators, and existing index patterns.
- `src/lib/backend.ts` defines the UI-to-Convex bridge (`BackendActions`) and no-op fallback.
- `src/lib/backendConvex.tsx` implements the live bridge (`ConvexBackendProviders`), wraps errors in a boundary that falls back to local demo state, and logs failures via `fire()`. User-friend actions use `withTimeout()` (8s) to avoid hangs.
- Convex data overrides demo state when present, e.g. `backendInbox ?? state.inbox`.
- **Study Zone exception:** `src/views/StudyZoneView.tsx` calls the REST client in `src/api/client.ts` (active only when `VITE_API_BASE_URL` points at the Convex `.convex.site` origin, or `/api` behind nginx). `studyAiTutorAvailable = false` because `POST /api/zones/study/ai-tutor` returns 501. Only Study Zone imports this client.
- `convex/schema.ts` has two parallel models (55 tables). The live UI bridge uses the flat demo tables: `zones`, `zoneMembers`, `chatMessages`, `inboxThreads`, `inboxMessages`, `crews`, `callRooms`, `callParticipants`, `voiceChannelPresence`, `watchParties`, plus study tables. `zones`, `chatMessages`, `inboxThreads`, `crews`, and `users` carry `ownerKey`, resolved server-side via `convex/lib/ownerKey.ts`, keeping each account's workspace private.
- The larger `workspaces` / `channels` / `messages` / `conversations` / `meetings` model in `convex/workspace.ts` (plus `users.ts`, `files.ts`) is not wired to the UI. Check before assuming a table is live.
- Call media is native browser WebRTC (P2P mesh, 2–8 participants). `src/lib/webrtc/*` + `src/hooks/useWebRTC.ts` keep one `RTCPeerConnection` per remote participant. `convex/signaling.ts` stores SDP/ICE rows in `callSignals`; clients subscribe with `watchQuery` and address participant document IDs, never client-supplied user IDs. `convex/calls.ts` owns room lifecycle.
- `signaling.sendSignal` treats a call that already ended, or a sender/receiver who already left, as a no-op (`{ signalId: null, skipped }`) instead of throwing, so stale hangup/ICE signals do not log redacted `Server Error` entries. Auth and participant checks still throw for outsiders.
- Voice channels reuse the same rooms (`clientKey` `voice-<zone externalId>`, scope `voice-channel`) with `voiceChannelPresence` heartbeats (60s TTL). Calls connect peer-to-peer over public STUN. Optional TURN relay credentials are minted server-side by `signaling.getTurnCredentials` when the deployment sets `TURN_URLS`/`TURN_USERNAME`/`TURN_CREDENTIAL` or `TURN_SECRET`/`TURN_DOMAIN`. Without a relay, callers behind restrictive NAT/CGNAT may need a different network.
- Study backend `convex/study.ts` exposes only `listStudyFiles` (read by `convex/http.ts` `/api/zones/study/files`). Upload/AI tutor/quiz functions were removed; `.env.example` `GROQ_*` vars are unused.
- Email helpers in `convex/emails.ts` call the `resend` SDK directly with `RESEND_API_KEY`. The `@convex-dev/resend` component is registered in `convex/convex.config.ts` but `convex/resend/send.ts` is currently unreferenced.
- `convex/http.ts` is an unauthenticated REST surface on `<deployment>.convex.site` (CORS `*`; dispatches `api.admin`, `api.chat`, `api.inbox`, `api.study`; many endpoints return `501 not_implemented`). Because it has no identity, `ownerKey`-scoped rows are invisible there.
- Set deployment secrets with `npx convex env set`. Uploads use Convex storage (15 MB cap). `.env.example` also lists unused Filebase/S3 names.

## Auth
- `src/lib/auth.ts` exports the one `useAuth`; it selects the implementation once at build time, so hook order is stable. Screens must use it (or `useLocalAuth` / `clerkConfigured`) and never read session storage keys directly.
- **Clerk mode:** `main.tsx` mounts `ClerkProvider` (+ `ConvexProviderWithClerk` when Convex is configured). `/login` and `/signup` render `src/pages/Login.tsx` (username + phone handling, password, Device Trust, MFA); `/admin/login` uses `src/components/auth/ClerkSignInForm.tsx`. Convex trusts Clerk via `convex/auth.config.ts` (`CLERK_JWT_ISSUER_DOMAIN` on the deployment + a Clerk "convex" JWT template; `main.tsx` caches a failed template fetch).
- **Local mode:** `LocalAuthProvider` is the only store. Accounts are created via `/signup`, hashed into `wryx-accounts`, and the session is `wryx-session`. Legacy `freebuff-*` keys are purged at module load. No demo accounts ship with the repo.
- Admin = Clerk `publicMetadata.role === "admin"`, or an email in `VITE_ADMIN_EMAILS` (legacy alias: `VITE_CLERK_ADMIN_EMAILS`; see `src/lib/adminEmails.ts`). In local mode the allowlist is the only way to get admin, so add your email to `.env.local` before creating that account.
- Route guards: `RequireAuth` in `main.tsx` for workspace access; `/admin/*` also requires admin. Clerk requires username + phone and an 8+ character password; new accounts start as members after email/SMS verification.
- Password rules are shared: `MIN_PASSWORD_LENGTH = 8` and the 0–4 score in `src/utils/passwordStrength.ts`; `src/components/PasswordStrengthMeter.tsx` renders the hint. The minimum is what submit checks.
- Local mode sends no Convex token (`useLocalConvexAuth` is unauthenticated), so `convex/lib/ownerKey.ts` resolves the owner from the verified identity subject when present, else the client-supplied account ID. Never trust a client-supplied role.

## Music and parties
- Music lives in `src/views/MusicView.tsx`, `src/views/MusicDiscoveryView.tsx`, `src/components/music/`, and `src/utils/musicLogic.ts` + `src/utils/musicEngine.ts`.
- Jamendo is the external music provider. The pure rules and normalizers are in `shared/jamendo.ts` (imported by both UI and Convex). The backend is `convex/jamendo.ts`, served as unauthenticated GET routes at `https://<deployment>.convex.site/api/music/jamendo/...` (`status`, `discover`, `search`, `tracks/:id`, `tracks/:id/stream`, `artists/:id`, `albums/:id`). Set `JAMENDO_CLIENT_ID` on the Convex deployment (`npx convex env set JAMENDO_CLIENT_ID ...`); it is never returned to the browser. `JAMENDO_CLIENT_SECRET` is unused (OAuth is not implemented). `convex/http.ts` registers the Jamendo routes; `src/api/jamendo.ts` is the browser client (same `VITE_API_BASE_URL` / `/api` pattern as `src/api/client.ts`, but usable in more than Study Zone).
- The user's own liked songs and playlists are in `convex/music.ts` (owner-scoped snapshots of Jamendo tracks; audio streams from Jamendo, never copied into Convex).
- Party rooms: `src/views/PartyHubView.tsx`, `src/views/PartyRoomView.tsx`, `src/components/party/PartyOverlay.tsx`. Backend is `convex/parties.ts` with tables `partyRooms`, `partyMembers`, `partyInvitations`, `partyMessages`, `partyRateLimits`. A party's `externalId` is also the `callRooms.clientKey`, so joining a party joins its WebRTC room. Shared limits and permission rules (capacity 2–8, presence TTL 45s, heartbeat 15s, invite TTL 7 days) are in `shared/partyRules.ts`.
- `rust/music-core/` holds a small Rust crate and prebuilt `pkg/` (`music_core.js`, `music_core_bg.wasm`) for queue/repeat/shuffle logic. `src/lib/wasmMusic.ts` wraps it, but no UI code imports that wrapper right now; the live playback path is `src/utils/musicEngine.ts`.
- `shared/` is not in `tsconfig.app.json` `include` (only `src`), but files there are compiled when imported from `src/` or `convex/`.

## Dev Zone
- `src/devzone/wryxos/` is plain TypeScript: `BootScreen.tsx` → boot cinematic (~30s timeline in `system/bootPresentation.ts`) → `system/boot.ts` boot manager → desktop `App.tsx`.
- `system/bootAudio.ts` plays `public/WryxOS_Signature_Professional_Boot_BGM.wav` once when the boot cinematic starts (a 10s self-fading phrase, not looped), retries playback on the first gesture if autoplay is blocked, and stops on failure/hand-off/unmount.
- The Rust/WASM files in `public/wryxos_web.*` and `src/devzone/wasmBridge.ts` are legacy and not imported by the desktop. Do not rebuild WASM to change Dev Zone UI.
- `DesignZoneView` mounts `src/devzone/wryxstudio/WryxStudio.tsx` as a full-screen layer (uses `public/wryxstudio.wasm`).
- Real Ubuntu WSL access goes only through `companion/windows` (browser cannot call WSL). Protocol version `1.1` must match in `src/devzone/wryxos/system/companion.ts` and `companion/windows/src/types.ts`. `system/linuxSystem.ts` handles identity/home/FS/system/processes; Wryxterm Linux tabs use companion PTY sessions; WryxPKG APT uses `system/linuxPackages.ts`. WryxFS (`/home/wryx/...`, package catalog) is browser-only virtual data and must stay labeled as such.
- `companion/windows/` is a separate pnpm project: run `pnpm install --frozen-lockfile`, `npx tsc`, `pnpm start` inside that folder. `start` runs `dist/main.js`, so rebuild after editing its `src/`.

## Avatars and presence
- `<UserAvatar userId={...} />` (`src/components/UserAvatar.tsx`) is the one avatar renderer. It resolves by primary `users` id through `AvatarDirectoryProvider`, cache-busts URLs via `?t=<avatarUpdatedAt>`, and falls back to initials. Pass `userId`, not snapshot URLs.
- `backend.userProfiles` builds the directory from reactive Convex rows; `src/App.tsx` merges the viewer's local Settings avatar on top. Avatar changes re-run subscriber queries automatically.
- Presence has one source of truth: `resolvePresence` / `isUserOnline` / `presenceLabel` in `src/utils/username.ts`, with a 45s staleness gate matching the server. Never read raw `friend.status`.

## Styling and conventions
- Tailwind CSS 4 tokens are in `src/index.css` (`--color-dark-*`, `--font-*`, gutter/radius tokens) with `@utility` classes: `clay-panel`, `clay-card`, `clay-pill`, `clay-inset`, `clay-btn-primary`, plus `clay-btn-teal` and `clay-btn-danger`. Reuse them; avoid raw hex and arbitrary spacing in app UI. Scoped cinematic CSS (`boot.css`, `study.css`) uses literal colors.
- Icons are Material Symbols names through `src/components/Icon.tsx`; lucide is installed but secondary.
- Shared class strings live in `src/lib/ui.ts`. Preserve the dark clay/pastel visual identity.
- TypeScript is strict with `noUnusedLocals`, `noUnusedParameters`, and `noFallthroughCasesInSwitch`; unused imports or parameters fail the build. `tsc -b` is project-wide and incremental; there is no single-file check.
- Motion respects `MotionConfig reducedMotion="user"`.
- Workspace mutations go through `setState` in `App.tsx`; no store or query library for demo state.

## Gotchas
- Workspace state is stored per account under `wryxhub_workspace_v6:<accountId>` (`user_…` in Clerk or local account email). Key helpers live in `src/utils/workspaceStorage.ts`.
- New accounts start from `createFreshState()` in `App.tsx`: own profile, default zone catalog owned by it (`ownDefaultZones` in `src/utils/freshWorkspace.ts`), and no message/inbox/notification/moderation history.
- Older buckets (`wryxhub_workspace_v4`, every `wryxhub_workspace_v5:*`) are deleted on load, not migrated. A bad shape sticks until that account's key is cleared. Blob URLs are stripped on save.
- Other storage keys include `wryx-session`, `wryx-accounts`, and theme keys (`wryxhub-theme`, `wryx-theme`, `freebuff-theme`).
- `pnpm test` only globs `src/utils/*.test.ts`; put pure-logic tests there (no DOM/Vitest). `wryxosSystem.test.ts` intentionally logs `[Lifecycle] boot hook failed`; 202 passing is green.
- `convex/convex.config.ts` registers `@convex-dev/resend` and declares `CLERK_JWT_ISSUER_DOMAIN` as required deployment env. Convex agent skills are vendored under `.agents/skills/` and `.claude/skills/`.
- Vite's watcher ignores `.tmp-chrome/` and `.tmp-*` (Windows-locked headless Chrome files), and dev responses send `Cache-Control: no-store`; keep both.
- Vercel + Convex: an unreachable Convex deployment makes `query()` / `mutation()` hang. `src/lib/convexClient.ts` validates `VITE_CONVEX_URL`; `src/pages/Login.tsx` races `checkUsername` / `registerUser` with 5s timeouts. Add the same guard to any new caller that can hang.
- Music never autoplays; `musicEngine.ts` uses Web Audio with an HTMLAudio fallback. Uploaded blob URLs break on reload.
- Static deploy: `pnpm build` → copy `dist/` to `/var/www/wryxhub` with root `nginx.conf` (SPA fallback, `/healthz`). `vercel.json` runs `pnpm build`, rewrites all paths to `/index.html`, and uses `VITE_CONVEX_URL` project env. `npx convex deploy` is separate from the Vercel build.
- The shell is Git Bash on Windows: use POSIX commands and forward-slash paths.
