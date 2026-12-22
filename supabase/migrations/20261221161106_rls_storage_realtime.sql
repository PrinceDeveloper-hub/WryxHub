-- WryxHub Row Level Security, Storage, and Realtime setup.
-- Auth model: Clerk issues the session JWT. Supabase third-party auth verifies it
-- (Clerk JWT claims include `sub` = Clerk user id and `role` = authenticated).
-- Clients get SELECT access only. All writes go through the `api` Edge Function
-- with the service role key, which never reaches the browser.

-- ---------------------------------------------------------------------------
-- Identity helpers. Security definer so policies can resolve the app user
-- without recursive RLS checks on `users`.
-- ---------------------------------------------------------------------------
create or replace function public.app_clerk_sub()
returns text
language sql
stable
as $$
  select nullif(coalesce(auth.jwt() ->> 'sub', current_setting('request.jwt.claim.sub', true)), '')
$$;

create or replace function public.app_user_id()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select id::text
  from public.users
  where clerk_id = public.app_clerk_sub() or auth_id = public.app_clerk_sub()
  order by (clerk_id = public.app_clerk_sub()) desc nulls last
  limit 1
$$;

create or replace function public.app_user_email()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select lower(email) from public.users where id::text = public.app_user_id()
$$;

create or replace function public.app_user_name()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select lower(name) from public.users where id::text = public.app_user_id()
$$;

create or replace function public.app_is_crew_member(p_crew_external_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.crew_members m
    where m.crew_external_id = p_crew_external_id
      and m.user_id = public.app_user_id()
      and m.membership_status = 'active'
  )
$$;

