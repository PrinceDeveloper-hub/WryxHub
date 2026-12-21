# Convex → Supabase Migration Report

Status: code migration complete. Live deployment verification is pending because
no Supabase project credentials were available in this workspace.

## Architecture

- **Frontend**: unchanged React 19 + Vite 7 + TypeScript + Tailwind UI.
- **Auth**: Clerk stays the only identity provider. `src/lib/auth.ts` is
  unchanged. The Clerk session JWT is passed to Supabase through the
  `accessToken` callback in `src/lib/supabase/client.ts` (Supabase third-party
  auth) and to Realtime through `supabase.realtime.setAuth(token)`.
- **Backend**: one Supabase Edge Function (`supabase/functions/api`) verifies
  the Clerk JWT against Clerk's JWKS, resolves the caller from verified claims
  (Clerk Backend API is used for name/email when `CLERK_SECRET_KEY` is set),
  and runs the domain rules with the service role key. Clients never choose
  their own user id and never see the service role key.
- **Database**: Supabase PostgreSQL. 73 normalized tables generated from the
  previous schema with UUID primary keys, indexes, uniqueness constraints and a
  `entity_registry` table used to resolve document ids.
- **Realtime**: Supabase Realtime Postgres Changes on the live tables. Each
  `useApiQuery` hook (and `watchPendingSignals`) removes its channel on unmount.
- **Storage**: Supabase Storage buckets `avatars`, `community-images`,
  `inbox-attachments`, `study-files` with RLS policies.
- **Email**: Resend stays the provider. The ported email handlers read
  `RESEND_API_KEY` server-side inside the API Edge Function.
- **Jamendo**: public read proxy moved to `supabase/functions/jamendo`.
- **Study file list**: served by `supabase/functions/study-files`.
- **Local mode** (no Clerk key): on-device accounts + localStorage, exactly as
  before. Local mode does not enable the Supabase backend because there is no
  verified Clerk JWT to authorise RLS.

## Migrated features / Convex mapping

| Area | Previous Convex module | Supabase replacement |
| --- | --- | --- |
| Profile, presence, avatar, usernames | `users.ts` | `api` action `users.*`, `avatars` bucket |
| Friends, requests, suggestions, DM thread creation | `friends.ts` | `friends.*` |
| Inbox threads/messages, replies, edits, attachments | `inbox.ts` | `inbox.*`, `inbox-attachments` bucket + signed URLs |
| Zones, zone chat, reactions | `chat.ts` | `chat.*` |
| Shared crews, channels, roles, invitations, presence | `chat.ts` + `lib/crews.ts` | `chat.*` (crew handlers) |
| Calls, participants, in-call chat, invites, kick/host transfer | `calls.ts` | `calls.*` |
| WebRTC signaling (SDP/ICE), TURN credentials | `signaling.ts` | `signaling.*`, Realtime on `call_signals` |
| Voice-channel presence | `voiceChannels.ts` | `voiceChannels.*` |
| Watch Party sync | `watchParty.ts` | `watchParty.*` |
| Music likes, playlists, recently played, follows, saved albums | `music.ts` | `music.*` |
| Persistent parties, roles, invites, chat | `parties.ts` | `parties.*` |
| Admin/demo data + extended workspace model | `admin.ts`, `workspace.ts`, `files.ts` | same action names in `api` |
| Study file list | `study.ts` + REST | `study-files` Edge Function |
| Jamendo proxy + discovery cache | `jamendo.ts` + REST | `jamendo` Edge Function |
| Transactional email helpers | `emails.ts` | same actions under `emails.*` inside `api` |
| Legacy DM thread repair | `inbox.repairLegacyDmThreads` | same action |

## Database

- Migration files:
  - `supabase/migrations/20261221000001_wryxhub_schema.sql`
  - `supabase/migrations/20261221000002_rls_storage_realtime.sql`
- Schema: camelCase Convex documents → snake_case SQL columns (`crewExternalId`
  → `crew_external_id`); the track field `id` on music likes/playlist tracks is
  stored as `track_id` because the primary key is `id uuid`.
- Indexes mirror every previous Convex index; unique indexes added for
  `users.clerk_id`, `users.username_lower`, `users.email_normalized`,
  `call_rooms.client_key`, `inbox_threads.external_id`,
  `watch_parties.client_key`, crew/party memberships, and music likes.
- Cross-record references (`owner_key`, `user_id`, `thread_id`, external ids,
  emails) stay as text natural keys, matching the existing handler logic and
  local seed ids. Because those values are not UUIDs, no PostgreSQL FOREIGN KEY
  constraints were added; referential integrity stays in the domain handlers
  and in the `entity_registry` index. Primary keys are UUIDs.
- The extended workspace model (`workspaces`, `channels`, `messages`,
  `conversations`, `meetings`, etc.) is kept as tables even though the current
  UI does not use it.

## RLS policies

- Clients have SELECT policies only; all writes go through the `api` function
  with the service role.
