# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
pnpm dev          # Vite dev server
pnpm typecheck    # tsc -b — main gate (tsconfig.app.json + tsconfig.node.json)
pnpm test         # tsx --test src/utils/*.test.ts (node:test, 10 files, 66 tests)
pnpm build        # tsc -b && vite build
npx convex dev    # separate terminal; pushes schema/functions + generates _generated
```

- No lint script; verify with `pnpm typecheck` + `pnpm test`.
- `pnpm typecheck` does **not** typecheck `convex/` — it has its own `convex/tsconfig.json`. Run `npx convex dev` (or `npx tsc -p convex`) after editing `convex/`.
- `pnpm test` only globs `src/utils/*.test.ts`; put pure-logic tests there (no DOM/Vitest).
- Copy `.env.example` to `.env.local` for local config; never commit `.env.local` or secrets. Only `VITE_*` reaches the browser.
- `pnpm-lock.yaml` (pnpm). No `npm` or `yarn`.

## Architecture

**Three independent layers** — the app works in any combination:

1. **UI/demo state (local-first)** — `src/App.tsx` (~2.5k lines) owns all workspace state, seeded from `src/data/mockData.ts` and persisted per account to `localStorage` (key: `wryxhub_workspace_v6:<accountId>`). No store or query library.
2. **Convex (optional live backend)** — selected by `VITE_CONVEX_URL`. `src/lib/backendConvex.tsx` implements `BackendActions` bridge, wraps errors in a boundary that falls back to local demo, and logs failures via `fire()`. Convex data overrides demo state when present (`backendInbox ?? state.inbox`).
3. **Clerk (optional auth)** — selected by `VITE_CLERK_PUBLISHABLE_KEY`; otherwise on-device accounts in `localStorage` (`wryx-accounts`, `wryx-session`). `src/lib/auth.ts` exports the single `useAuth`; it picks implementation at build time so hook order is stable.

**URLs are the source of truth.** `src/routes/paths.ts` maps screens ↔ paths (`/overview`, `/inbox`, `/friends`, `/discover`, `/crew`, `/streams`, `/music`, `/dev-zone`, `/design-zone`, `/settings`, `/call`, `/call/direct`, `/zones/<slug>`, `/streams/<id>`, `/admin/*`). `src/main.tsx` has one `WorkspaceRoute` catch-all so the workspace never remounts; `src/App.tsx` syncs `activeScreen` from pathname via `resolveRoute`, and switches screens by navigating with `screenPath` / `zonePath`, never by setting `activeScreen` alone.

**Routing stack in `src/main.tsx`:**
- Public guest pages from `src/pages/guest/*` under `GuestLayout` (`/`, `/manifesto`, `/arsenal`, `/signal`)
- Auth pages (`/login`, `/signup`, `/admin/login`)
- Legacy `/app` redirects
- Catch-all workspace route (views are `React.lazy` in `App.tsx` wrapped in `ScreenErrorBoundary`)

**Zone routing:** `/zones/<slug>` opens `dashboard`, unless the zone is `dev` → `dev-zone`, or `design` → `design-zone`. A zone with `slug === 'study'` renders `StudyZoneView` instead of `DashboardView`; study tabs are query params (`/zones/study?tab=...` via `useSearchParams`), not `/zones/study/<tab>`.

**Adding a screen:**
1. Add `WorkspaceScreen` in `src/types.ts`
2. Add to `PAGE_PATHS` + `PATH_TO_SCREEN` + `screenPath` in `src/routes/paths.ts` (admin screens also need `ADMIN_PATHS`)
3. Create `src/views/XView.tsx`
4. Lazy import + render branch in `src/App.tsx`
5. Add nav in `src/components/LeftSidebar.tsx` (or `AdminLeftSidebar.tsx`)

## Auth

`src/lib/auth.ts` exports the one `useAuth`; screens must use it (or `useLocalAuth` / `clerkConfigured` from the same layer) and never read session storage keys directly.

- **Clerk mode** (key set): `main.tsx` mounts `ClerkProvider` (+ `ConvexProviderWithClerk` when Convex configured). `/login` and `/signup` render `src/pages/Login.tsx` (username + phone handling, password, Device Trust, MFA); `/admin/login` uses `src/components/auth/ClerkSignInForm.tsx`.
- **Local mode** (no key): `LocalAuthProvider` is the only store. Accounts created on device via `/signup` and hashed into `wryx-accounts`; session is `wryx-session`. Legacy `freebuff-*` keys purged at module load. **No demo accounts ship with the repo.**
- Admin = Clerk `publicMetadata.role === "admin"`, or email in `VITE_ADMIN_EMAILS` (`VITE_CLERK_ADMIN_EMAILS` legacy alias; see `src/lib/adminEmails.ts`). In local mode the allowlist is the only way to get admin — add your email to `.env.local` before creating that account.
- Route guards: `RequireAuth` in `main.tsx` (workspace needs session, `/admin/*` needs `role === "admin"`).
- Password rules shared: `MIN_PASSWORD_LENGTH = 8` and 0-4 score in `src/utils/passwordStrength.ts` (matches Clerk instance minimum); `src/components/PasswordStrengthMeter.tsx` renders four-bar signal under new-password fields.

## Convex

- Use object-form functions (`query({ args, handler })`), `v.*` validators, and existing index patterns.
- `convex/convex.config.ts` registers `@convex-dev/resend` component and declares `CLERK_JWT_ISSUER_DOMAIN` as required deployment env.
- **Two parallel models (55 tables in `convex/schema.ts`):**
  - **Flat demo tables** (UI bridge): `zones`, `zoneMembers`, `chatMessages`, `inboxThreads`, `inboxMessages`, `crews`, `callRooms`, `callParticipants`, `voiceChannelPresence`, `watchParties`, plus study tables. These carry `ownerKey` so each account's workspace is private.
  - **Larger workspace model** (`convex/workspace.ts` + `users.ts`, `files.ts`): `workspaces`/`channels`/`messages`/`conversations`/`meetings` — **not wired to the UI**. Check before assuming a table is live.
- Call media is native browser WebRTC: `src/lib/webrtc/*` + `src/hooks/useWebRTC.ts` keep one `RTCPeerConnection` per remote participant (P2P mesh, 2–8 people). `convex/signaling.ts` stores SDP/ICE rows in `callSignals`; client subscribes with `watchQuery` and addresses participant document ids, never client-supplied user ids. `convex/calls.ts` owns room lifecycle.
- Voice channels reuse same rooms (`clientKey` `voice-<zone externalId>`, scope `voice-channel`) with `voiceChannelPresence` heartbeats (60s TTL). Calls connect directly peer-to-peer over public STUN (no TURN relay).
- Study backend is `convex/study.ts`, exposing only `listStudyFiles` (read by `convex/http.ts` `/api/zones/study/files`). Upload/AI tutor/quiz functions removed; `.env.example`'s `GROQ_*` vars unused.
- `convex/http.ts` exposes unauthenticated REST surface on `<deployment>.convex.site` (CORS `*`; dispatches `api.admin`, `api.chat`, `api.inbox`, `api.study`; many endpoints return `501 not_implemented`). Because it has no identity, `ownerKey`-scoped rows are invisible there.
- Set deployment secrets with `npx convex env set`; only `VITE_*` reaches browser. Uploads use Convex storage (15 MB cap).
- **Study Zone exception**: `src/views/StudyZoneView.tsx` calls REST client in `src/api/client.ts` (only active when `VITE_API_BASE_URL` points at the Convex `.convex.site` origin) instead of the bridge. `studyAiTutorAvailable = false` there because `POST /api/zones/study/ai-tutor` returns 501. Only Study Zone imports this client.

## Styling & Conventions

- Tailwind 4 with repo tokens in `src/index.css` (`--color-dark-*`, `--font-*`, `gutter-*`) and `@utility` classes: `clay-panel|clay-card|clay-pill|clay-inset|clay-btn-primary` (plus `clay-btn-teal|clay-btn-danger`). Reuse them; no raw hex or arbitrary spacing in app UI. Scoped cinematic CSS (`boot.css`, `study.css`) is the exception and uses literal colors.
- Icons are Material Symbols names via `src/components/Icon.tsx` (lucide installed but secondary).
- Shared class strings live in `src/lib/ui.ts`.
- `@/*` → `src/*` (tsconfig + vite alias).
- Workspace mutations go through `setState` in `App.tsx`.

## Key Files

| File | Purpose |
|------|---------|
| `src/App.tsx` | Workspace state owner (~2.5k lines), persists per account to localStorage |
| `src/routes/paths.ts` | URL ↔ screen mapping, `resolveRoute`, `screenPath`, `zonePath` |
| `src/types.ts` | `WorkspaceScreen` union, `ZoneItem`, `ChatMessage`, `InboxMessage`, Call/Music/Admin types |
| `src/main.tsx` | Provider stack, routing, `RequireAuth` guard |
| `src/lib/auth.ts` | Single `useAuth` export (Clerk vs Local at build time) |
| `src/lib/backend.ts` / `backendConvex.tsx` | UI↔Convex bridge with local fallback |
| `src/utils/workspaceStorage.ts` | localStorage key helpers (`wryxhub_workspace_v6:<accountId>`) |
| `src/utils/freshWorkspace.ts` | `createFreshState()`, `ownDefaultZones` for new accounts |
| `vite.config.ts` | `copy-unbundled-src-assets` plugin for `/src/assets/images/`, no-store headers, ignored watcher dirs |
| `convex/schema.ts` | 55 tables, two parallel models |

## Gotchas

- **Per-account storage**: Workspace state stored under `wryxhub_workspace_v6:<accountId>` (`accountId` = Clerk `user_…` or local account email). New account never loads previous one's workspace. Older buckets (`wryxhub_workspace_v4`, `wryxhub_workspace_v5:*`) deleted on load, not migrated. Bad shape sticks — clear that account's key to reset. Blob URLs stripped on save.
- **Brand-new account** starts from `createFreshState()` in `App.tsx`: own profile, default zone catalog owned by it (`ownDefaultZones` in `freshWorkspace.ts`), **no history** (no messages, inbox, notifications, moderation rows). Convex chat/inbox/crew/zone rows keyed by `ownerKey` keep accounts isolated.
- **Inbox edits persist per account**; Convex threads still win when configured.
- **Vite watcher ignores** `.tmp-chrome/` and `.tmp-*` (Windows-locked headless Chrome files). Dev responses send `Cache-Control: no-store`; keep both.
- **Vercel + Convex**: Unreachable Convex deployment makes `query()`/`mutation()` hang. `src/lib/convexClient.ts` validates `VITE_CONVEX_URL`; `src/lib/backendConvex.tsx` wraps friend actions in `withTimeout()` (8s) and `src/pages/Login.tsx` races `checkUsername`/`registerUser` with 5s timeouts. Add same guard to any new caller that can hang.
- **Deploy**: Static — `pnpm build` → copy `dist/` to `/var/www/wryxhub` with root `nginx.conf` (SPA fallback, `/healthz`). `vercel.json` runs `pnpm build`, rewrites all paths to `/index.html`, uses `VITE_CONVEX_URL` from project env. `npx convex deploy` separate from Vercel build.
- **Dev Zone** (`src/devzone/wryxos/`, plain TS): `BootScreen.tsx` → boot cinematic (~30s timeline in `system/bootPresentation.ts`) → `system/boot.ts` boot manager → desktop `App.tsx`. `system/bootAudio.ts` plays `public/WryxOS_Signature_Professional_Boot_BGM.wav` once when boot cinematic starts (10s self-fading phrase, not looped), retries on first gesture if autoplay blocked, stops on failure/hand-off/unmount. Rust/WASM pieces (`public/wryxos_web.*`, `src/devzone/wasmBridge.ts`) are legacy and not imported by desktop — do not rebuild WASM to change Dev Zone UI.
- **Design Zone** mounts `src/devzone/wryxstudio/WryxStudio.tsx` as full-screen layer (uses `public/wryxstudio.wasm`).
- **Images**: Root-relative `/src/assets/images/...` (`IMAGES` in `src/data/mockData.ts`); the `copy-unbundled-src-assets` plugin in `vite.config.ts` copies them into `dist` — keep it. `public/` assets (WASM modules, wallpaper, boot BGM) served/copied from site root.
- `convex/_generated/` is generated; don't hand-edit. Non-clean `git status` expected while `npx convex dev` runs.
- `wryxosSystem.test.ts` intentionally logs `[Lifecycle] boot hook failed` — 66 passing is green.

## Root Folders NOT Part of Root Build/Typecheck

- `study/` — standalone AI Studio prototype (own `package.json`, `bun.lock`, Express server, Gemini). Live Study Zone is `src/views/StudyZoneView.tsx` + `src/components/study/`.
- `companion/windows/` — separate Node project for WryxOS Windows companion (loopback WebSocket bridge); install/build/run inside that folder.
- `wryxos/`, `wryxstudio/` — Rust crates built by `pnpm build:wasm` / `pnpm build:studio` (bash + Rust + wasm-pack); unrelated to normal UI work.
- `design/` — design prompts/HTML references.

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->
