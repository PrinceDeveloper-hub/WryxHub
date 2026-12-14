# WryxHub Project Knowledge

## What This Project Is
- Single-package Vite + React app (no workspace packages)
- Discord-style community/creator demo
- Screens switched by `activeScreen: WorkspaceScreen` state in `src/App.tsx`
- Data from `src/data/mockData.ts`
- React Router only used for auth/404 pages

## Key Code Locations
- `src/App.tsx` — root state: navigation, toasts, modals, every screen's callbacks
- `src/views/*.tsx` — screen components
- `src/components/` — shell (`TopHeader`, `LeftSidebar`, `MotionShell`) and UI primitives
- `src/data/mockData.ts` — all demo content/seed state. Mutations go through `setState` in `App.tsx`; no store/query layer/API client
- `src/types.ts` — shared interfaces, source of truth for shapes
- `convex/` — schema, `auth.config.ts` (Clerk JWT), `convex.config.ts`, functions

## Commands
| Command | Description |
|---|---|
| `pnpm dev` | Vite dev server |
| `pnpm build` | `tsc -b && vite build` |
| `pnpm typecheck` | `tsc -b` — the only automated gate |
| `npx convex dev` | Separate terminal; pushes schema/functions |

**Note:** No lint or test script. Do not invent `pnpm test`/`pnpm lint`; use `pnpm typecheck` instead.

## Conventions & "Gotchas"
- `tsconfig.app.json` enables `strict`, `noUnusedLocals`, `noUnusedParameters`: unused import/variable/destructured prop fails the build
- When a prop must stay in an interface (pass-through APIs), keep using it
- Styling: Tailwind 4 with repo-specific tokens: `bg-dark-surface-container*`, `text-dark-on*`, `font-headline|title|body|label`, `gutter-*` spacing scale, `clay-panel|clay-card|clay-pill|clay-inset|clay-btn-primary`. Avoid raw hex colors, arbitrary spacing, or new visual patterns
- Auth: Clerk in `.env.local`, localStorage fallback
  - Clerk mode (key set): `ClerkProvider` + `ConvexProviderWithClerk`. Custom login forms, not Clerk's prebuilt cards
  - Local mode (no Clerk key): `LocalAuthProvider` (localStorage); sign in with `admin@admin.com` / `password`
- Demo accounts: `trishit@wryxhub.dev` (admin) and `member@wryxhub.dev` (member). Password: `WryxHubDemo2026!`
- Admin = `publicMetadata.role === "admin"` or email in `VITE_CLERK_ADMIN_EMAILS`
- Convex trusts Clerk via `convex/auth.config.ts` (`CLERK_JWT_ISSUER_DOMAIN` on deployment + "convex" JWT template)