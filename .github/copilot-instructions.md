# WryxHub repository instructions

## Project shape

- Single-package Vite + React 19 + TypeScript app. The workspace switcher is owned by `activeScreen: WorkspaceScreen` in `src/App.tsx`; React Router is for public/guest, auth, and admin routes only.
- The implementation is local-first: bundled demo data and `localStorage` keep the UI usable without a backend. `src/types.ts` defines the shared UI shapes and `src/data/mockData.ts` provides seed data.
- Optional Convex integration is selected by `VITE_CONVEX_URL`. `src/lib/backend.ts` defines the UI-neutral bridge, and `src/lib/backendConvex.tsx` maps Convex queries/mutations into that bridge. Treat `src/App.tsx` as the consumer and keep the bridge behavior local-demo-safe.
- Optional Clerk authentication is selected by `VITE_CLERK_PUBLISHABLE_KEY`; otherwise authentication uses the local demo session in `src/lib/auth.ts` and `src/components/LocalAuthProvider.tsx`.
- Convex owns persisted communication data in `convex/schema.ts`: zones, chat messages, crews, inbox threads/messages, call rooms/participants/messages, notifications, settings, reports, and files. `convex/chat.ts`, `convex/inbox.ts`, and `convex/calls.ts` are the main communication function modules.

## Commands

```powershell
pnpm install
pnpm dev
pnpm typecheck
pnpm build
pnpm preview
```

- `pnpm dev` starts Vite on the default local port.
- `pnpm typecheck` runs `tsc -b` and is the repository's automated validation gate. It also checks the whole project incrementally; there is no supported single-file TypeScript command or test-script alternative.
- `pnpm build` runs TypeScript build checking and the Vite production build.
- There is no lint script. Do not invent `pnpm lint`. `pnpm test` runs the `node:test` unit tests in `src/utils/*.test.ts` (no DOM/Vitest).
- Run `npx convex dev` in a separate terminal when changing or exercising `convex/` functions. It pushes local deployment changes.
- Copy `.env.example` to `.env.local` for local configuration. Never commit `.env.local` or secrets.

## High-level architecture

- `src/main.tsx` composes the provider stack and routes. It has a public guest site (`/`, `/manifesto`, `/arsenal`, `/signal`), guarded `/app`, login/signup routes, and guarded `/admin/*` routes.
- `src/App.tsx` is the state and callback root: persisted workspace state, navigation, modals, toasts, image overrides, inbox/chat/crew hydration, call state, and music transport all converge here. Views receive props and callbacks rather than managing the shared workspace state themselves.
- `src/views/` contains screen-level UI. `src/components/` contains the app shell and reusable primitives; `src/pages/` contains React Router entry pages.
- Shared screen types and demo-domain models live in `src/types.ts`; initial data is in `src/data/mockData.ts`. Pure workspace, music, and image logic belongs in `src/utils/` so `App.tsx` stays focused on wiring and state.
- State persistence is per account: `wryxhub_workspace_v6:<accountId>` in `localStorage` (buckets from older builds — `wryxhub_workspace_v4` and every `wryxhub_workspace_v5:*` — are deleted on load). Blob URLs are stripped when serializing because they do not survive reloads.
- Convex is a degrading enhancement: `BackendErrorBoundary` disables the live bridge on deployment/schema failures, while local demo data continues to render.
- Auth has deliberately stable hook shapes through `src/lib/auth.ts`: Clerk mode derives admin role from `publicMetadata.role === "admin"` or `VITE_ADMIN_EMAILS`; local mode uses on-device accounts (`wryx-session` / `wryx-accounts`) and ships no demo credentials.

## Adding or changing a workspace screen

When a workspace screen is added or renamed:

1. Add the screen literal to `WorkspaceScreen` in `src/types.ts`.
2. Add or update the screen view under `src/views/`.
3. Add its demo state/props as needed in `src/data/mockData.ts`, then wire state and callbacks in `src/App.tsx`.
4. Add the navigation entry in `src/components/LeftSidebar.tsx` and handle deep-link/admin routing in `src/main.tsx` if it is routable.
5. Preserve the existing screen branch in `App.tsx`; screen changes update `activeScreen`, not React Router paths.

The Dev zone is a routing exception: selecting it changes `activeScreen` to `dev-zone` and renders `DevZoneView`.

## Convex changes

- This repository uses the installed Convex API, which may differ from older examples. Before editing `convex/`, read `node_modules/convex/docs/what-to-use-when.md` and the relevant page under `node_modules/convex/docs/`; `node_modules/convex/docs/index.md` lists the local documentation.
- Follow the repository's object-form Convex function syntax (`query({ args, handler })`, `mutation({ args, handler })`) and existing validator/index patterns.
- Keep `convex/schema.ts` and the UI bridge's TypeScript shapes synchronized. Seeded/demo shapes mirror `src/types.ts`; generated `_generated/` files are outputs and should not be hand-edited.
- Convex calls should degrade safely. Add mutations/queries through `BackendActions` in `src/lib/backend.ts`, implement them in `src/lib/backendConvex.tsx`, and use `fire()`-style promise handling so network failures warn without breaking the demo.
- Mutation input is validated by `v.*` validators and user-facing text limits are enforced in Convex functions where existing (for example, chat/inbox message length).

## UI and conventions

- Use Tailwind 4 utilities plus the repository-specific tokens such as `bg-dark-surface-container*`, `text-dark-on-*`, `font-headline|title|body|label`, `gutter-*`, `clay-panel|clay-card|clay-pill|clay-inset|clay-btn-primary`. Reuse existing visual patterns instead of introducing raw hex colors or arbitrary spacing.
- Reuse `SafeImage`, `ChangeableImage`, `Icon`, the shell components, and existing Radix primitives before creating parallel UI primitives.
- Framer Motion reduced-motion behavior is configured through `MotionConfig reducedMotion="user"` in workspace/auth shells.
- `@/*` resolves to `src/*`; imports inside the app should use that alias for cross-directory references.
- Strict TypeScript is enabled with `noUnusedLocals` and `noUnusedParameters`. Remove unused imports/parameters rather than suppressing them.
- Vite's production build copies `src/assets` separately because several UI paths reference root-relative `/src/assets/images/...` URLs. Preserve or update that asset behavior when changing image paths.
