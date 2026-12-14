# AGENTS.md

WryxHub is a single Vite app (not a monorepo): React 19 + TypeScript + Tailwind v4, with a
public guest site and a signed-in workspace shell. The signed-in UI is local/mock state; the
`convex/` backend exists but is not wired to the frontend.

## Commands (PowerShell, repo root)

- `pnpm dev` — Vite at http://localhost:5173
- `pnpm build` — `tsc -b && vite build`; this is the real gate
- `pnpm typecheck` — `tsc -b`
- There is no test script. Do not run bare `node --test src/utils/*.test.ts`: those tests use
  extensionless imports and fail under Node 26 with `ERR_MODULE_NOT_FOUND`.
- `sed`/`head` are unavailable on this machine; use `node -e` or PowerShell for text edits.

## Auth is local-only

- No Clerk/OAuth in the app. `convex/auth.config.ts` was deleted; ignore `VITE_CLERK_*` docs.
- Session source: `src/components/LocalAuthProvider.tsx`, localStorage key `freebuff-session`.
- Screens use `useAuth()` from `src/lib/auth.ts` (thin adapter); never read the key directly.
- Demo accounts: `admin@admin.com` / `password` (admin), `user@user.com` / `User@123` (user).
- Redirects: admin → `/admin`, user → `/app`. `RequireAuth`/`RequireAdmin` are in
  `src/main.tsx`; `/admin/*` without an admin role goes to `/app`.
- Do not add a second auth context or storage key. An earlier split (`wryxhub.session` vs
  `freebuff-session`) made route guards disagree and blanked protected screens.
- `/login` and `/admin/login` both render `src/components/AuthShell.tsx`; keep that layout.

## Routing and workspace

- All routes live in `src/main.tsx`: guest `/`, `/manifesto`, `/arsenal`, `/signal`; then
  `/login`, `/admin/login`, `/app`, `/admin/*`.
- `src/App.tsx` is one large component rendering `src/views/*` from a `WorkspaceScreen`
  (`src/types.ts`). Adding a screen needs the union plus a branch in `App.tsx`, and optionally
  `ADMIN_SCREENS` in `main.tsx` for a deep link.
- In-app navigation sets `activeScreen` and calls `history.replaceState` to `/app` or `/admin`;
  subpaths such as `/admin/users` are only initial-load mappings, not live routes.
- Workspace state persists under localStorage `wryxhub_workspace_v3`; clearing it resets demo data.
- `.env.local` holds real keys (Convex, Filebase, Resend). Never commit it.

## Design system

- Tailwind v4 tokens are in `src/index.css` under `@theme` (`--color-dark-*`, `--font-display`,
  gutter/radius tokens). Reuse `clay-panel`, `text-dark-*`, `font-label`, and `src/lib/ui.ts`.
- `@/*` resolves to `src/*` (see `vite.config.ts`, tsconfig). Guest components are in
  `src/components/guest/`; there is no `src/components/ui/` despite `components.json`.
- Preserve the dark clay / pastel-gradient identity; do not substitute generic dashboard styling.

## Backend

- `convex/` has a full schema and functions, but no frontend module imports `convex/react` or
  `api`. Treat it as unconnected unless you explicitly wire it.
- `VITE_CONVEX_URL` only creates the client; local auth reports `isAuthenticated: false` and
  supplies no token.
- `vite.config.ts` copies `src/assets` into `dist/src/assets` because the UI uses root-relative
  `/src/assets/...` URLs in both dev and production.

## Build gotchas

- `tsconfig.app.json` enables `strict`, `noUnusedLocals`, `noUnusedParameters`, and
  `noFallthroughCasesInSwitch`. A single unused import/local fails `pnpm build`.
- Before writing any Convex code, read `node_modules/convex/docs/what-to-use-when.md` and the
  relevant guide in `node_modules/convex/docs/`; this Convex version may differ from training
  data. `npx convex dev` re-adds that warning to `CLAUDE.md`.
