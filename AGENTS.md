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

## What this repo is

Single-package Vite app (no workspace packages). A Discord-style community/creator
demo: screens are switched by `activeScreen: WorkspaceScreen` state in `src/App.tsx`
with data from `src/data/mockData.ts`. React Router is only used for auth/404 pages.

## Commands

```bash
pnpm dev          # Vite dev server
pnpm typecheck    # tsc -b — the main automated gate
pnpm test         # tsx --test src/utils/*.test.ts (node:test)
pnpm build        # tsc -b && vite build
pnpm build:wasm   # Rust + wasm-pack -> public/wryxos_web.wasm (Dev Zone)
npx convex dev    # separate terminal; pushes schema/functions
```

There is no lint script. Don't invent `pnpm lint`; use `pnpm typecheck` and
`pnpm test` (unit tests for `src/utils` logic only, no DOM). A single-file check is
`npx tsc -b` (project-wide; incremental).

`tsconfig.app.json` enables `strict`, `noUnusedLocals`, `noUnusedParameters`:
an unused import, variable, or destructured prop fails the build. When a prop
must stay in an interface (e.g. pass-through APIs), keep using it.

## Where changes belong

- `src/App.tsx` — root state: navigation, toasts, modals, and every screen's
  callbacks are wired here. Adding a screen means touching: `src/types.ts`
  (`WorkspaceScreen`), `src/routes/paths.ts` (its URL), `src/views/<Screen>View.tsx`,
  a lazy import + render branch in `App.tsx`, and `src/components/LeftSidebar.tsx` nav.
  URLs are the source of truth: `App.tsx` reads the path and sets the screen.
- `src/views/*.tsx` — screen components. `src/components/` — shell
  (`TopHeader`, `LeftSidebar`, `MotionShell`) and UI primitives.
- `src/data/mockData.ts` — all demo content/seed state. Mutations go through
  `setState` in `App.tsx`; there is no store, query layer, or API client.
- `src/types.ts` — shared interfaces, source of truth for shapes.
- `convex/` — schema, `auth.config.ts` (Clerk JWT), `convex.config.ts`, functions.

## Styling

Tailwind 4 with repo-specific tokens/utility classes, e.g. `bg-dark-surface-container*`,
`text-dark-on-*`, `font-headline|title|body|label`, `gutter-*` spacing scale,
`clay-panel|clay-card|clay-pill|clay-inset|clay-btn-primary`. Reuse these classes;
avoid raw hex colors, arbitrary spacing, or new visual patterns.

## Auth (Clerk in `.env.local`, localStorage fallback)

`VITE_CLERK_PUBLISHABLE_KEY` selects the auth implementation at build time
(`src/lib/auth.ts` exports one `useAuth` either way, so hook order is stable):

- **Clerk mode** (key set): `src/main.tsx` mounts `ClerkProvider` +
  `ConvexProviderWithClerk`. The login pages are **our own forms**, not Clerk's
  prebuilt `<SignIn>`/`<SignUp>` cards: `src/pages/Login.tsx` renders
  `src/components/auth/ClerkSignInForm.tsx` / `ClerkSignUpForm.tsx`, which drive
  `useSignIn()` / `useSignUp()` from `@clerk/react` v6 headlessly. That includes
  password sign-in, Device Trust (`needs_client_trust`) and MFA second factors
  (email/SMS code, authenticator, backup code) rendered in the project's own
  fields. `/admin/login` reuses the same sign-in form and then checks the role.
  Routes are guarded by `RequireAuth` (`/`, `/app` need a session; `/admin/*`
  needs `role === "admin"`).
  Demo accounts in the Clerk dev instance (password `WryxHubDemo2026!`):
  `trishit@wryxhub.dev` (admin) and `member@wryxhub.dev` (member).
  Admin = `publicMetadata.role === "admin"` or an email in
  `VITE_CLERK_ADMIN_EMAILS`. Convex trusts Clerk via `convex/auth.config.ts`
  (`CLERK_JWT_ISSUER_DOMAIN` on the deployment + a "convex" JWT template).
- **Local mode** (no Clerk key): `LocalAuthProvider` (localStorage); sign in with
  `admin@admin.com` / `password`. Files: `src/lib/localAuth.ts`,
  `src/components/LocalAuthProvider.tsx`.

Notes: this Clerk instance marks **username** and **phone number** as required
attributes and enforces a 15 character password, so the sign-up form asks for
all of them. Sign-up then verifies the email address (email code) and phone
number (SMS code) before finalizing; SMS needs a provider on the instance. The
seeded demo accounts skip both because their email/phone are created as
*reserved* via the Backend API, which also bypasses Device Trust (new-device
email code).
