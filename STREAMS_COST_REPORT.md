# WryxHub Streams & Replays — Phase 2 Cost & Infrastructure Feasibility Report

**Date:** Tue Dec 22 2026  
**Status:** Pre-implementation (mandatory cost verification before build)  
**Goal:** Native WebRTC public livestreaming (stream/watch/clip/record/replay), up to 20 simultaneous viewers per streamer, ₹0 additional monthly cost, without breaking Party calls or third-party SFUs.

---

## 1. Architecture Decision: Signaling

**Question:** Does the existing Party WebRTC signaling architecture support persistent multi-viewer broadcasting?

**Answer:** Partially — the *mechanism* (Supabase Postgres `call_signals`/`callRooms`/`callParticipants` + the `signaling.*` Edge Function actions + Supabase Realtime Postgres Changes) can carry stream signals, BUT the Party code is call-centric and must remain untouched. Streams require **extension + isolation**, not reuse of call tables directly.

### What Party already has (reusable patterns, not code)
| Pattern | How streams reuses it |
|---|---|
| `signaling.sendSignal(clientKey, receiverId, type, payload, caller)` | Same wrapper, new `streamSignals` table + `streams.sendStreamSignal` action |
| `pendingSignals` query (Realtime-fed) | `pendingStreamSignals` query on `streamSignals` |
| `RTCPeerConnection` per remote peer (`createPeerConnection`) | Same factory; streamer holds up to 20 outbound PCs, each viewer 1 inbound PC |
| `DEFAULT_ICE_SERVERS` (public STUN) + TURN minted server-side | Same; stream signaling uses identical ICE config |
| Client never chooses its own user id; server resolves from Clerk JWT | Same `resolveIdentity` → `createDocumentCtx` pattern |
| 8s `invokeApi` timeout + concurrency guard | Same guard for all stream API calls |

### What must be NEW (isolated from Party)
- `streamRooms` table — one row per live broadcast (streamer, title, category, status, viewer count, startedAt)
- `streamViewers` table — atomic slot reservations (one row per viewer + stream), unique constraint `(streamId, viewerUserId)`, status joined/left
- `streamSignals` table — SDP/ICE addressed to viewer row ids (analogous to `callSignals`)
- `streamClips` / `streamRecordings` tables — clip and recording metadata, states, B2 URLs
- Edge Function module `streams.ts` with actions: `createStream`, `endStream`, `joinStream`, `leaveStream`, `sendStreamSignal`, `createClip`, `listLiveStreams`, `getStream`
- Separate Realtime channel / `clientKey` scope: `stream-<externalId>` (never `call-<...>`)
- No Party code touched; no `callRooms`/`callParticipants`/`callSignals` writes from stream logic

**Capacity rule (20 viewers):** `streamViewers` insert is gated by `COUNT(*) WHERE streamId = X AND status='joined' < 20` inside a single transaction/atomic check. Viewer 21 gets a capacity error. Reconnection without double-counting handled by upsert-on-existing-viewer row.

**Recording peer:** A dedicated server-side (or streamer-side headless) `RTCPeerConnection` subscribes to the streamer's track; it does NOT consume a viewer slot.

---

## 2. Cost Breakdown (₹0 additional monthly cost target)

| Component | Option | Free Tier | Cost at 20-viewer streams | Notes |
|---|---|---|---|---|
| Frontend hosting | Vercel (Hobby) | 100 GB bandwidth, unlimited builds | ₹0 | SPA static deploy; `vercel.json` rewrites all paths to `/index.html` |
| Backend / DB | Supabase Cloud (Free) | 500 MB DB, 2 GB bandwidth, 1 GB Realtime, 1 GB file | ₹0 | `api` Edge Function, RLS, storage buckets |
| Auth | Clerk (Free) | Up to 10,000 MAU | ₹0 | Third-party JWT to Supabase |
| Live stream media | P2P WebRTC (no media server) | n/a — viewer/streamer bandwidth | ₹0 | Streamer upload = bottleneck; no SFU cost |
| Clips + recording storage | Backblaze B2 (S3-compatible) | First 10 GB free, $0.005/GB after | ₹0–₹~300/mo | Clips are short (15–60s MP4); 10 GB ≈ hundreds of clips |
| WebSocket signaling server | Not needed | n/a | ₹0 | **Decision: drop Node.js WebSocket server.** Supabase Postgres + Realtime already carries signals (the Party pattern). No separate server to host, patch, or pay for. |
| FFmpeg recording worker | Streamer-side headless browser / FFmpeg WASM or self-hosted | Depends on host | ₹0 target | Investigate: Render free tier, Railway trial, or streamer-browser MediaRecorder fallback. See section 4. |

