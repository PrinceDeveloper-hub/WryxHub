# WryxHub — Audit & Implementation Roadmap

Status: **proposal, no application code written yet.**
This document is the Phase 1 deliverable: what exists today, what is missing, how the
platform will be structured, and the order it will be built in.

---

## 1. Audit of the existing repository

### What is actually here

A **single-page marketing site**, built from scratch in this folder, nothing else.

| Area | State |
| --- | --- |
| Runtime | Vite 7 + React 19 + TypeScript 5.9, pnpm 12.18 |
| Styling | Tailwind CSS v4 via `@tailwindcss/vite`, tokens in `src/index.css` `@theme` |
| UI kit | shadcn-style scaffolding only: `components.json`, `lib/utils.ts` (`cn`), `components/ui/button.tsx` |
| Motion | Framer Motion 12 (hero time reveal, scroll-driven pinned statement, split scale) |
| Page structure | Hero (canvas bowl glow + logo grid) → pinned letter-reveal statement → dark split (ship image) → features grid → closing CTA |
| Components | `BowlGlow`, `Hero`, `Navbar`, `Statement`, `Reveal`, `Split`, `Features`, `Closing`, `DemoButton` |
| CSS | ~1,050 lines of bespoke component CSS in `src/index.css` (nav pill, dot→arrow button, hairlines, mobile rules) |
| Assets | One remote image (ship), one font stylesheet (Inter Tight 400/500/600) |
| Routing | None — a single `App` renders five sections |
| Backend | None |
| Database | None |
| Realtime | None |
| Auth | None |
| Tests / CI | None |
| Env / secrets | No `.env` files |
| Git | **Not a repository** (`fatal: not a git repository`) |
| Toolchain | Node 26.8.2, pnpm 12.18.0, no Docker, no MySQL client installed |

Verified before this audit: `pnpm build` (`tsc -b && vite build`) exits 0, and the page
has no horizontal overflow from 360 px to 1440 px.

### Brand identity that must be preserved

- Wordmark: **WryxHub**, wave mark inside a cobalt disc.
- Type: **Inter Tight**, 400/500/600, tight negative tracking (−0.02 to −0.04 em).
- Palette: ink `#0b1d3a`, ink-2 `#1d2f4f`, brand `#5b7cf0`, signal cyan `#2fe0d0`,
  dark panel `#0e1f3d`, paper `#ffffff`.
- Composition habits: hairline rules, generous negative space, 400-weight display type,
  layout anchored to a `clamp(20px, 5.7vw, 82px)` gutter.
- Motion: one easing curve, `cubic-bezier(0.22, 0.7, 0.2, 1)`, slow and confident.
- Assistant name already in the site: **Hal**.

### What the roadmap must therefore add

Everything below the public site: a workspace shell, an API, a database, auth, realtime,
media, storage, and AI. None of it exists yet.

---

## 2. Conflicts found in the brief (need a decision)

1. **The existing site is about ports, the new product is a communication platform.**
   The live page says "Meet Hal, your AI teammate for port operators" and
   "Port operators trust WryxHub". The new tagline is "One Space. Every Conversation."
   The brief also says to preserve existing branding and content.
   These cannot both be true. Recommended: keep every layout, animation, token and
   component, rewrite only the words — hero headline, trust line, split copy, feature
   cells — around the communication platform, and keep **Hal** as the assistant name so
   the AI has continuity with the current site. No visual redesign.
2. **`docs` and pricing pages listed in §8 do not exist.** They are new routes on the
   same design system, not new designs.
3. **No MySQL and no Docker on this machine.** A development database has to be either a
   local MySQL install or a managed instance; this is an environment decision, not a
   code one.
4. **Not a git repository.** Phased work needs checkpoints. `git init` + local commits
   only, nothing pushed without permission.

---

## 3. Original product concept — "one floor, not five apps"

This is the part that must not look or behave like Discord, Slack, Zoom or Meet.
The concept is a **single continuous floor** per space: conversation and live sessions
are the same surface, seen from different angles.

### Core layout (deliberately not a three-column chat app)

- **Timeline** — the canvas. One vertical, continuous stream per room. Messages, files,
  decisions and *live sessions themselves* are typed events in that stream, in time order.
  There is no separate "meetings" area, no channel list column.
- **Orbit** — a floating rail of spaces (stacked discs, not a tall list of servers) at the
  left edge. It collapses to a single disc when idle and expands on hover/focus.
  On mobile it becomes a bottom dock.
- **Beacon** — a slim floating header showing which room you are in, who is present, and
  two verbs: **Take the floor** (go live) and **Ask Hal**.