create or replace function public.app_crew_role(p_crew_external_id text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role from public.crew_members m
  where m.crew_external_id = p_crew_external_id
    and m.user_id = public.app_user_id()
    and m.membership_status = 'active'
  limit 1
$$;

create or replace function public.app_is_party_member(p_party_external_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.party_members m
    where m.party_external_id = p_party_external_id
      and m.user_id = public.app_user_id()
      and m.membership_status = 'active'
  )
$$;

create or replace function public.app_party_role(p_party_external_id text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role from public.party_members m
  where m.party_external_id = p_party_external_id
    and m.user_id = public.app_user_id()
    and m.membership_status = 'active'
  limit 1
$$;

create or replace function public.app_call_participates(p_call_room_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.call_participants cp
    where cp.call_room_id = p_call_room_id
      and (
        (public.app_user_email() is not null and lower(cp.email) = public.app_user_email())
        or (public.app_user_name() is not null and lower(cp.name) = public.app_user_name())
      )
  )
$$;

alter table public.users add column if not exists role text;

-- ---------------------------------------------------------------------------
-- Enable RLS on every app table and grant read-only access to authenticated.
-- ---------------------------------------------------------------------------
do $$
declare
  t record;
begin
  for t in
    select tablename
    from pg_tables
    where schemaname = 'public'
      and tablename <> 'entity_registry'
  loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end
$$;

grant usage on schema public to authenticated;
grant select on all tables in schema public to authenticated;
revoke insert, update, delete on all tables in schema public from anon, authenticated;

-- ---------------------------------------------------------------------------
-- SELECT policies (Realtime and direct reads use these). Writes are service-role
-- only and run inside the `api` Edge Function after server-side authorization.
-- ---------------------------------------------------------------------------
-- Users can see their own row and their accepted friends' rows. Other public
-- profiles are read through the `api` Edge Function, which returns only safe
-- profile fields. This keeps emails and Clerk ids out of direct client reads
-- and Realtime row payloads.
drop policy if exists "users_select_authenticated" on public.users;
create policy "users_select_authenticated" on public.users
  for select to authenticated
  using (
    id::text = public.app_user_id()
    or exists (
      select 1 from public.friendships f
      where (f.user_id = public.app_user_id() and f.friend_id = users.id::text)
         or (f.friend_id = public.app_user_id() and f.user_id = users.id::text)
    )
  );

drop policy if exists "friend_requests_select_involved" on public.friend_requests;
create policy "friend_requests_select_involved" on public.friend_requests
  for select to authenticated
  using (sender_id = public.app_user_id() or receiver_id = public.app_user_id());

drop policy if exists "friendships_select_involved" on public.friendships;
create policy "friendships_select_involved" on public.friendships
  for select to authenticated
  using (user_id = public.app_user_id() or friend_id = public.app_user_id());

-- Owner-scoped workspace tables (owner_key = Clerk user id).
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'zones', 'chat_messages', 'music_likes', 'music_playlists',
    'music_playlist_tracks', 'music_recently_played',
    'music_followed_artists', 'music_saved_albums', 'music_playback_state'
  ]
  loop
    execute format('drop policy if exists "%s_select_owner" on public.%I', tbl, tbl);
    execute format(
      'create policy "%s_select_owner" on public.%I for select to authenticated using (owner_key = public.app_clerk_sub())',
      tbl, tbl
    );
  end loop;
end
$$;

drop policy if exists "inbox_threads_select_participant" on public.inbox_threads;
create policy "inbox_threads_select_participant" on public.inbox_threads
  for select to authenticated
  using (
    owner_key = public.app_clerk_sub()
    or coalesce(participant_owner_keys, '[]'::jsonb) @> to_jsonb(public.app_clerk_sub())
  );

drop policy if exists "inbox_messages_select_thread" on public.inbox_messages;
create policy "inbox_messages_select_thread" on public.inbox_messages
  for select to authenticated
  using (
    exists (
      select 1 from public.inbox_threads t
      where t.id::text = inbox_messages.thread_id
        and (
          t.owner_key = public.app_clerk_sub()
          or coalesce(t.participant_owner_keys, '[]'::jsonb) @> to_jsonb(public.app_clerk_sub())
        )
    )
  );

-- Zones extras.
drop policy if exists "zone_members_select_owner" on public.zone_members;
create policy "zone_members_select_owner" on public.zone_members
  for select to authenticated
  using (exists (
    select 1 from public.zones z
    where z.id::text = zone_members.zone_id and z.owner_key = public.app_clerk_sub()
  ));

drop policy if exists "zone_invitations_select_owner" on public.zone_invitations;
create policy "zone_invitations_select_owner" on public.zone_invitations
  for select to authenticated
  using (exists (
    select 1 from public.zones z
    where z.id::text = zone_invitations.zone_id and z.owner_key = public.app_clerk_sub()
  ));

drop policy if exists "zone_messages_select_owner" on public.zone_messages;
create policy "zone_messages_select_owner" on public.zone_messages
  for select to authenticated
  using (exists (
    select 1 from public.zones z
    where z.id::text = zone_messages.zone_id and z.owner_key = public.app_clerk_sub()
  ));

drop policy if exists "zone_message_reactions_select_owner" on public.zone_message_reactions;
create policy "zone_message_reactions_select_owner" on public.zone_message_reactions
  for select to authenticated
  using (exists (
    select 1 from public.zone_messages m
    join public.zones z on z.id::text = m.zone_id
    where m.id::text = zone_message_reactions.message_id and z.owner_key = public.app_clerk_sub()
  ));

-- Shared crews.
drop policy if exists "crews_select_visible" on public.crews;
create policy "crews_select_visible" on public.crews
  for select to authenticated
  using (
    managed is true and (
      coalesce(visibility, 'public') = 'public'
      or public.app_is_crew_member(external_id)
      or exists (
        select 1 from public.crew_invitations i
        where i.crew_external_id = crews.external_id
          and i.invitee_id = public.app_user_id()
          and i.status = 'pending'
      )
    )
  );

drop policy if exists "crew_members_select" on public.crew_members;
create policy "crew_members_select" on public.crew_members
  for select to authenticated
  using (
    user_id = public.app_user_id()
    or public.app_is_crew_member(crew_external_id)
    or exists (
      select 1 from public.crews c
      where c.external_id = crew_members.crew_external_id
        and c.managed is true
        and coalesce(c.visibility, 'public') = 'public'
    )
  );

drop policy if exists "crew_invitations_select" on public.crew_invitations;
create policy "crew_invitations_select" on public.crew_invitations
  for select to authenticated
  using (
    inviter_id = public.app_user_id()
    or invitee_id = public.app_user_id()
    or public.app_crew_role(crew_external_id) in ('owner', 'admin')
  );

drop policy if exists "crew_channels_select" on public.crew_channels;
create policy "crew_channels_select" on public.crew_channels
  for select to authenticated
  using (
    public.app_is_crew_member(crew_external_id)
    or exists (
      select 1 from public.crews c
      where c.external_id = crew_channels.crew_external_id
        and c.managed is true
        and coalesce(c.visibility, 'public') = 'public'
    )
  );

drop policy if exists "crew_channel_messages_select" on public.crew_channel_messages;
create policy "crew_channel_messages_select" on public.crew_channel_messages
  for select to authenticated
  using (public.app_is_crew_member(crew_external_id));

drop policy if exists "crew_presence_select" on public.crew_presence_sessions;
create policy "crew_presence_select" on public.crew_presence_sessions
  for select to authenticated
  using (public.app_is_crew_member(crew_external_id) or user_id = public.app_user_id());

drop policy if exists "crew_rate_limits_select_own" on public.crew_rate_limits;
create policy "crew_rate_limits_select_own" on public.crew_rate_limits
  for select to authenticated using (user_id = public.app_user_id());

-- Calls and signaling.
drop policy if exists "call_rooms_select_participant" on public.call_rooms;
create policy "call_rooms_select_participant" on public.call_rooms
  for select to authenticated
  using (public.app_call_participates(id::text));

drop policy if exists "call_participants_select" on public.call_participants;
create policy "call_participants_select" on public.call_participants
  for select to authenticated
  using (
    public.app_call_participates(call_room_id)
    or (public.app_user_email() is not null and lower(email) = public.app_user_email())
    or (public.app_user_name() is not null and lower(name) = public.app_user_name())
  );

drop policy if exists "call_messages_select" on public.call_messages;
create policy "call_messages_select" on public.call_messages
  for select to authenticated
  using (public.app_call_participates(call_room_id));

drop policy if exists "call_signals_select" on public.call_signals;
create policy "call_signals_select" on public.call_signals
  for select to authenticated
  using (public.app_call_participates(call_id));

drop policy if exists "voice_presence_select_authenticated" on public.voice_channel_presence;
create policy "voice_presence_select_authenticated" on public.voice_channel_presence
  for select to authenticated using (true);

drop policy if exists "watch_parties_select" on public.watch_parties;
create policy "watch_parties_select" on public.watch_parties
  for select to authenticated
  using (public.app_call_participates(call_room_id));

-- Streams & Replays (isolated from Party tables).
-- Live rooms are visible to any authenticated viewer; viewers and signals are
-- participant-scoped; rate limits are own-only; clips/recordings are public
-- for published items but scoped for pending/failed ones.
drop policy if exists "stream_rooms_select_live" on public.stream_rooms;
create policy "stream_rooms_select_live" on public.stream_rooms
  for select to authenticated
  using (status = 'live' or started_by = public.app_user_id());

drop policy if exists "stream_viewers_select_participant" on public.stream_viewers;
create policy "stream_viewers_select_participant" on public.stream_viewers
  for select to authenticated
  using (
    viewer_user_id = public.app_user_id()
    or exists (
      select 1 from public.stream_rooms r
      where r.external_id = stream_viewers.stream_id
        and (r.status = 'live' or r.started_by = public.app_user_id())
    )
  );

drop policy if exists "stream_signals_select_participant" on public.stream_signals;
create policy "stream_signals_select_participant" on public.stream_signals
  for select to authenticated
  using (
    sender_id = public.app_user_id()
    or receiver_id = public.app_user_id()
    or exists (
      select 1 from public.stream_rooms r
      where r.external_id = stream_signals.stream_id
        and r.status = 'live'
    )
  );

drop policy if exists "stream_clips_select_published" on public.stream_clips;
create policy "stream_clips_select_published" on public.stream_clips
  for select to authenticated
  using (
    state = 'Published'
    or created_by = public.app_user_id()
    or exists (
      select 1 from public.stream_rooms r
      where r.external_id = stream_clips.stream_id
        and r.started_by = public.app_user_id()
    )
  );

drop policy if exists "stream_recordings_select_streamer" on public.stream_recordings;
create policy "stream_recordings_select_streamer" on public.stream_recordings
  for select to authenticated
  using (
    created_by = public.app_user_id()
    or exists (
      select 1 from public.stream_rooms r
      where r.external_id = stream_recordings.stream_id
        and r.started_by = public.app_user_id()
    )
  );

drop policy if exists "stream_rate_limits_select_own" on public.stream_rate_limits;
create policy "stream_rate_limits_select_own" on public.stream_rate_limits
  for select to authenticated using (user_id = public.app_user_id());

-- Parties.
drop policy if exists "party_rooms_select_visible" on public.party_rooms;
create policy "party_rooms_select_visible" on public.party_rooms
  for select to authenticated
  using (
    visibility = 'public'
    or public.app_is_party_member(external_id)
    or host_user_id = public.app_user_id()
    or exists (
      select 1 from public.party_invitations i
      where i.party_external_id = party_rooms.external_id
        and i.invitee_id = public.app_user_id()
        and i.status = 'pending'
    )
  );

drop policy if exists "party_members_select" on public.party_members;
create policy "party_members_select" on public.party_members
  for select to authenticated
  using (
    public.app_is_party_member(party_external_id)
    or user_id = public.app_user_id()
    or exists (
      select 1 from public.party_rooms r
      where r.external_id = party_members.party_external_id and r.visibility = 'public'
    )
  );

drop policy if exists "party_invitations_select" on public.party_invitations;
create policy "party_invitations_select" on public.party_invitations
  for select to authenticated
  using (
    inviter_id = public.app_user_id()
    or invitee_id = public.app_user_id()
    or public.app_party_role(party_external_id) in ('owner', 'admin')
  );

drop policy if exists "party_messages_select" on public.party_messages;
create policy "party_messages_select" on public.party_messages
  for select to authenticated
  using (public.app_is_party_member(party_external_id));

drop policy if exists "party_rate_limits_select_own" on public.party_rate_limits;
create policy "party_rate_limits_select_own" on public.party_rate_limits
  for select to authenticated using (user_id = public.app_user_id());

-- Notifications, preferences, reports, files.
drop policy if exists "notifications_select_own" on public.notifications;
create policy "notifications_select_own" on public.notifications
  for select to authenticated using (user_id = public.app_user_id());

drop policy if exists "user_presence_select_authenticated" on public.user_presence;
create policy "user_presence_select_authenticated" on public.user_presence
  for select to authenticated using (true);

drop policy if exists "user_settings_select_own" on public.user_settings;
create policy "user_settings_select_own" on public.user_settings
  for select to authenticated using (user_id = public.app_user_id());

drop policy if exists "blocked_users_select_own" on public.blocked_users;
create policy "blocked_users_select_own" on public.blocked_users
  for select to authenticated
  using (blocker_id = public.app_user_id() or blocked_id = public.app_user_id());

drop policy if exists "user_reports_select_own" on public.user_reports;
create policy "user_reports_select_own" on public.user_reports
  for select to authenticated using (reporter_id = public.app_user_id());

drop policy if exists "push_subscriptions_select_own" on public.push_subscriptions;
create policy "push_subscriptions_select_own" on public.push_subscriptions
  for select to authenticated using (user_id = public.app_user_id());

drop policy if exists "files_select_own" on public.files;
create policy "files_select_own" on public.files
  for select to authenticated using (user_id = public.app_user_id());

-- Study Zone.
drop policy if exists "study_files_select_authenticated" on public.study_files;
create policy "study_files_select_authenticated" on public.study_files
  for select to authenticated using (true);

drop policy if exists "music_discovery_cache_select_authenticated" on public.music_discovery_cache;
create policy "music_discovery_cache_select_authenticated" on public.music_discovery_cache
  for select to authenticated using (true);

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'study_file_chunks', 'study_conversations', 'study_messages',
    'study_ai_usage', 'study_quizzes', 'study_quiz_attempts',
    'study_goals', 'study_tasks'
  ]
  loop
    execute format('drop policy if exists "%s_select_authenticated" on public.%I', tbl, tbl);
    execute format(
      'create policy "%s_select_authenticated" on public.%I for select to authenticated using (true)',
      tbl, tbl
    );
  end loop;
