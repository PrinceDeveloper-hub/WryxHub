# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Friend groups and small builder/creator squads who want one shared workspace to hang out, code, study, listen to music, and share screens without switching between separate tools.

Secondary user roles present in the application:
- Community/workspace administrators managing users, moderation, and streams (`/admin/*`).
- Unauthenticated visitors browsing guest pages (`/`, `/manifesto`, `/arsenal`, `/signal`).

## Product Purpose

WryxHub brings everyday social hangouts (channels/zones, inbox/DMs, friends, parties/crews, WebRTC voice & video calls, screen-share replays, Jamendo music discovery) together with built-in work and learning environments (WryxOS Dev Zone, WryxStudio Design Zone, Study Zone) in a single browser workspace.

## Positioning

Built-in workspaces — **WryxOS Dev Zone** (browser virtual desktop with optional real Ubuntu WSL integration via the Windows companion), **WryxStudio Design Zone** (WASM-backed creative tool), and **Study Zone** — live inside the same hub as voice parties, calls, music, and replays, eliminating context switching between chat apps and work tools.

## Operating Context

- **Browser workspace:** Vite 7 + React 19 + TypeScript SPA with URL-driven routes (`src/routes/paths.ts`), per-account `localStorage` persistence (`wryxhub_workspace_v6:<accountId>`), and lazy-loaded screens.
- **Guest marketing surface:** Public pages at `/`, `/manifesto`, `/arsenal`, and `/signal` (`src/pages/guest/`), plus auth pages at `/login`, `/signup`, and `/admin/login`.
- **Optional live cloud stack:** Clerk authentication + Supabase (Postgres, Realtime, Storage, Edge Functions) mounted only when `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`, and `VITE_SUPABASE_PUBLISHABLE_KEY` are configured.
- **Optional desktop bridge:** `companion/windows/` (separate pnpm Node/TS process) connects the browser's WryxOS Dev Zone to real Ubuntu WSL over loopback WebSocket (protocol `1.1`).
- **Media & discovery integrations:** Native browser WebRTC P2P mesh (2–8 participants) with optional TURN credentials; Jamendo music discovery via Edge Function proxy (`supabase/functions/jamendo`); Supabase Storage buckets (`avatars`, `community-images`, `inbox-attachments`, `study-files`).

## Capabilities and Constraints

Confirmed from the codebase:
- **Core screens:** Overview, Inbox, Friends, Discover, Parties/Crews, Streams & Replay Player, Music (home, discover, library, artist, album), Dev Zone (`WryxOS`), Design Zone (`WryxStudio`), Study Zone (`/zones/study?tab=...`), Voice/Video & Direct Calls, Settings, and Admin (overview, users, moderation, streams).
- **Local-first fallback:** When Clerk/Supabase keys are absent, the app runs in on-device local mode with per-account storage and no pre-seeded demo accounts. New accounts start from a fresh workspace with no inherited messages, inbox, or moderation history.
- **Honest environment boundaries:** WryxFS (`/home/wryx/...`, KERNEXT, browser apps, package catalog) is a browser-only virtual workspace and must remain labeled as such; real Ubuntu/WSL filesystem, PTY, and APT operations require the `companion/windows` bridge.
- **Study Zone limits:** File listing uses the `study-files` Supabase Edge Function; other Study routes require `VITE_API_BASE_URL`. The Study AI Tutor is currently disabled (`studyAiTutorAvailable = false` because `POST /api/zones/study/ai-tutor` returns 501).
- **Auth & roles:** Admin access requires Clerk `publicMetadata.role === "admin"` or allowlisted emails (`VITE_ADMIN_EMAILS`). All Supabase database writes go through the `api` Edge Function; clients have SELECT-only RLS.
- **Avatars & presence:** User avatars resolve dynamically by primary `users` id via `<UserAvatar userId={...} />` with cache-busting; online/offline presence enforces a 45s staleness gate shared between client and server.
- **Terminology:** *Zones* (community spaces mapped to `/zones/<slug>`), *Parties / Crews*, *WryxOS* (Dev Zone), *WryxStudio* (Design Zone), *WryxBridge* (Windows WSL companion), *Streams / Replays*.
- **Unconfirmed constraints (open):** Specific accessibility conformance targets (e.g., WCAG AA), monetization/pricing truth, and whether guest-page metrics/origin copy will be replaced were not confirmed during `init`.

## Brand Commitments

- **Name:** WryxHub (sub-products: WryxOS, WryxStudio, WryxBridge, WryxFS).
- **Icon asset:** `public/favicon.svg`.
- **Voice cue present in repo copy:** Informal, direct, builder-friendly language (e.g., "hang out", "squads, builders, and friends"). Formal voice guidelines are not yet locked.

## Evidence on Hand

- **Local visual & media assets:**
  - `src/assets/images/` — 27 images covering WryxHub 3D illustrations (`wryx_voice_lounge_3d_*.jpg`, `wryx_linux_workbench_3d_*.jpg`, `wryx_screen_replay_3d_*.jpg`, `wryx_squad_zones_3d_*.jpg`), banners, study art, music covers, avatars, and `wryxos_wallpaper_*.jpg` (copied to `dist` by Vite plugin).
  - `public/` — `favicon.svg`, `wryxos_wallpaper_*.jpg`, `wryxstudio.wasm`, legacy `wryxos_web.*` / `kernext_core.wasm` / `wryxos_core.wasm`, `sw.js`, and `avatar_alex_*.jpg`.
  - Note: `public/WryxOS_Signature_Professional_Boot_BGM.wav` referenced by `src/devzone/wryxos/system/bootAudio.ts` is currently absent in the working tree.
- **Guest marketing copy (`src/data/guestData.ts`, `src/pages/guest/*.tsx`):** Contains claims and placeholders such as `"Bengaluru & SF"`, `"Member 1, Member 2 & 18 builders live in #late-night-build"`, `"14 ms"`, `"12 native compilers"`, and `"1080p 60fps"`. Treat these as **unverified/placeholder copy** unless the team verifies them before shipping — do not fabricate metrics, testimonials, live member counts, or pricing.
- **Live data absence:** Supabase migrations and Edge Functions have not been verified against a live production project in the repository docs (`AGENTS.md`).

## Product Principles

1. **One hub, not six tabs:** Keep social hangouts (voice, DMs, music, replays) and active work/study environments (Dev, Design, Study zones) reachable inside one continuous workspace.
2. **Real vs. simulated stays honest:** Never present virtual WryxFS/demo state or disabled endpoints (such as Study AI Tutor) as live system execution.
3. **Local-first by default, live when configured:** Keep the workspace functional on-device without mandatory cloud credentials while honoring live Supabase/Clerk state when present.
4. **Per-account isolation:** Never leak workspace state, history, or client-supplied identity across accounts.