- **Wing** — a contextual panel that slides in from the right *only when needed*:
  `Context` (files, links, decisions), `Session` (live audio/video), `Hal` (assistant).
  Closed by default, so the timeline keeps the full width. This replaces the permanent
  third column everything else uses.

### Meetings as a continuation, not a destination

- **Take the floor** turns the current room into a live session. The session docks in the
  **Wing** while the conversation stays visible beside it — no full-screen takeover, no
  "you are in a meeting now" mode.
- The stage is a **floor**: the active speaker is large; other participants form a compact
  column of tiles rather than an equal grid. Screen share becomes a **desk layer** that
  slides over the stage and can be pinned side-by-side.
- Polls, raised hands, reactions and decisions appear **as timeline cards in real time**,
  so the room's history records what happened while people were talking.
- Ending a session produces a **Session Event** pinned into the timeline at that moment:
  duration, participants, summary, decisions, action items, transcript, recording
  reference. Meeting history is conversation history — there is nothing separate to find.
- **Side floors** replace breakout rooms: subordinate live spaces that dock beside the
  main floor and rejoin it.

### Communities without a channel list

- A space has **Collections** — curator-defined groupings of rooms (e.g. "Ship room",
  "Design desk") shown as a horizontal spine, plus a **Pinboard** for announcements and
  forum-style posts. No sidebar tree of text channels.
- Roles: owner, admin, moderator, member, guest, with per-room permission overrides.

### One search, one identity

- **Reach** (⌘K / Ctrl-K) searches messages, people, spaces, files, summaries,
  transcripts and decisions in one permission-aware surface, grouped by context, each
  result jumping to its exact position in a timeline.
- **Trails** — reply threads that branch off a message and rejoin the timeline, shown as a
  hairline that opens in the Wing instead of a nested indentation pattern.

### Hal, natively in the flow

- Selecting any range of the timeline offers **Ask Hal about this** — Hal answers in a card
  anchored to that range, not in a separate chatbot page.
- Hal summarises a room, extracts tasks, translates a message, finds a decision, and
  prepares a follow-up from a Session Event.
- Every Hal output records which messages or transcript segments it was derived from.

### Visual language

The app inherits the marketing site's tokens: paper-white surfaces, navy ink, cobalt
`#5b7cf0` for interaction, cyan `#2fe0d0` reserved for *live* signals (a thin live line on
any active session), hairline rules for structure, Inter Tight for everything, and the
same easing curve. A screenshot with the logo removed should still read as WryxHub.

---

## 4. Target architecture

```
wryxhub/
├─ apps/
│  ├─ web/                 # Vite + React SPA — public site at /, product at /app
│  │  └─ src/{routes,components,features,lib}
│  └─ api/                 # Express + TypeScript + Socket.IO (REST at /api/v1)
│     ├─ src/{modules,db,middleware,jobs,realtime}
│     └─ drizzle/          # schema + migrations
├─ packages/
│  ├─ shared/              # zod contracts, DTOs, socket event types, permissions
│  └─ design/              # Tailwind @theme tokens + primitives shared by both
├─ docs/
├─ pnpm-workspace.yaml
└─ package.json
```

- **Migration path for the existing site:** move `src/` to `apps/web/src/`, keep every
  component and the CSS byte-identical, extract the palette into `packages/design`, then
  verify the page still measures identically (no overflow 360–1440, reveals intact).
  The homepage markup is not redesigned.
- **Routing:** React Router data router. Public routes `/`, `/product`, `/features`,
  `/use-cases`, `/pricing`, `/about`, `/contact`, `/docs`; product routes under `/app/*`
  with a loader-based auth guard.
- **API shape:** versioned REST for reads/writes, Convex subscriptions for message,
  presence, signaling, and call state; native WebRTC carries media peer-to-peer.
  Contracts live in `packages/shared` so client and server validate with the same
  zod schemas.
- **Auth:** server sessions in httpOnly cookies (not localStorage JWTs), argon2id hashing,
  Google OAuth (PKCE), hashed single-use verification and reset tokens, RBAC middleware.
- **Storage:** object storage behind a small adapter interface (local disk for dev,
  S3-compatible in production) with signed, short-lived URLs for private files.
- **Media:** native browser WebRTC with a peer-to-peer mesh for small rooms (2–8
  people), SDP/ICE relayed through Convex, public STUN by default and optional
  short-lived TURN credentials minted server-side. No hosted SFU or media SDK.
- **AI:** a provider interface with one implementation to start; transcription from session
  tracks, summaries and translations stored as derived artifacts with provenance, gated by
  room consent settings.
- **Scale path:** single Node process first; when needed, Socket.IO Redis adapter and
  separate workers for transcription/summary jobs. No extra infrastructure before it hurts.