end
$$;

-- Admin/demo tables and the extended workspace model (read by the Edge API
-- with the service role; clients normally never read them directly).
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'members', 'rooms', 'reports', 'settings', 'activities',
    'workspaces', 'workspace_members', 'channel_categories', 'channels',
    'messages', 'message_reactions', 'conversations',
    'conversation_participants', 'dm_messages', 'voice_rooms',
    'voice_room_participants', 'meetings', 'meeting_participants',
    'meeting_messages', 'workspace_invitations'
  ]
  loop
    execute format('drop policy if exists "%s_select_authenticated" on public.%I', tbl, tbl);
    execute format(
      'create policy "%s_select_authenticated" on public.%I for select to authenticated using (true)',
      tbl, tbl
    );
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- Storage buckets and policies.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values
  ('avatars', 'avatars', true),
  ('community-images', 'community-images', true),
  ('inbox-attachments', 'inbox-attachments', false),
  ('study-files', 'study-files', false)
on conflict (id) do nothing;

-- Public profile images and community images.
drop policy if exists "avatars_read" on storage.objects;
create policy "avatars_read" on storage.objects
  for select using (bucket_id = 'avatars');

drop policy if exists "avatars_write_own" on storage.objects;
create policy "avatars_write_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = public.app_clerk_sub());