**Total recurring: ₹0** (within free tiers). B2 overages only if clip storage exceeds 10 GB.

### Cost verification notes
- Supabase Realtime free tier: 1 GB of messages/month. Each stream signal (offer/answer/ICE) is small; 20 viewers × signals ≈ well within 1 GB for modest usage. Heavy 24/7 streaming would need monitoring.
- Supabase DB free tier 500 MB: stream metadata is small; clip rows are small (URLs + timestamps). Actual media lives in B2, not Supabase Storage.
- Vercel Hobby bandwidth 100 GB/month: plenty for the SPA + API calls; media does not flow through Vercel.

---

## 3. Recording Worker Feasibility (FFmpeg)

Requirements: dedicated recording peer separate from 20 viewer connections; AV sync; timestamped segments; rolling 5-min DVR buffer; cleanup.

| Approach | Zero-cost? | AV sync | DVR buffer | Notes |
|---|---|---|---|---|
| Streamer-browser `MediaRecorder` + FFmpeg WASM | Yes (client-side) | OK | Hard (browser memory) | Simplest; recording dies if streamer closes tab |
| Headless streamer (Puppeteer/ffmpeg client) on free host | Render/Railway free tier (limited) | Good | Good | Free tiers sleep; not reliable 24/7 |
| Self-hosted FFmpeg worker (own VPS/home server) | Yes if hardware owned | Best | Best | Requires existing hardware; not ₹0 if renting |
| Serverless FFmpeg (B2 lambda) | No free tier reliably | Good | Good | Vercel/Netlify serverless unsuitable (long-running) |

**Recommendation:** Phase 1 MVP uses streamer-side `MediaRecorder` + FFmpeg WASM (client-side, zero-cost, no new infra). Phase 2 evaluates a self-hosted or Render/Railway FFmpeg worker if the streamer wants persistent 5-min DVR + server-side upload to B2. Defer the dedicated recording worker until usage justifies it.

---

## 4. Signaling Server Decision

**Drop the separate Node.js WebSocket signaling server.** The existing Supabase `api` Edge Function + `call_signals` pattern already provides durable, Realtime-backed signaling at zero additional cost. Running a separate Node.js WebSocket server would add:
- A host to pay for (Render/Railway free tiers sleep after inactivity — bad for signaling)
- Uptime/patching responsibility
- Duplicate transport when Postgres Realtime already pushes signals

Extend the `api` Edge Function with a `streams` module instead. Zero new infrastructure.

---

## 5. Risk / Acceptance-Test Failure Conditions

Per requirements, acceptance tests must cover:

| Failure | Mitigation / Test |
|---|---|
| Recording worker offline | Streamer-side MediaRecorder fallback; surface "recording unavailable" toast |
| Signaling offline | `invokeApi` 8s timeout + retry; fall back to local-only demo; show "stream unavailable" |
| TURN unavailable | Public STUN default; P2P may fail on strict NAT — show connection error, suggest TURN |
| B2 quota reached | Catch B2 403/insufficient funds; fail clip/upload gracefully, keep local MP4 |
| Upload failure | Retry with backoff; preserve clip metadata as `Failed` state |
| Weak internet | Adaptive: lower bitrate, disable camera, offer audio-only; ICE candidate gathering timeout |
| Streamer disconnect | End stream, mark `streamRooms` ended, release viewer slots |
| Viewer 21st connection | Atomic capacity check → capacity message, reject join |

---

## 6. Go / No-Go

**GO.** All required infrastructure exists at zero additional cost:
- Vercel + Supabase Free + Clerk Free + B2 10 GB free
- No new server needed (reuse `api` Edge Function + Postgres Realtime for signaling)
- FFmpeg recording deferred to streamer-side MediaRecorder WASM (zero infra)

Immediate next step: Phase 3 — Supabase migrations for streams schema (`streamRooms`, `streamViewers`, `streamSignals`, `streamClips`, `streamRecordings`).
