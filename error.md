# error.md

Troubleshooting for errors and warnings that occur while working in this repo.
There are **no errors currently** — `pnpm typecheck`, `pnpm test` (202 passing),
and `pnpm build` all complete clean. This file covers what can go wrong and how
to solve each scenario.

## Gates

```bash
pnpm typecheck   # tsc -b (project-wide, incremental via node_modules/.tmp)
pnpm test        # tsx --test src/utils/*.test.ts (28 files, 202 tests)
pnpm build       # tsc -b && vite build
```

No lint script exists — do not invent `pnpm lint`. Verify with typecheck +
test. Only `VITE_*` variables reach the browser; copy `.env.example` to
`.env.local` and never commit `.env.local` or secrets.

## Typecheck errors

`tsconfig.app.json` sets `strict`, `noUnusedLocals`, `noUnusedParameters`,
`noFallthroughCasesInSwitch`, `noUncheckedSideEffectImports`. An unused import
or parameter fails the build; there is no single-file TypeScript check.

**`noUnusedLocals` / `noUnusedParameters`**
- Remove unused imports/variables, or prefix an intentionally unused parameter
  with `_`. Do not `// @ts-ignore` around it.

**Build hangs / no output**
- `tsc -b` is project-wide; it can take a while on first run while writing
  `node_modules/.tmp` tsbuildinfo. Wait for it; do not interrupt.

## Test errors

`pnpm test` runs only `src/utils/*.test.ts` (node:test, no DOM/Vitest). Put
pure-logic tests there.

**`[Lifecycle] boot hook failed`**
- This is **expected**, not an error. `wryxosSystem.test.ts` intentionally
  exercises a failing hook so `LifecycleManager` isolates it and exposes
  recovery state. 202 passing + this log line = green.

**Test count drift**
- If a test count other than 202 appears, run `pnpm test` and read the full
  output — do not assume the failing test is new without verifying it against
  `main`.

## Build warnings (non-fatal)

Vite reports chunks over 500 kB (`index-BZuMCUdl.js`, `DevZoneView-DLACxChq.js`).
These are warnings, not errors — `dist/` still builds. To reduce, code-split
with dynamic `import()` or add `build.rollupOptions.output.manualChunks`.
Do not treat them as errors to fix unless asked.

## Env / runtime errors

**`.env.development.local` overrides `.env.local` in dev**
- An empty `VITE_CLERK_PUBLISHABLE_KEY=` in `.env.development.local` silently
  disables Clerk, which also disables the Supabase live backend. Result: app
  runs in local-only mode with no clear error. Fix: remove the empty key from
  `.env.development.local` or fill in real values, then restart dev.

**Clerk `401 dev_browser_unauthenticated` (`__clerk_db_jwt` cookie)**
- `main.tsx` has a dev-only fetch guard that clears stale Clerk dev-browser
  cookies and reloads once. If a browser is stuck, manually clear cookies and
  `localStorage` for the dev origin.

**Supabase Edge Function calls hang**
- `invokeApi` races every call with an 8s timeout (`BackendApiError`);
  `src/pages/Login.tsx` races `checkUsername`/`registerUser` with 5s timeouts.
- If adding a new Supabase caller, wrap it in the same timeout guard. An
  unreachable Supabase deployment makes queries hang — verify
  `VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` are set.

**Missing `public/WryxOS_Signature_Professional_Boot_BGM.wav`**
- That `.wav` is currently deleted in the working tree. Dev Zone boot handles
  the failed load gracefully; boot audio retries once on first gesture then
  stops. Do not treat boot audio load failure as an app error.

## Supabase errors

**Edge Function auth**
- The `api` Edge Function verifies the Clerk JWT itself with `jose` against the
  Clerk JWKS (`AUTH_THIRD_PARTY_CLERK_DOMAIN`). Clients never hold service
  keys and never choose their own user id.
- Secrets set via `supabase secrets set ...`, never as `VITE_*`:
  `AUTH_THIRD_PARTY_CLERK_DOMAIN`, `CLERK_SECRET_KEY`, `RESEND_API_KEY`,
  `JAMENDO_CLIENT_ID`, optional `TURN_*`, `APP_SITE_URL`.
- RLS policies expect Clerk session tokens with `role: "authenticated"` and
  `sub` = Clerk user id. Never trust a client-supplied role.

**Migration filenames**
- Current: `supabase/migrations/20261221160906_wryxhub_schema.sql`,
  `20261221161106_rls_storage_realtime.sql`,
  `20261222000001_fix_realtime_messages_parties.sql`. Docs (`docs/SUPABASE_MIGRATION.md`)
  still quote the old `2026122100000*` names — trust `ls supabase/migrations/`.

**73 normalized tables, no FK constraints**
- Cross-record references stay text natural keys resolved through
  `entity_registry`. Columns are snake_case in SQL, camelCase in app via
  `supabase/functions/_shared/schemaMap.ts`.

**Deploy split**
- Frontend: `pnpm build` → copy `dist/` to `/var/www/wryxhub` (root
  `nginx.conf`, SPA fallback, `/healthz`). Vercel: `vercel.json` runs
  `pnpm build` and rewrites all paths to `/index.html`.
- Backend: `supabase db push` and `supabase functions deploy api jamendo
  study-files` — separate from the Vercel build.

## Stale references to ignore

- `README.md`, `docs/ROADMAP.md`, `knowledge.md`,
  `.github/copilot-instructions.md`, and the vendored Convex skills under
  `.agents/skills/` + `.claude/skills/` are Convex-era/stale — do not follow
  them for backend commands. `docs/SUPABASE_MIGRATION.md` is migration context
  but quotes outdated migration filenames.
- There is no `convex/` directory in the app. `npx convex dev`,
  `convex/schema.ts`, and Convex object-form functions are not part of this
  repo anymore.
- The Dev Zone's `src/devzone/wryxos/data/initialFs.ts` contains a simulated
  filesystem that mentions `convex/` paths — browser-only mock data, not a real
  backend reference.

## The "live deployment verification is pending" note

`docs/SUPABASE_MIGRATION.md` states the Supabase migration is code-complete but
live deployment verification is pending (no Supabase project credentials were
available). Errors against a live Supabase project have not been verified —
treat Supabase integration as unconfirmed until credentials exist.
