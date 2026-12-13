# WryxHub — Project Knowledge

## What this is
WryxHub is a communication and collaboration platform: conversations, communities (workspaces), voice/video meetings, plus an admin console.

- **Frontend**: React 19 + Vite 7 + React Router 7 + Tailwind CSS 4 (SPA, no SSR).
- **Backend**: Convex (schema + functions). Production auth is Clerk; local dev uses a localStorage mock.
- **Package manager**: pnpm.

## Where code lives
```
src/
  main.tsx              # Entry. Chooses Clerk/Convex providers or LocalAuthProvider
  App.tsx               # All routes + ProtectedRoute guard
  index.css             # Tailwind 4 theme + global CSS
  pages/                # Public + app pages
  pages/admin/          # Admin console (protected)
  components/ui/        # shadcn-style primitives
  components/app/       # Dashboard shell layout
  lib/
    session.ts          # Session state (useSession, signIn, signOut)
    localAuth.ts        # Local demo user records (verifyCredentials)
    convex.ts           # ConvexReactClient from VITE_CONVEX_URL
    auth.ts             # Clerk-based useAuth
convex/
  schema.ts             # All tables. Extend here first when adding data.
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
- `VITE_CONVEX_URL`, `VITE_CLERK_PUBLISHABLE_KEY` — when both are set, app uses Clerk + Convex; set neither for local mock.
- Convex: `CLERK_SECRET_KEY`, `FILEBASE_ACCESS_KEY`/`SECRET_KEY`/`BUCKET`, `RESEND_API_KEY`, `LIVEKIT_API_KEY`/`SECRET_KEY`/`URL`.
- No env file committed; variable names listed in `IMPLEMENTATION_PLAN.md`.

## Local dev sign-in (no backend needed)
- `admin@admin.com` / `password` — admin role (can open `/admin`).
- `user@user.com` / `User@123` — user role.
- Session lives in `localStorage` under `wryxhub.session`; `src/lib/session.ts` owns it.
- Change credentials in the `DEMO_CREDENTIALS` map in `src/lib/session.ts`.

## Conventions
- Import with `@/` alias (`@/components/...`, `@/lib/...`), never long `../../` chains.
- TypeScript strict: `verbatimModuleSyntax`, `noUnusedLocals`, `noUnusedParameters`. Use `import type { X }` for type-only imports.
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
- Windows dev shell is Git Bash. Use POSIX commands.
- No test runner installed. To verify a change, run `pnpm typecheck` and check the page in the browser at `pnpm dev`.