- Identity helpers: `app_clerk_sub()` (`auth.jwt()->>'sub'`), `app_user_id()`,
  crew/party membership helpers, and `app_call_participates()`.
- Policies cover: own profile + accepted friends' profiles (strangers cannot
  read emails or Clerk ids directly), owner-scoped rows, inbox participants,
  public or member-only crews/parties, call participants, notifications, music
  library, study data, storage buckets.
- RLS requires Clerk session tokens to include `role: "authenticated"` and
  `sub` = Clerk user id (see manual steps).

## Edge Functions

- `supabase/functions/api/index.ts`: router; actions are called as
  `{ fn: "module.action", args }`; public action: `users.checkUsernameAvailable`.
  It runs the authorized domain handlers on PostgreSQL through
  `supabase/functions/_shared/db.ts`.
- `supabase/functions/jamendo/index.ts`: Jamendo public catalogue proxy
  (requires `JAMENDO_CLIENT_ID`).
- `supabase/functions/study-files/index.ts`: Study file list with signed URLs.

## Frontend changes

- Added `@supabase/supabase-js`.
- New `src/lib/supabase/{client,api,live}.ts`.
- `src/lib/backendSupabase.tsx` replaces `backendConvex.tsx` and implements the
  same `BackendActions` / `BackendBridge` contract.
- `src/main.tsx` no longer mounts Convex providers; it mounts
  `SupabaseAuthBridge` + `SupabaseBackendGate` inside `ClerkProvider`.
- Replaced direct Convex callers: `src/lib/party.ts`,
  `src/lib/webrtc/signaling.ts`, `src/pages/Login.tsx`,
  `src/components/UsernameOnboardingModal.tsx`.
- `src/api/jamendo.ts` and `src/api/client.ts` now call Supabase Edge Functions.
- Removed `convex/`, `src/lib/backendConvex.tsx`, `src/lib/convexClient.ts`,
  `src/pdf-parse.d.ts`, and Convex dependencies in `package.json`.
- Updated `.env.example`, `vercel.json`, and user-facing backend hints to
  Supabase names.

## Data migration

- Script: `scripts/migrate-convex-to-supabase.mjs`.
- Export Convex data first (`npx convex export --path convex-export.zip`), unzip
  it, then run the script with `SUPABASE_URL` and
  `SUPABASE_SERVICE_ROLE_KEY`. It maps ids deterministically, upserts rows,
  populates `entity_registry`, and reports unmapped storage ids.
- **Do not delete Convex data until the migrated rows are verified.**
- Media migration: Convex file storage ids are not automatically downloadable
  without Convex access. Export the files from Convex storage, upload them to
  the matching Supabase buckets (`avatars`, `community-images`,
  `inbox-attachments`, `study-files`), and pass a mapping file via
  `--storage-map` (Convex storage id → `bucket/path`). Existing HTTP image URLs
  keep working unchanged.

## Manual configuration required

1. Create the Supabase project and run the two migrations (`supabase db push`
   or SQL editor).
2. Supabase Dashboard → Authentication → Third-party auth → add Clerk with the
   Clerk instance domain. In Clerk, customize the session token so it includes
   `"role": "authenticated"` and the standard `sub` claim.
3. Set Edge Function secrets:
   - `AUTH_THIRD_PARTY_CLERK_DOMAIN=https://<your-instance>.clerk.accounts.dev`
   - `CLERK_SECRET_KEY`
   - `JAMENDO_CLIENT_ID` (optional but required for music discovery)
   - `RESEND_API_KEY` (email)
   - `TURN_*` (optional relay)
   - `APP_SITE_URL` (email links)
4. Deploy functions:
   `supabase functions deploy api jamendo study-files`.
5. Set frontend env vars in `.env.local` / Vercel:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - existing `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_ADMIN_EMAILS`, PostHog vars.
   - `VITE_API_BASE_URL` is optional (only for an external `/api` proxy).
6. Verify the Clerk JWT is accepted by Supabase (make a test read) and verify
   Realtime delivers changes. Then run the data migration and verify counts.
7. Keep Convex online until verification finishes.

## Not verified here

- No live Supabase/Clerk deployment was available, so authentication, RLS,
  Realtime delivery, Storage uploads, Edge Function deployment, Jamendo,
  Resend and TURN were not exercised against real services.
- Deno is not installed in this workspace, so the Edge Functions were not
  type-checked with Deno. They were bundled with esbuild to verify syntax and
  imports. The frontend checks (`pnpm typecheck`, `pnpm test`, `pnpm build`)
  pass.
- Convex data export was not available, so the data migration script was not
  run against real data.
- The unused extended-workspace `files.generateUploadUrl` action returns an
  empty string because the UI uploads directly to Supabase Storage instead; the
  `/files` handlers are not reachable from the current UI.
- Admin actions keep their previous server-side behaviour (the UI `/admin`
  route guard is the only gate); no new server-side admin role check was added.
