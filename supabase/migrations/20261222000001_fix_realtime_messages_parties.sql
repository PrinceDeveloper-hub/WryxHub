-- Fixes for messaging, calls, parties and live (Realtime) updates.
--
-- 1. JSONB columns that the API writes as objects (attachments, notification data).
-- 2. app_user_id() now also matches users.owner_key = Clerk subject, so RLS and
--    Realtime keep working even when clerk_id/auth_id was not stamped yet.
-- 3. Inbox Realtime policies also allow threads whose dm_user_ids contains the
--    caller's app user id (legacy threads with email-only owner keys).
-- 4. app_call_participates() also recognizes the call host, so the host can
--    read call/party/Watch Party rows through RLS/Realtime.

-- 1. text -> jsonb without failing on old plain-text values.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'inbox_messages'
      and column_name = 'attachment' and data_type <> 'jsonb'
  ) then
    alter table public.inbox_messages
      alter column attachment type jsonb
      using (
        case
          when attachment is null or btrim(attachment) = '' then null
          when btrim(attachment) like '{%' or btrim(attachment) like '[%' then attachment::jsonb
          else to_jsonb(attachment)
        end
      );
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'notifications'
      and column_name = 'data' and data_type <> 'jsonb'
  ) then
    alter table public.notifications
      alter column data type jsonb
      using (
        case
          when data is null or btrim(data) = '' then null
          when btrim(data) like '{%' or btrim(data) like '[%' then data::jsonb
          else to_jsonb(data)
        end
      );
  end if;
end
$$;

-- 2. Identity helper: Clerk subject matches clerk_id, auth_id or owner_key.
create or replace function public.app_user_id()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select id::text
  from public.users
  where public.app_clerk_sub() is not null
    and (
      clerk_id = public.app_clerk_sub()
      or auth_id = public.app_clerk_sub()
      or owner_key = public.app_clerk_sub()
    )
  order by
    (clerk_id = public.app_clerk_sub()) desc nulls last,
    (auth_id = public.app_clerk_sub()) desc nulls last
  limit 1
$$;

-- 3. Call participation: participant by email/name, or the room host, or the
--    thread owner for thread-scoped calls/parties.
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
        cp.user_id = public.app_user_id()
        or (public.app_user_email() is not null and lower(cp.email) = public.app_user_email())
        or (public.app_user_name() is not null and lower(cp.name) = public.app_user_name())
      )
  )
  or exists (
    select 1
    from public.call_rooms r
    where r.id::text = p_call_room_id
      and (
        r.owner_key = public.app_clerk_sub()
        or (public.app_user_email() is not null and lower(r.started_by_email) = public.app_user_email())
        or (public.app_user_name() is not null and lower(r.started_by) = public.app_user_name())
      )
  )
$$;

-- 4. Inbox policies: include user-id based membership so legacy threads still
--    stream through Realtime.
drop policy if exists "inbox_threads_select_participant" on public.inbox_threads;
create policy "inbox_threads_select_participant" on public.inbox_threads
  for select to authenticated
  using (
    owner_key = public.app_clerk_sub()
    or coalesce(participant_owner_keys, '[]'::jsonb) @> to_jsonb(public.app_clerk_sub())
    or (
      public.app_user_id() is not null
      and coalesce(dm_user_ids, '[]'::jsonb) @> to_jsonb(public.app_user_id())
    )
  );

drop policy if exists "inbox_messages_select_thread" on public.inbox_messages;
create policy "inbox_messages_select_thread" on public.inbox_messages
  for select to authenticated
  using (
    exists (
      select 1 from public.inbox_threads t
      where (t.id::text = inbox_messages.thread_id or t.external_id = inbox_messages.thread_id)
        and (
          t.owner_key = public.app_clerk_sub()
          or coalesce(t.participant_owner_keys, '[]'::jsonb) @> to_jsonb(public.app_clerk_sub())
          or (
            public.app_user_id() is not null
            and coalesce(t.dm_user_ids, '[]'::jsonb) @> to_jsonb(public.app_user_id())
          )
        )
    )
  );

-- 5. call_participants RLS: also match by resolved app user id even if the
--    participant row was created with a different email casing.
drop policy if exists "call_participants_select" on public.call_participants;
create policy "call_participants_select" on public.call_participants
  for select to authenticated
  using (
    public.app_call_participates(call_room_id)
    or (public.app_user_id() is not null and user_id = public.app_user_id())
    or (public.app_user_email() is not null and lower(email) = public.app_user_email())
    or (public.app_user_name() is not null and lower(name) = public.app_user_name())
  );

-- 6. Make sure every realtime table is published (idempotent).
do $$
declare
  tbl text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach tbl in array array[
    'inbox_threads', 'inbox_messages', 'users', 'friendships',
    'call_rooms', 'call_participants', 'call_signals', 'call_messages',
    'party_rooms', 'party_members', 'party_invitations', 'party_messages',
    'watch_parties', 'notifications'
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
