# WryxHub — Project Knowledge

## What this is
WryxHub is a communication and collaboration platform: conversations, communities (workspaces), voice/video meetings, and an admin console. It is in development; much of the signed-in UI still reads seeded mock data.

- **Frontend**: React 19 + Vite 7 + React Router 7 + Tailwind CSS 4 (SPA, no SSR).
- **Backend**: Convex (schema + queries/mutations/actions). Production auth is Clerk; local dev uses a localStorage mock.
- **Package manager**: pnpm (`pnpm-lock.yaml` is the lockfile; ignore `package-lock.json`).

## Where code lives
```
src/
  main.tsx              # Entry. initTheme(), then picks a provider mode from env vars
  App.tsx               # All routes + ProtectedRoute guard
  index.css             # Tailwind 4 theme + design tokens + global CSS
  pages/                # Public pages: Home, Product, Pricing, About, Contact, Login, Join, Create, StorageDemo
  pages/app/            # Signed-in app: DashboardHome, Messages, Workspaces, CreateWorkspace, WorkspaceView,
                        # Discover, Meetings, MeetingPlaceholder, Calendar, Settings, Profile
  pages/admin/          # Admin: AdminLogin, AdminLayout, AdminOverview, AdminMembers, AdminRooms,
                        # AdminModeration, AdminSettings
  components/
    ui/                 # shadcn-style primitives (Button, Input, Card, ...)
    app/                # Dashboard shell: DashboardLayout, Sidebar, ChannelSidebar, RightPanel, MobileNav, BottomBar
    chat/               # ChatInbox, ChatView (local mock-backed)
    LocalAuthProvider.tsx
    AuthShell.tsx, Hero.tsx, Navbar.tsx, ThemeToggle.tsx, StorageUpload.tsx, ...
  lib/
    auth.ts             # Unified useAuth() — Clerk/Convex OR localStorage session
    session.ts          # Local demo session store (source of truth for guards and roles)
    localAuth.ts        # Older localStorage user store used by LocalAuthProvider
    convex.ts           # ConvexReactClient from VITE_CONVEX_URL
    storage.ts          # Convex storage upload helper
    theme.ts            # Theme init + persistence (light/dark)
    chatStore.ts        # Seeded mock chat data
    adminData.ts        # Seeded mock admin data
    emails.ts, scroll.ts, utils.ts (cn)
convex/
  schema.ts             # All tables + indexes. Extend here first when adding data.
  users/members/rooms/reports/settings/activities/files   # Admin + base tables
  workspaces.ts, workspace.ts   # Workspace/community functions
  messages.ts, admin.ts         # Messaging + admin functions
  files.ts                      # Convex storage / file records
  livekit.ts                    # LiveKit meeting token action
  emails.ts, resend/send.ts     # Resend email (lazy init; dummy key fallback)
  auth.config.ts, convex.config.ts
```

Schema tables: `users`, `members`, `rooms`, `reports`, `settings`, `activities`, `files`, `workspaces`, `workspaceMembers`, `channelCategories`, `channels`, `messages`, `messageReactions`, `conversations`, `conversationParticipants`, `dmMessages`, `voiceRooms`, `voiceRoomParticipants`, `meetings`, `meetingParticipants`, `meetingMessages`, `userPresence`, `notifications`, `pushSubscriptions`, `userSettings`, `blockedUsers`, `userReports`, `workspaceInvitations`.

## Commands
```bash
pnpm install          # Install dependencies
pnpm dev              # Vite dev server
pnpm typecheck        # tsc -b  (the check to run after a change)
pnpm build            # tsc -b && vite build
pnpm preview          # Preview the production build

npx convex dev        # Push schema/functions to the dev deployment
npx convex push       # Push to the configured deployment
```
No test runner or linter is installed. Verify changes with `pnpm typecheck` and by loading the page at `pnpm dev`.

## Environment variables
- `VITE_CONVEX_URL`, `VITE_CLERK_PUBLISHABLE_KEY` — client mode switch (see below).
- Clerk: `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SECRET`, `CLERK_FRONTEND_API_URL`.
- Filebase/S3: `FILEBASE_ACCESS_KEY`, `FILEBASE_SECRET_KEY`, `FILEBASE_BUCKET`.
- Email: `RESEND_API_KEY`.
- Meetings: `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_URL`.
- `.env.example` is the template; `.env.local` holds local dev values and is not committed.

## Auth modes (set by `src/main.tsx`)
Reads `VITE_CONVEX_URL` and `VITE_CLERK_PUBLISHABLE_KEY`:
1. neither set → `LocalAuthProvider` only (pure localStorage; no Convex queries).
2. Convex only → `ConvexProviderWithClerk` with a local-auth adapter, plus `LocalAuthProvider`.
3. both set → `ClerkProvider` + `ConvexProviderWithClerk`.

`useAuth()` in `src/lib/auth.ts` gives components one shape for all modes. `ProtectedRoute` in `src/App.tsx` uses it; admin routes also require `user.role === "admin"`.

## Local dev sign-in
- `admin@admin.com` / `password` — admin role (can open `/admin`).
- `user@user.com` / `User@123` — user role.
- Session key: `wryxhub.session` in localStorage, owned by `src/lib/session.ts` (`useSession`, `signIn`, `signUp`, `signOut`).
- Change credentials in `DEMO_CREDENTIALS` in `src/lib/session.ts` (and keep `localAuth.ts` and `Login.tsx` hints in sync).

## Conventions
- Import with the `@/` alias, never long `../..` chains.
- TypeScript strict, `verbatimModuleSyntax`, `noUnusedLocals`, `noUnusedParameters`. Use `import type { X }`; avoid enums and parameter properties.
- Style with Tailwind utilities plus CSS tokens in `src/index.css` (`--ink`, `--surface`, `--panel`, `--gut`, `--ease`, ...). Dark mode swaps token values on `:root`.
- Reuse `src/components/ui/*` and `cn()` from `src/lib/utils.ts`.
- Icons: `lucide-react`. Animation: `framer-motion` (do not add another animation library).
- New routes go in `src/App.tsx`; signed-in pages nest under the `DashboardLayout` route.
- Extend `convex/schema.ts` before adding Convex functions. Read `node_modules/convex/docs/what-to-use-when.md` before writing Convex code — the installed version differs from older docs.
- Keep every screen working in local mock mode (no Convex, no Clerk).

## Gotchas
- Two localStorage user stores exist: `wryxhub_auth` (`localAuth.ts`, used by `LocalAuthProvider`) and `wryxhub.session` (`session.ts`). Route guards trust `session.ts`. Do not branch on `localAuth` state.
- `convex/auth.config.ts` has a placeholder domain; Convex rejects real Clerk tokens until it is replaced.
- Much of the signed-in and admin UI reads seeded data (`src/lib/chatStore.ts`, `src/lib/adminData.ts`, `src/components/app/memberData.ts`). Do not describe it as real backend behavior.
- `README.md` is UTF-16 encoded with icons that break `cat`; decode before editing. It also describes an outdated Node/Express/MySQL stack — the real stack is Convex. `IMPLEMENTATION_PLAN.md` is a plan, not a record of finished work.
- `convex/resend/send.ts` falls back to a dummy Resend key so `pnpm typecheck` passes without `RESEND_API_KEY`.
- Convex code must not import React or client-only modules; `src/` code must not import `convex/_generated/server`.
- Windows dev shell is Git Bash. Use POSIX commands and forward-slash paths.