drop policy if exists "avatars_update_own" on storage.objects;
create policy "avatars_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = public.app_clerk_sub());

drop policy if exists "avatars_delete_own" on storage.objects;
create policy "avatars_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = public.app_clerk_sub());

drop policy if exists "community_images_read" on storage.objects;
create policy "community_images_read" on storage.objects
  for select using (bucket_id = 'community-images');

drop policy if exists "community_images_write_own" on storage.objects;
create policy "community_images_write_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'community-images' and (storage.foldername(name))[1] = public.app_clerk_sub());

drop policy if exists "community_images_update_own" on storage.objects;
create policy "community_images_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'community-images' and (storage.foldername(name))[1] = public.app_clerk_sub());

drop policy if exists "community_images_delete_own" on storage.objects;
create policy "community_images_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'community-images' and (storage.foldername(name))[1] = public.app_clerk_sub());

-- Private chat attachments: owner folder only for direct access; the Edge API
-- issues short-lived signed URLs to thread participants.
drop policy if exists "inbox_attachments_read_own" on storage.objects;
create policy "inbox_attachments_read_own" on storage.objects
  for select to authenticated
  using (bucket_id = 'inbox-attachments' and (storage.foldername(name))[1] = public.app_clerk_sub());

drop policy if exists "inbox_attachments_write_own" on storage.objects;
create policy "inbox_attachments_write_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'inbox-attachments' and (storage.foldername(name))[1] = public.app_clerk_sub());

