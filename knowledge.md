# WryxHub — Project Knowledge

## What this is
WryxHub is a community and communication workspace UI (zones, chat, voice/video rooms, stream replays, music lounge, admin console). The app is a single-page React client. It keeps all data in the browser (`localStorage`, key `wryxhub_workspace_v3`) using seeded mock data, so it runs with no backend keys.

- **Frontend**: React 19 + Vite 7 + Tailwind CSS 4 + framer-motion.
- **Backend**: none wired to the UI. A Convex schema/functions set still lives in `convex/` for later use, but no `src/` file imports it.
- **Package manager**: pnpm (`pnpm-lock.yaml` is the lockfile; ignore `package-lock.json`).
- There is no router. `activeScreen` in the app state picks the screen.

## Where code lives
```
src/
  main.tsx                  # Mounts <App /> and imports index.css
  App.tsx                   # Whole app: persisted state, music transport, screens, modals, toast
  types.ts                  # All shared types (WorkspaceScreen, ChatMessage, MusicTrack, ...)
  index.css                 # Tailwind 4 theme tokens, clay styling, fonts, scrollbar
  data/mockData.ts          # Seeded zones, messages, crews, replays, tracks, admin data, IMAGES paths
  views/                    # One file per screen
    DashboardView, OverviewView, InboxView, DiscoverView, CrewView, StreamsLibraryView,
    ReplayPlayerView, MusicView, VideoCallView, SettingsView, AuthView (sign in / sign up),
    AdminViews (admin overview, users, moderation, streams)
  components/
    LeftSidebar, AdminLeftSidebar    # Navigation
    TopHeader                        # Search bar, notifications, Start Meeting
    Modals, ImagePickerModal         # Dialogs
    ChangeableImage, SafeImage       # Images with edit affordance / fallback
    Icon, MotionShell
  utils/
    workspaceLogic.ts    # Zones, messages, reactions, unread count
    musicLogic.ts        # Queue, repeat, shuffle, next/previous track
    musicEngine.ts       # Web Audio synth + HTMLAudio playback, EQ presets
    imageLogic.ts        # Custom image resolution, presets
    *.test.ts            # node:test unit tests (not wired to a script)
  assets/images/*.jpg    # Avatars and banner art
design/                    # Static HTML design mockups of each screen (reference only)
convex/                    # Unused by the UI: schema, workspaces, messages, files, livekit, resend
```

Images are referenced with root-relative URLs like `/src/assets/images/...` (see `IMAGES` in `src/data/mockData.ts`). Vite serves them in dev; a small plugin in `vite.config.ts` copies them into `dist/src/assets` on build. Keep that plugin.

## Commands
```bash
pnpm install          # Install dependencies
pnpm dev              # Vite dev server (port 5173, or the next free port)
pnpm typecheck        # tsc -b  (the check to run after a change)
pnpm build            # tsc -b && vite build
pnpm preview          # Preview the production build
```
No lint script and no test runner is configured. Verify changes with `pnpm typecheck` and by opening the screen at `pnpm dev`.

## Local data and sign-in
- All state persists to `localStorage` under `wryxhub_workspace_v3`. Clear that key to reset the demo.
- Sign-in and sign-up screens (`sign-in`, `sign-up` in `WorkspaceScreen`) are mock forms. Any name/handle is accepted; no real auth exists.
- Demo sign-in form is prefilled with `trishit@wryxhub.gg`.
- The UI is dark-only. `index.html` sets `class="dark"` on `<html>`, and the theme tokens live in `src/index.css` under `@theme`.

## Conventions
- Import relatively inside `src/` (`../types`, `./components/Icon`). The `@/` alias still points at `src/` if you prefer it.
- TypeScript strict (`strict`, `noUnusedLocals`, `noUnusedParameters`). `verbatimModuleSyntax` is off because the ported code imports types in one statement; keep type imports valid either way.
- Style with the Tailwind tokens defined in `src/index.css` (`--color-dark-*`, `--font-*`, `--text-*`, `--spacing-gutter-*`, `--radius-*`) plus the `.clay-*` shadow classes. Do not hard-code new colors.
- Icons are Material Symbols names rendered by `src/components/Icon.tsx`, not an icon package.
- Add a new screen by: extending `WorkspaceScreen` in `src/types.ts`, adding a `views/*.tsx` file, and branching on `state.activeScreen` in `src/App.tsx`.
- Gate any new Convex work behind actual usage; do not add Convex calls to the UI without a running deployment.

## Gotchas
- `src/App.tsx` is large (~1500 lines) and owns nearly all state. Most screens receive props from it; handlers live there too.
- Persisted state is loaded once on start and saved on every change. A bad shape in `localStorage` can keep an old screen selected — reset the `wryxhub_workspace_v3` key when testing.
- Music never autoplays; it starts paused to respect browser rules. The synth engine uses the Web Audio API and falls back to HTMLAudio for uploaded tracks.
- Uploaded track audio uses `blob:` URLs, which break after reload; `sanitizePersistedTracks` strips them.
- `README.md` is UTF-16 and describes an old Node/Express/MySQL stack, and `IMPLEMENTATION_PLAN.md` is an old plan. Do not treat either as current.
- `convex/auth.config.ts` has a placeholder Clerk domain. Convex code is not used by the UI.
- Windows dev shell is Git Bash. Use POSIX commands and forward-slash paths.
