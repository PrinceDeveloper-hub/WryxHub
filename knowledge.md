# WryxHub — Project Knowledge

## What this is
WryxHub is a communication and collaboration platform: conversations, communities (workspaces), voice/video meetings, plus an admin console.

- **Frontend**: React 19 + Vite 7 + React Router 7 + Tailwind CSS 4 (SPA, no SSR).
- **Backend**: Convex (schema + functions). Production auth is Clerk; local dev uses a localStorage mock.
- **Package manager**: pnpm.

## Where code lives
```
src/
  main.tsx              # Entry. Applies saved theme, then mounts Clerk/Convex or LocalAuthProvider
  App.tsx               # All routes + ProtectedRoute guard
  index.css             # Tailwind 4 theme + global CSS
  pages/                # Public marketing pages, Login, Join, Create
  pages/app/            # Signed-in app (DashboardHome, Workspaces, Meetings, Calendar, Settings...)
  pages/admin/          # Admin console (protected)
  components/ui/        # shadcn-style primitives
  components/app/       # Dashboard shell layout
  lib/
    session.ts          # Local demo session (useSession, signIn, signOut)
    localAuth.ts        # Local auth user records (verifyCredentials)
    theme.ts            # Theme init + persistence (light/dark)
    convex.ts           # ConvexReactClient from VITE_CONVEX_URL
    auth.ts             # Clerk-based useAuth
    chatStore.ts        # Seeded mock chat data
    adminData.ts        # Seeded mock admin data
    emails.ts, filebase.ts, utils.ts, scroll.ts
convex/
  schema.ts             # All tables. Extend here first when adding data.
  workspaces.ts, workspace.ts, messages.ts, admin.ts   # Queries/mutations
  livekit.ts            # Meeting token generation
  filebase.ts, filebaseMutations.ts                    # S3/Filebase upload flow
  emails.ts, resend/    # Resend email actions
  auth.config.ts, convex.config.ts
```

## Commands
```bash
pnpm install          # Install dependencies
pnpm dev              # Vite dev server
pnpm typecheck        # tsc -b
pnpm build            # typecheck + production build
pnpm preview          # Preview production build

npx convex dev        # Push schema/functions to dev deployment
npx convex push       # Push to configured deployment
```

No test or linter scripts. `pnpm typecheck` (or `pnpm build`) is the check to run after a change.

## Environment variables
- `VITE_CONVEX_URL`, `VITE_CLERK_PUBLISHABLE_KEY` — when both are set, app uses Clerk + Convex; set neither for local mock mode.
- Clerk: `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SECRET`, `CLERK_FRONTEND_API_URL`.
- Filebase: `FILEBASE_ACCESS_KEY`, `FILEBASE_SECRET_KEY`, `FILEBASE_BUCKET`.
- Email: `RESEND_API_KEY`.
- Meetings: `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `LIVEKIT_URL` (consumed by `convex/livekit.ts`).
- `.env.example` lists the template; `.env.local` exists locally for dev and is not committed.

## Local dev sign-in (no backend needed)
- `admin@admin.com` / `password` — admin role (can open `/admin`).
- `user@user.com` / `User@123` — user role.
- Session lives in `localStorage` under `wryxhub.session`; `src/lib/session.ts` owns it.
- Change credentials in the `DEMO_CREDENTIALS` map in `src/lib/session.ts`.

## How auth mode is chosen
`src/main.tsx` reads `VITE_CONVEX_URL` and `VITE_CLERK_PUBLISHABLE_KEY`:
- both missing → `LocalAuthProvider` + localStorage session
- both present → `ClerkProvider` + `ConvexProviderWithClerk`

Any new code must keep working in local mock mode.

## Conventions
- Import with `@/` alias (`@/components/...`, `@/lib/...`), never long `../../` chains.
- TypeScript strict: `verbatimModuleSyntax`, `noUnusedLocals`, `noUnusedParameters`, `erasableSyntaxOnly`. Use `import type { X }` for type-only imports and avoid TS-only runtime constructs (enums, parameter properties).
- Style with Tailwind utilities plus CSS design tokens in `src/index.css` (`--ink`, `--surface`, `--panel`, `--gut`, `--ease`, ...). Add new tokens in `@theme` / `:root`. Dark mode swaps `:root` variable values.
- Reuse `src/components/ui/*` primitives and `cn()` from `src/lib/utils.ts`.
- Icons: `lucide-react`. Animation: `framer-motion` (already installed — do not add another).
- Route guards: wrap in `ProtectedRoute` in `src/App.tsx`; use `requireAdmin` for `/admin/*`. Guards read `useSession()` from `src/lib/session.ts`.
- Convex: read `node_modules/convex/docs/what-to-use-when.md` before writing code.

## Gotchas
- Auth has two layers: `src/lib/localAuth.ts` stores user under `wryxhub_auth`, while `src/lib/session.ts` stores session under `wryxhub.session`. Guards trust `session.ts` — never branch on `localAuth` state.
- `src/main.tsx` decides auth mode from env vars. If adding Clerk-only or Convex-only code, confirm it degrades in local mode.
- `convex/auth.config.ts` has a placeholder domain. Convex auth rejects real tokens until replaced.
- Much UI reads seeded mock data (`src/lib/chatStore.ts`, `src/lib/adminData.ts`). Do not present mock data as real backend functionality.
- `README.md` is UTF-16 encoded; `cat` shows stray characters. Do not rewrite unless that is the task.
- `convex/emails.ts` and `convex/resend/send.ts` instantiate Resend lazily; `resend/send.ts` falls back to a dummy key so typecheck passes without `RESEND_API_KEY`.
- Windows dev shell is Git Bash. Use POSIX commands and forward-slash paths.
- No test runner installed. To verify a change, run `pnpm typecheck` and check the page in the browser at `pnpm dev`.