### Data model sketch (MySQL + Drizzle)

`users`, `oauth_accounts`, `sessions`, `verification_tokens`, `password_resets`,
`spaces`, `space_members`, `roles`, `role_permissions`, `collections`, `rooms`,
`room_members`, `messages`, `message_edits`, `reactions`, `attachments`, `files`,
`live_sessions`, `session_participants`, `recordings`, `transcripts`,
`transcript_segments`, `summaries`, `decisions`, `action_items`, `notifications`,
`notification_prefs`, `audit_logs`, `calendar_events`, `bots`, `webhook_endpoints`.

Indexes on every foreign key, composite `(room_id, created_at)` for timeline paging,
full-text index for message search, unique `(space_id, slug)`.

---

## 5. Phases, deliverables, and how each is verified

**Phase 0 — Audit & roadmap (this document).**
Done when the existing site is measured, the architecture is agreed, and open decisions
are answered. No application code.

**Phase 1 — Workspace foundation (no visual change).**
Convert to pnpm workspaces, move the site to `apps/web`, add `apps/api` and
`packages/shared` + `packages/design`, add root scripts (`dev`, `build`, `typecheck`,
`db:*`). *Verify:* marketing page still builds, still has zero horizontal overflow at
360/390/768/1440, hero and statement animations still run, `pnpm -r typecheck` clean.

**Phase 2 — Data, auth, and session security.**
Drizzle schema + first migration, Express skeleton with helmet, rate limiting, zod
validation, structured errors, session cookies, email/password + Google OAuth, email
verification, password reset, account settings (profile, export, deletion), RBAC.
*Verify:* end-to-end signup → verify → login → logout against a real database; unverified
accounts blocked; permission matrix unit-tested.

**Phase 3 — Application shell and original IA (real data only).**
Orbit, Beacon, Timeline, Wing, Reach (⌘K), responsive behaviour (dock / bottom sheet),
empty states, loading and error states. *Verify:* keyboard-only navigation, focus order,
Escape/back behaviour, no overflow 360–1440, shell renders only records returned by the API.

**Phase 4 — Wryx Connect.**
Rooms and messages, Trails, reactions, mentions, edits, pins, attachments, presence and
typing over Socket.IO, message search with paging. *Verify:* two browsers exchange
messages live; reconnect recovers missed events; attachment access denied across spaces.

**Phase 5 — Wryx Spaces.**
Space creation and discovery (Atlas), Collections, Pinboard posts and replies, roles and
per-room permission overrides, invitations, moderation, activity. *Verify:* role matrix
enforced server-side (403s, not hidden buttons only).

**Phase 6 — Wryx Live.**
Native WebRTC mesh rooms, Take the floor from a room, floor stage in the Wing, device
selection, screen share, raise hand, reactions, live captions, side floors.
*Verify:* 3-participant call with real tracks, rejoin after network drop, and a
consent-gated local recording saved to storage.

**Phase 7 — Unified continuity (the defining feature).**
Session as a timeline event, post-session card, transcript attachment, summary/decisions/
actions, "Ask Hal about this session". *Verify:* a session started from a room produces one
timeline card whose links resolve to the transcript and recording, and the room history
still reads in order.

**Phase 8 — Wryx Intelligence.**
Hal in the Wing and inline in the timeline, transcript pipeline, summaries, action-item
extraction, translation of messages and captions, Q&A over meeting history.
*Verify:* every generated artifact cites its source segments; disabled consent blocks
processing.

**Phase 9 — Integrations, hardening, deployment docs.**
Calendar, bots, webhooks, developer API keys; test suites (API integration, permission,
realtime), performance budgets, security review, and written setup/deployment docs.

---

## 6. Rules carried into every phase

No cloned layouts or interaction patterns; no static mockups standing in for behaviour;
no fake data where the API exists; every control does something real; secrets stay on the
server; new dependencies justified; existing components and animations left alone unless a
phase explicitly requires a change; nothing committed or pushed without permission.

---

## 7. Open decisions

1. **Marketing copy** — rewrite the existing page's words for the communication platform
   while keeping its design (recommended), or leave the port story in place?
2. **Development database** — install MySQL locally, or point at a managed MySQL instance?
   (No Docker or MySQL client on this machine today.)
3. **TURN relay** — STUN covers most home networks; add a self-hosted TURN server with
   short-lived server-issued credentials only if real users fail to connect?
4. **Email delivery** — development will log verification/reset links to the console;
   production needs a provider (Resend / Postmark / SendGrid) and a verified domain.
5. **Repository** — `git init` with local commits per phase, or continue without version
   control?