drop policy if exists "inbox_attachments_update_own" on storage.objects;
create policy "inbox_attachments_update_own" on storage.objects
  for update to authenticated
  using (bucket_id = 'inbox-attachments' and (storage.foldername(name))[1] = public.app_clerk_sub());

drop policy if exists "inbox_attachments_delete_own" on storage.objects;
create policy "inbox_attachments_delete_own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'inbox-attachments' and (storage.foldername(name))[1] = public.app_clerk_sub());

drop policy if exists "study_files_read_authenticated" on storage.objects;
create policy "study_files_read_authenticated" on storage.objects
  for select to authenticated using (bucket_id = 'study-files');

drop policy if exists "study_files_write_own" on storage.objects;
create policy "study_files_write_own" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'study-files' and (storage.foldername(name))[1] = public.app_clerk_sub());

-- ---------------------------------------------------------------------------
-- Realtime publication: add live tables to supabase_realtime.
-- ---------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end
$$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'users', 'friend_requests', 'friendships', 'zones', 'chat_messages',
    'inbox_threads', 'inbox_messages', 'crews', 'crew_members',
    'crew_invitations', 'crew_channels', 'crew_channel_messages',
    'crew_presence_sessions', 'call_rooms', 'call_participants',
    'call_messages', 'call_signals', 'voice_channel_presence',
    'watch_parties', 'party_rooms', 'party_members', 'party_invitations',
    'party_messages', 'music_likes', 'music_playlists',
    'music_playlist_tracks', 'notifications',
    'stream_rooms', 'stream_viewers', 'stream_signals',
    'stream_clips', 'stream_recordings'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    exception when duplicate_object then
      null;
    end;
  end loop;
end
$$;
;
