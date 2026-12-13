<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

`node_modules/convex/docs/index.md` lists every page.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->

---

## Local Development Auth

For local development without Convex/Clerk credentials, a localStorage-based mock auth is configured.

**Demo credentials:**
- Email: `admin@admin.com`
- Password: `password`

**How it works:**
- When `VITE_CONVEX_URL` and `VITE_CLERK_PUBLISHABLE_KEY` are not set, `main.tsx` wraps the app with `LocalAuthProvider` instead of Clerk/Convex providers
- `LocalAuthProvider` (`src/components/LocalAuthProvider.tsx`) manages auth state in localStorage
- Login page at `/login` uses these credentials
- Protected routes (`/admin/*`) redirect to `/login` if not authenticated

**Files:**
- `src/lib/localAuth.ts` - Core auth utilities (verifyCredentials, token management)
- `src/components/LocalAuthProvider.tsx` - React context provider
- `src/pages/Login.tsx` - Login page UI

---

## Commands

```bash
# Development
pnpm dev          # Start Vite dev server
pnpm build        # Typecheck + production build
pnpm preview      # Preview production build
pnpm typecheck    # TypeScript check only (tsc -b)

# Convex (requires npx convex dev running separately)
npx convex dev    # Start Convex dev server & push schema
npx convex push   # Push schema to deployment
```

---

## Project Structure

```
src/
  components/       # React components
    ui/             # shadcn-style UI primitives (Button, Input, Label, Card)
    LocalAuthProvider.tsx  # Local dev auth context
  pages/            # Route pages
    admin/          # Admin panel pages (protected)
  lib/              # Utilities
    localAuth.ts    # LocalStorage auth helpers
    convex.ts       # Convex client helpers
    auth.ts         # Clerk/Convex auth hook
convex/
  schema.ts         # Convex database schema
  auth.config.ts    # Clerk auth config for Convex
  convex.config.ts  # Convex app config (uses @convex-dev/resend)
  *.ts              # Convex functions (queries, mutations, actions)
```

---

## Convex Schema Overview

Key tables:
- `users` - Clerk-synced users (email, name, image)
- `members` - Workspace members with roles (Owner/Admin/Member/Guest) and status
- `rooms` - Rooms/Parties/Forums with state (Live/Scheduled/Ended)
- `reports` - Moderation reports with severity & state
- `settings` - Workspace settings (singleton)
- `activities` - Audit log
- `filebaseFiles` - File uploads (S3/Filebase via @aws-sdk)

Auth: Clerk JWTs validated by Convex via `auth.config.ts`

---

## Tech Stack

- **React 19** + **React Router 7** + **Vite 7**
- **Convex** backend (real-time DB, functions, auth)
- **Clerk** authentication (production)
- **Tailwind CSS 4** + **shadcn/ui** patterns
- **@aws-sdk/client-s3** for Filebase/S3 uploads
- **Resend** for email (via @convex-dev/resend)
- **TypeScript** strict mode (`verbatimModuleSyntax`)