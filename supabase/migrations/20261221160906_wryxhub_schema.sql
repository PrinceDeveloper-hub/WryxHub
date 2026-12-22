-- WryxHub PostgreSQL schema (Supabase)
-- Generated from the Convex schema and hand-reviewed.

create extension if not exists pgcrypto;

create table if not exists public.entity_registry (
  id uuid primary key,
  table_name text not null,
  created_at timestamptz not null default now()
);

create or replace function public.register_entity() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.entity_registry (id, table_name)
  values (new.id, tg_table_name)
  on conflict (id) do update set table_name = excluded.table_name;
  return new;
end;
$$;

create or replace function public.unregister_entity() returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.entity_registry where id = old.id;
  return old;
end;
$$;

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  name text,
  image text,
  clerk_id text,
  auth_id text,
  username text,
  username_lower text,
  email_normalized text,
  avatar_url text,
  avatar_updated_at double precision,
  status text,
  last_seen_at double precision,
  bio text,
  tag text,
  owner_key text,
  created_at double precision,
  updated_at double precision
);
drop trigger if exists trg_users_registry on public.users;
create trigger trg_users_registry after insert on public.users for each row execute function public.register_entity();
drop trigger if exists trg_users_unregistry on public.users;
create trigger trg_users_unregistry after delete on public.users for each row execute function public.unregister_entity();
create index if not exists idx_users_by_email on public.users (email);
create index if not exists idx_users_by_clerk_id on public.users (clerk_id);
create index if not exists idx_users_by_auth_id on public.users (auth_id);
create index if not exists idx_users_by_username_lower on public.users (username_lower);
create index if not exists idx_users_by_email_normalized on public.users (email_normalized);
create index if not exists idx_users_by_owner_key on public.users (owner_key);

create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  sender_id text,
  receiver_id text,
  status text,
  created_at double precision,
  updated_at double precision
);
drop trigger if exists trg_friend_requests_registry on public.friend_requests;
create trigger trg_friend_requests_registry after insert on public.friend_requests for each row execute function public.register_entity();
drop trigger if exists trg_friend_requests_unregistry on public.friend_requests;
create trigger trg_friend_requests_unregistry after delete on public.friend_requests for each row execute function public.unregister_entity();
create index if not exists idx_friend_requests_by_receiver_status on public.friend_requests (receiver_id, status);
create index if not exists idx_friend_requests_by_sender_status on public.friend_requests (sender_id, status);
create index if not exists idx_friend_requests_by_pair on public.friend_requests (sender_id, receiver_id);

create table if not exists public.friendships (
  id uuid primary key default gen_random_uuid(),
  user_id text,
  friend_id text,
  created_at double precision
);
drop trigger if exists trg_friendships_registry on public.friendships;
create trigger trg_friendships_registry after insert on public.friendships for each row execute function public.register_entity();
drop trigger if exists trg_friendships_unregistry on public.friendships;
create trigger trg_friendships_unregistry after delete on public.friendships for each row execute function public.unregister_entity();
create index if not exists idx_friendships_by_user on public.friendships (user_id);
create index if not exists idx_friendships_by_pair on public.friendships (user_id, friend_id);

create table if not exists public.members (
  id uuid primary key default gen_random_uuid(),
  email text,
  joined text,
  last_seen text,
  name text,
  role text,
  status text,
  rooms double precision
);
drop trigger if exists trg_members_registry on public.members;
create trigger trg_members_registry after insert on public.members for each row execute function public.register_entity();
drop trigger if exists trg_members_unregistry on public.members;
create trigger trg_members_unregistry after delete on public.members for each row execute function public.unregister_entity();
create index if not exists idx_members_by_status on public.members (status);
create index if not exists idx_members_by_role on public.members (role);
create index if not exists idx_members_by_email on public.members (email);

create table if not exists public.rooms (
  id uuid primary key default gen_random_uuid(),
  host text,
  kind text,
  name text,
  opened text,
  people double precision,
  state text,
  topic text
);
drop trigger if exists trg_rooms_registry on public.rooms;
create trigger trg_rooms_registry after insert on public.rooms for each row execute function public.register_entity();
drop trigger if exists trg_rooms_unregistry on public.rooms;
create trigger trg_rooms_unregistry after delete on public.rooms for each row execute function public.unregister_entity();
create index if not exists idx_rooms_by_state on public.rooms (state);
create index if not exists idx_rooms_by_kind on public.rooms (kind);

create table if not exists public.call_rooms (
  id uuid primary key default gen_random_uuid(),
  client_key text,
  kind text,
  scope text,
  title text,
  thread_external_id text,
  zone_external_id text,
  started_by text,
  started_by_email text,
  started_at double precision,
  last_activity_at double precision,
  status text,
  webrtc_room_name text,
  jitsi_room_name text,
  livekit_room_name text,
  max_participants double precision,
  ended_at double precision,
  ended_by text
);
drop trigger if exists trg_call_rooms_registry on public.call_rooms;
create trigger trg_call_rooms_registry after insert on public.call_rooms for each row execute function public.register_entity();
drop trigger if exists trg_call_rooms_unregistry on public.call_rooms;
create trigger trg_call_rooms_unregistry after delete on public.call_rooms for each row execute function public.unregister_entity();
create index if not exists idx_call_rooms_by_client_key on public.call_rooms (client_key);
create index if not exists idx_call_rooms_by_status on public.call_rooms (status);
create index if not exists idx_call_rooms_by_kind on public.call_rooms (kind);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  opened text,
  reporter text,
  reason text,
  severity text,
  state text,
  subject text
);
drop trigger if exists trg_reports_registry on public.reports;
create trigger trg_reports_registry after insert on public.reports for each row execute function public.register_entity();
drop trigger if exists trg_reports_unregistry on public.reports;
create trigger trg_reports_unregistry after delete on public.reports for each row execute function public.unregister_entity();
create index if not exists idx_reports_by_state on public.reports (state);
create index if not exists idx_reports_by_severity on public.reports (severity);

create table if not exists public.settings (
  id uuid primary key default gen_random_uuid(),
  allow_guests boolean,
  ai_digest boolean,
  domain text,
  party_limit double precision,
  require_approval boolean,
  retention_days double precision,
  workspace text
);
drop trigger if exists trg_settings_registry on public.settings;
create trigger trg_settings_registry after insert on public.settings for each row execute function public.register_entity();
drop trigger if exists trg_settings_unregistry on public.settings;
create trigger trg_settings_unregistry after delete on public.settings for each row execute function public.unregister_entity();

create table if not exists public.activities (
  id uuid primary key default gen_random_uuid(),
  actor text,
  action text,
  at text,
  target text
);
drop trigger if exists trg_activities_registry on public.activities;
create trigger trg_activities_registry after insert on public.activities for each row execute function public.register_entity();
drop trigger if exists trg_activities_unregistry on public.activities;
create trigger trg_activities_unregistry after delete on public.activities for each row execute function public.unregister_entity();
create index if not exists idx_activities_by_actor on public.activities (actor);
create index if not exists idx_activities_by_date on public.activities (at);

create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  user_id text,
  storage_id text,
  file_name text,
  content_type text,
  size double precision,
  created_at double precision
);
drop trigger if exists trg_files_registry on public.files;
create trigger trg_files_registry after insert on public.files for each row execute function public.register_entity();
drop trigger if exists trg_files_unregistry on public.files;
create trigger trg_files_unregistry after delete on public.files for each row execute function public.unregister_entity();
create index if not exists idx_files_by_user on public.files (user_id);

create table if not exists public.call_signals (
  id uuid primary key default gen_random_uuid(),
  call_id text,
  sender_id text,
  sender_name text,
  receiver_id text,
  type text,
  payload text,
  created_at double precision,
  processed_at double precision
);
drop trigger if exists trg_call_signals_registry on public.call_signals;
create trigger trg_call_signals_registry after insert on public.call_signals for each row execute function public.register_entity();
drop trigger if exists trg_call_signals_unregistry on public.call_signals;
create trigger trg_call_signals_unregistry after delete on public.call_signals for each row execute function public.unregister_entity();
create index if not exists idx_call_signals_by_call_receiver on public.call_signals (call_id, receiver_id, created_at);
create index if not exists idx_call_signals_by_call_sender on public.call_signals (call_id, sender_id, created_at);
create index if not exists idx_call_signals_by_call_created on public.call_signals (call_id, created_at);

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text,
  slug text,
  description text,
  image text,
  owner_id text,
  is_public boolean,
  require_approval boolean,
  created_at double precision,
  updated_at double precision
);
drop trigger if exists trg_workspaces_registry on public.workspaces;
create trigger trg_workspaces_registry after insert on public.workspaces for each row execute function public.register_entity();
drop trigger if exists trg_workspaces_unregistry on public.workspaces;
create trigger trg_workspaces_unregistry after delete on public.workspaces for each row execute function public.unregister_entity();
create index if not exists idx_workspaces_by_slug on public.workspaces (slug);
create index if not exists idx_workspaces_by_owner on public.workspaces (owner_id);

create table if not exists public.workspace_members (
  id uuid primary key default gen_random_uuid(),
  workspace_id text,
  user_id text,
  role text,
  status text,
  joined_at double precision,
  notification_prefs jsonb
);
drop trigger if exists trg_workspace_members_registry on public.workspace_members;
create trigger trg_workspace_members_registry after insert on public.workspace_members for each row execute function public.register_entity();
drop trigger if exists trg_workspace_members_unregistry on public.workspace_members;
create trigger trg_workspace_members_unregistry after delete on public.workspace_members for each row execute function public.unregister_entity();
create index if not exists idx_workspace_members_by_workspace on public.workspace_members (workspace_id);
create index if not exists idx_workspace_members_by_user on public.workspace_members (user_id);
create index if not exists idx_workspace_members_by_workspace_user on public.workspace_members (workspace_id, user_id);

create table if not exists public.channel_categories (
  id uuid primary key default gen_random_uuid(),
  workspace_id text,
  name text,
  position double precision,
  created_at double precision
);
drop trigger if exists trg_channel_categories_registry on public.channel_categories;
create trigger trg_channel_categories_registry after insert on public.channel_categories for each row execute function public.register_entity();
drop trigger if exists trg_channel_categories_unregistry on public.channel_categories;
create trigger trg_channel_categories_unregistry after delete on public.channel_categories for each row execute function public.unregister_entity();
create index if not exists idx_channel_categories_by_workspace on public.channel_categories (workspace_id);

create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  workspace_id text,
  name text,
  description text,
  type text,
  category_id text,
  position double precision,
  is_private boolean,
  created_by text,
  created_at double precision,
  updated_at double precision
);
drop trigger if exists trg_channels_registry on public.channels;
create trigger trg_channels_registry after insert on public.channels for each row execute function public.register_entity();
drop trigger if exists trg_channels_unregistry on public.channels;
create trigger trg_channels_unregistry after delete on public.channels for each row execute function public.unregister_entity();
create index if not exists idx_channels_by_workspace on public.channels (workspace_id);
create index if not exists idx_channels_by_category on public.channels (category_id);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  channel_id text,
  user_id text,
  content text,
  type text,
  reply_to text,
  attachments jsonb,
  edited_at double precision,
  deleted_at double precision,
  created_at double precision
);
drop trigger if exists trg_messages_registry on public.messages;
create trigger trg_messages_registry after insert on public.messages for each row execute function public.register_entity();
drop trigger if exists trg_messages_unregistry on public.messages;
create trigger trg_messages_unregistry after delete on public.messages for each row execute function public.unregister_entity();
create index if not exists idx_messages_by_channel on public.messages (channel_id);
create index if not exists idx_messages_by_channel_created on public.messages (channel_id, created_at);
create index if not exists idx_messages_by_user on public.messages (user_id);

create table if not exists public.message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id text,
  user_id text,
  emoji text,
  created_at double precision
);
drop trigger if exists trg_message_reactions_registry on public.message_reactions;
create trigger trg_message_reactions_registry after insert on public.message_reactions for each row execute function public.register_entity();
drop trigger if exists trg_message_reactions_unregistry on public.message_reactions;
create trigger trg_message_reactions_unregistry after delete on public.message_reactions for each row execute function public.unregister_entity();
create index if not exists idx_message_reactions_by_message on public.message_reactions (message_id);
create index if not exists idx_message_reactions_by_message_user_emoji on public.message_reactions (message_id, user_id, emoji);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  type text,
  name text,
  image text,
  created_by text,
  created_at double precision,
  updated_at double precision
);
drop trigger if exists trg_conversations_registry on public.conversations;
create trigger trg_conversations_registry after insert on public.conversations for each row execute function public.register_entity();
drop trigger if exists trg_conversations_unregistry on public.conversations;
create trigger trg_conversations_unregistry after delete on public.conversations for each row execute function public.unregister_entity();
create index if not exists idx_conversations_by_user on public.conversations (created_by);

create table if not exists public.conversation_participants (
  id uuid primary key default gen_random_uuid(),
  conversation_id text,
  user_id text,
  joined_at double precision,
  last_read_at double precision
);
drop trigger if exists trg_conversation_participants_registry on public.conversation_participants;
create trigger trg_conversation_participants_registry after insert on public.conversation_participants for each row execute function public.register_entity();
drop trigger if exists trg_conversation_participants_unregistry on public.conversation_participants;
create trigger trg_conversation_participants_unregistry after delete on public.conversation_participants for each row execute function public.unregister_entity();
create index if not exists idx_conversation_participants_by_conversation on public.conversation_participants (conversation_id);
create index if not exists idx_conversation_participants_by_user on public.conversation_participants (user_id);
create index if not exists idx_conversation_participants_by_conversation_user on public.conversation_participants (conversation_id, user_id);

create table if not exists public.dm_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id text,
  user_id text,
  content text,
  type text,
  reply_to text,
  attachments jsonb,
  edited_at double precision,
  deleted_at double precision,
  created_at double precision
);
drop trigger if exists trg_dm_messages_registry on public.dm_messages;
create trigger trg_dm_messages_registry after insert on public.dm_messages for each row execute function public.register_entity();
drop trigger if exists trg_dm_messages_unregistry on public.dm_messages;
create trigger trg_dm_messages_unregistry after delete on public.dm_messages for each row execute function public.unregister_entity();
create index if not exists idx_dm_messages_by_conversation on public.dm_messages (conversation_id);
create index if not exists idx_dm_messages_by_conversation_created on public.dm_messages (conversation_id, created_at);
create index if not exists idx_dm_messages_by_user on public.dm_messages (user_id);

create table if not exists public.voice_rooms (
  id uuid primary key default gen_random_uuid(),
  workspace_id text,
  channel_id text,
  name text,
  type text,
  max_participants double precision,
  is_private boolean,
  created_by text,
  webrtc_room_name text,
  created_at double precision,
  ended_at double precision
);
drop trigger if exists trg_voice_rooms_registry on public.voice_rooms;
create trigger trg_voice_rooms_registry after insert on public.voice_rooms for each row execute function public.register_entity();
drop trigger if exists trg_voice_rooms_unregistry on public.voice_rooms;
create trigger trg_voice_rooms_unregistry after delete on public.voice_rooms for each row execute function public.unregister_entity();
create index if not exists idx_voice_rooms_by_workspace on public.voice_rooms (workspace_id);
create index if not exists idx_voice_rooms_by_channel on public.voice_rooms (channel_id);

create table if not exists public.voice_room_participants (
  id uuid primary key default gen_random_uuid(),
  voice_room_id text,
  user_id text,
  joined_at double precision,
  left_at double precision,
  is_muted boolean,
  is_deafened boolean,
  is_speaking boolean,
  volume double precision
);
drop trigger if exists trg_voice_room_participants_registry on public.voice_room_participants;
create trigger trg_voice_room_participants_registry after insert on public.voice_room_participants for each row execute function public.register_entity();
drop trigger if exists trg_voice_room_participants_unregistry on public.voice_room_participants;
create trigger trg_voice_room_participants_unregistry after delete on public.voice_room_participants for each row execute function public.unregister_entity();
create index if not exists idx_voice_room_participants_by_voice_room on public.voice_room_participants (voice_room_id);
create index if not exists idx_voice_room_participants_by_user on public.voice_room_participants (user_id);

create table if not exists public.meetings (
  id uuid primary key default gen_random_uuid(),
  workspace_id text,
  channel_id text,
  conversation_id text,
  title text,
  description text,
  host_id text,
  scheduled_start double precision,
  scheduled_end double precision,
  actual_start double precision,
  actual_end double precision,
  webrtc_room_name text,
  settings jsonb,
  status text,
  created_at double precision,
  updated_at double precision
);
drop trigger if exists trg_meetings_registry on public.meetings;
create trigger trg_meetings_registry after insert on public.meetings for each row execute function public.register_entity();
drop trigger if exists trg_meetings_unregistry on public.meetings;
create trigger trg_meetings_unregistry after delete on public.meetings for each row execute function public.unregister_entity();
create index if not exists idx_meetings_by_workspace on public.meetings (workspace_id);
create index if not exists idx_meetings_by_host on public.meetings (host_id);
create index if not exists idx_meetings_by_status on public.meetings (status);
create index if not exists idx_meetings_by_webrtc_room on public.meetings (webrtc_room_name);

create table if not exists public.meeting_participants (
  id uuid primary key default gen_random_uuid(),
  meeting_id text,
  user_id text,
  role text,
  joined_at double precision,
  left_at double precision,
  is_muted boolean,
  is_camera_on boolean,
  is_screen_sharing boolean,
  hand_raised boolean,
  hand_raised_at double precision
);
drop trigger if exists trg_meeting_participants_registry on public.meeting_participants;
create trigger trg_meeting_participants_registry after insert on public.meeting_participants for each row execute function public.register_entity();
drop trigger if exists trg_meeting_participants_unregistry on public.meeting_participants;
create trigger trg_meeting_participants_unregistry after delete on public.meeting_participants for each row execute function public.unregister_entity();
create index if not exists idx_meeting_participants_by_meeting on public.meeting_participants (meeting_id);
create index if not exists idx_meeting_participants_by_user on public.meeting_participants (user_id);
create index if not exists idx_meeting_participants_by_meeting_user on public.meeting_participants (meeting_id, user_id);

create table if not exists public.meeting_messages (
  id uuid primary key default gen_random_uuid(),
  meeting_id text,
  user_id text,
  content text,
  type text,
  created_at double precision
);
drop trigger if exists trg_meeting_messages_registry on public.meeting_messages;
create trigger trg_meeting_messages_registry after insert on public.meeting_messages for each row execute function public.register_entity();
drop trigger if exists trg_meeting_messages_unregistry on public.meeting_messages;
create trigger trg_meeting_messages_unregistry after delete on public.meeting_messages for each row execute function public.unregister_entity();
create index if not exists idx_meeting_messages_by_meeting on public.meeting_messages (meeting_id);
create index if not exists idx_meeting_messages_by_meeting_created on public.meeting_messages (meeting_id, created_at);

create table if not exists public.user_presence (
  id uuid primary key default gen_random_uuid(),
  user_id text,
  status text,
  custom_status text,
  custom_status_expires_at double precision,
  last_active_at double precision,
  client_info jsonb
);
drop trigger if exists trg_user_presence_registry on public.user_presence;
create trigger trg_user_presence_registry after insert on public.user_presence for each row execute function public.register_entity();
drop trigger if exists trg_user_presence_unregistry on public.user_presence;
create trigger trg_user_presence_unregistry after delete on public.user_presence for each row execute function public.unregister_entity();
create index if not exists idx_user_presence_by_user on public.user_presence (user_id);
create index if not exists idx_user_presence_by_status on public.user_presence (status);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id text,
  type text,
  title text,
  body text,
  data text,
  read_at double precision,
  created_at double precision
);
drop trigger if exists trg_notifications_registry on public.notifications;
create trigger trg_notifications_registry after insert on public.notifications for each row execute function public.register_entity();
drop trigger if exists trg_notifications_unregistry on public.notifications;
create trigger trg_notifications_unregistry after delete on public.notifications for each row execute function public.unregister_entity();
create index if not exists idx_notifications_by_user on public.notifications (user_id);
create index if not exists idx_notifications_by_user_unread on public.notifications (user_id, read_at);
create index if not exists idx_notifications_by_user_created on public.notifications (user_id, created_at);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id text,
  endpoint text,
  p256dh text,
  auth text,
  user_agent text,
  created_at double precision
);
drop trigger if exists trg_push_subscriptions_registry on public.push_subscriptions;
create trigger trg_push_subscriptions_registry after insert on public.push_subscriptions for each row execute function public.register_entity();
drop trigger if exists trg_push_subscriptions_unregistry on public.push_subscriptions;
create trigger trg_push_subscriptions_unregistry after delete on public.push_subscriptions for each row execute function public.unregister_entity();
create index if not exists idx_push_subscriptions_by_user on public.push_subscriptions (user_id);

create table if not exists public.user_settings (
  id uuid primary key default gen_random_uuid(),
  user_id text,
  theme text,
  notifications jsonb,
  privacy jsonb,
  appearance jsonb,
  devices jsonb,
  keyboard_shortcuts boolean,
  language text,
  timezone text,
  updated_at double precision
);
drop trigger if exists trg_user_settings_registry on public.user_settings;
create trigger trg_user_settings_registry after insert on public.user_settings for each row execute function public.register_entity();
drop trigger if exists trg_user_settings_unregistry on public.user_settings;
create trigger trg_user_settings_unregistry after delete on public.user_settings for each row execute function public.unregister_entity();
create index if not exists idx_user_settings_by_user on public.user_settings (user_id);

create table if not exists public.blocked_users (
  id uuid primary key default gen_random_uuid(),
  blocker_id text,
  blocked_id text,
  created_at double precision
);
drop trigger if exists trg_blocked_users_registry on public.blocked_users;
create trigger trg_blocked_users_registry after insert on public.blocked_users for each row execute function public.register_entity();
drop trigger if exists trg_blocked_users_unregistry on public.blocked_users;
create trigger trg_blocked_users_unregistry after delete on public.blocked_users for each row execute function public.unregister_entity();
create index if not exists idx_blocked_users_by_blocker on public.blocked_users (blocker_id);
create index if not exists idx_blocked_users_by_blocked on public.blocked_users (blocked_id);
create index if not exists idx_blocked_users_by_blocker_blocked on public.blocked_users (blocker_id, blocked_id);

create table if not exists public.user_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id text,
  reported_user_id text,
  reported_message_id text,
  reported_dm_message_id text,
  reason text,
  severity text,
  category text,
  state text,
  resolved_by text,
  resolved_at double precision,
  created_at double precision
);
drop trigger if exists trg_user_reports_registry on public.user_reports;
create trigger trg_user_reports_registry after insert on public.user_reports for each row execute function public.register_entity();
drop trigger if exists trg_user_reports_unregistry on public.user_reports;
create trigger trg_user_reports_unregistry after delete on public.user_reports for each row execute function public.unregister_entity();
create index if not exists idx_user_reports_by_reporter on public.user_reports (reporter_id);
create index if not exists idx_user_reports_by_reported_user on public.user_reports (reported_user_id);
create index if not exists idx_user_reports_by_state on public.user_reports (state);
create index if not exists idx_user_reports_by_severity on public.user_reports (severity);

create table if not exists public.zones (
  id uuid primary key default gen_random_uuid(),
  external_id text,
  owner_key text,
  name text,
  icon text,
  icon_color_class text,
  online_members double precision,
  message_count double precision,
  description text,
  shield_on boolean,
  bitrate text,
  banner_image text,
  voice_allowed_emails jsonb,
  position double precision
);
drop trigger if exists trg_zones_registry on public.zones;
create trigger trg_zones_registry after insert on public.zones for each row execute function public.register_entity();
drop trigger if exists trg_zones_unregistry on public.zones;
create trigger trg_zones_unregistry after delete on public.zones for each row execute function public.unregister_entity();
create index if not exists idx_zones_by_external_id on public.zones (external_id);
create index if not exists idx_zones_by_position on public.zones (position);

create table if not exists public.zone_members (
  id uuid primary key default gen_random_uuid(),
  zone_id text,
  user_id text,
  role text,
  joined_at double precision
);
drop trigger if exists trg_zone_members_registry on public.zone_members;
create trigger trg_zone_members_registry after insert on public.zone_members for each row execute function public.register_entity();
drop trigger if exists trg_zone_members_unregistry on public.zone_members;
create trigger trg_zone_members_unregistry after delete on public.zone_members for each row execute function public.unregister_entity();
create index if not exists idx_zone_members_by_zone on public.zone_members (zone_id);
create index if not exists idx_zone_members_by_zone_user on public.zone_members (zone_id, user_id);
create index if not exists idx_zone_members_by_user on public.zone_members (user_id);

create table if not exists public.zone_invitations (
  id uuid primary key default gen_random_uuid(),
  zone_id text,
  email text,
  code text,
  role text,
  invited_by text,
  max_uses double precision,
  uses double precision,
  expires_at double precision,
  created_at double precision
);
drop trigger if exists trg_zone_invitations_registry on public.zone_invitations;
create trigger trg_zone_invitations_registry after insert on public.zone_invitations for each row execute function public.register_entity();
drop trigger if exists trg_zone_invitations_unregistry on public.zone_invitations;
create trigger trg_zone_invitations_unregistry after delete on public.zone_invitations for each row execute function public.unregister_entity();
create index if not exists idx_zone_invitations_by_zone on public.zone_invitations (zone_id);
create index if not exists idx_zone_invitations_by_code on public.zone_invitations (code);
create index if not exists idx_zone_invitations_by_email on public.zone_invitations (email);

create table if not exists public.zone_messages (
  id uuid primary key default gen_random_uuid(),
  zone_id text,
  channel_id text,
  author_id text,
  content text,
  reply_to text,
  edited_at double precision,
  deleted_at double precision,
  created_at double precision
);
drop trigger if exists trg_zone_messages_registry on public.zone_messages;
create trigger trg_zone_messages_registry after insert on public.zone_messages for each row execute function public.register_entity();
drop trigger if exists trg_zone_messages_unregistry on public.zone_messages;
create trigger trg_zone_messages_unregistry after delete on public.zone_messages for each row execute function public.unregister_entity();
create index if not exists idx_zone_messages_by_zone on public.zone_messages (zone_id);
create index if not exists idx_zone_messages_by_zone_created on public.zone_messages (zone_id, created_at);
create index if not exists idx_zone_messages_by_zone_channel_created on public.zone_messages (zone_id, channel_id, created_at);
create index if not exists idx_zone_messages_by_author on public.zone_messages (author_id);

create table if not exists public.zone_message_reactions (
  id uuid primary key default gen_random_uuid(),
  message_id text,
  user_id text,
  emoji text,
  created_at double precision
);
drop trigger if exists trg_zone_message_reactions_registry on public.zone_message_reactions;
create trigger trg_zone_message_reactions_registry after insert on public.zone_message_reactions for each row execute function public.register_entity();
drop trigger if exists trg_zone_message_reactions_unregistry on public.zone_message_reactions;
create trigger trg_zone_message_reactions_unregistry after delete on public.zone_message_reactions for each row execute function public.unregister_entity();
create index if not exists idx_zone_message_reactions_by_message on public.zone_message_reactions (message_id);
create index if not exists idx_zone_message_reactions_by_message_user_emoji on public.zone_message_reactions (message_id, user_id, emoji);

create table if not exists public.inbox_threads (
  id uuid primary key default gen_random_uuid(),
  external_id text,
  owner_key text,
  participant_owner_keys jsonb,
  kind text,
  title text,
  avatar text,
  initials text,
  ring_class text,
  is_bot boolean,
  bot_icon text,
  tag text,
  tag_style_class text,
  category text,
  dm_user_ids jsonb,
  channel_label text,
  summary text,
  last_message_at double precision,
  unread_count double precision,
  muted boolean,
  members jsonb,
  created_at double precision,
  updated_at double precision
);
drop trigger if exists trg_inbox_threads_registry on public.inbox_threads;
create trigger trg_inbox_threads_registry after insert on public.inbox_threads for each row execute function public.register_entity();
drop trigger if exists trg_inbox_threads_unregistry on public.inbox_threads;
create trigger trg_inbox_threads_unregistry after delete on public.inbox_threads for each row execute function public.unregister_entity();
create index if not exists idx_inbox_threads_by_external_id on public.inbox_threads (external_id);
create index if not exists idx_inbox_threads_by_last_message on public.inbox_threads (last_message_at);

create table if not exists public.inbox_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id text,
  reply_to_message_id text,
  attachment text,
  edited_at double precision,
  deleted_at double precision,
  author_user_id text,
  author_name text,
  author_avatar text,
  author_initials text,
  text text,
  kind text,
  call_kind text,
  call_status text,
  timestamp text,
  created_at double precision
);
drop trigger if exists trg_inbox_messages_registry on public.inbox_messages;
create trigger trg_inbox_messages_registry after insert on public.inbox_messages for each row execute function public.register_entity();
drop trigger if exists trg_inbox_messages_unregistry on public.inbox_messages;
create trigger trg_inbox_messages_unregistry after delete on public.inbox_messages for each row execute function public.unregister_entity();
create index if not exists idx_inbox_messages_by_thread_created on public.inbox_messages (thread_id, created_at);

create table if not exists public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  external_id text,
  owner_key text,
  zone_id text,
  channel_id text,
  author_name text,
  author_avatar text,
  author_initials text,
  author_ring_class text,
  is_app boolean,
  app_icon text,
  text text,
  inline_icon text,
  inline_icon_color_class text,
  inline_suffix text,
  timestamp text,
  reactions jsonb,
  meeting_card jsonb,
  attachment_image text,
  created_at double precision
);
drop trigger if exists trg_chat_messages_registry on public.chat_messages;
create trigger trg_chat_messages_registry after insert on public.chat_messages for each row execute function public.register_entity();
drop trigger if exists trg_chat_messages_unregistry on public.chat_messages;
create trigger trg_chat_messages_unregistry after delete on public.chat_messages for each row execute function public.unregister_entity();
create index if not exists idx_chat_messages_by_zone_channel on public.chat_messages (zone_id, channel_id);
create index if not exists idx_chat_messages_by_created on public.chat_messages (created_at);
create index if not exists idx_chat_messages_by_external_id on public.chat_messages (external_id);

create table if not exists public.crews (
  id uuid primary key default gen_random_uuid(),
  external_id text,
  owner_key text,
  name text,
  category text,
  members double precision,
  online double precision,
  image text,
  joined boolean,
  description text,
  featured boolean,
  managed boolean,
  owner_id text,
  visibility text,
  max_members double precision,
  allow_member_invites boolean,
  is_default boolean,
  created_at double precision,
  updated_at double precision
);
drop trigger if exists trg_crews_registry on public.crews;
create trigger trg_crews_registry after insert on public.crews for each row execute function public.register_entity();
drop trigger if exists trg_crews_unregistry on public.crews;
create trigger trg_crews_unregistry after delete on public.crews for each row execute function public.unregister_entity();
create index if not exists idx_crews_by_external_id on public.crews (external_id);

create table if not exists public.crew_members (
  id uuid primary key default gen_random_uuid(),
  crew_external_id text,
  user_id text,
  name text,
  email text,
  avatar text,
  initials text,
  role text,
  membership_status text,
  joined_at double precision,
  left_at double precision
);
drop trigger if exists trg_crew_members_registry on public.crew_members;
create trigger trg_crew_members_registry after insert on public.crew_members for each row execute function public.register_entity();
drop trigger if exists trg_crew_members_unregistry on public.crew_members;
create trigger trg_crew_members_unregistry after delete on public.crew_members for each row execute function public.unregister_entity();
create index if not exists idx_crew_members_by_crew on public.crew_members (crew_external_id);
create index if not exists idx_crew_members_by_crew_user on public.crew_members (crew_external_id, user_id);
create index if not exists idx_crew_members_by_user on public.crew_members (user_id);

create table if not exists public.crew_invitations (
  id uuid primary key default gen_random_uuid(),
  crew_external_id text,
  inviter_id text,
  invitee_id text,
  invite_code text,
  status text,
  expires_at double precision,
  created_at double precision,
  updated_at double precision
);
drop trigger if exists trg_crew_invitations_registry on public.crew_invitations;
create trigger trg_crew_invitations_registry after insert on public.crew_invitations for each row execute function public.register_entity();
drop trigger if exists trg_crew_invitations_unregistry on public.crew_invitations;
create trigger trg_crew_invitations_unregistry after delete on public.crew_invitations for each row execute function public.unregister_entity();
create index if not exists idx_crew_invitations_by_crew on public.crew_invitations (crew_external_id);
create index if not exists idx_crew_invitations_by_invitee on public.crew_invitations (invitee_id);
create index if not exists idx_crew_invitations_by_code on public.crew_invitations (invite_code);
create index if not exists idx_crew_invitations_by_crew_invitee on public.crew_invitations (crew_external_id, invitee_id);

create table if not exists public.crew_channels (
  id uuid primary key default gen_random_uuid(),
  crew_external_id text,
  name text,
  type text,
  created_by text,
  created_by_name text,
  created_at double precision
);
drop trigger if exists trg_crew_channels_registry on public.crew_channels;
create trigger trg_crew_channels_registry after insert on public.crew_channels for each row execute function public.register_entity();
drop trigger if exists trg_crew_channels_unregistry on public.crew_channels;
create trigger trg_crew_channels_unregistry after delete on public.crew_channels for each row execute function public.unregister_entity();
create index if not exists idx_crew_channels_by_crew on public.crew_channels (crew_external_id);

create table if not exists public.crew_channel_messages (
  id uuid primary key default gen_random_uuid(),
  crew_external_id text,
  channel_id text,
  author_id text,
  author_name text,
  author_avatar text,
  text text,
  created_at double precision
);
drop trigger if exists trg_crew_channel_messages_registry on public.crew_channel_messages;
create trigger trg_crew_channel_messages_registry after insert on public.crew_channel_messages for each row execute function public.register_entity();
drop trigger if exists trg_crew_channel_messages_unregistry on public.crew_channel_messages;
create trigger trg_crew_channel_messages_unregistry after delete on public.crew_channel_messages for each row execute function public.unregister_entity();
create index if not exists idx_crew_channel_messages_by_crew on public.crew_channel_messages (crew_external_id);
create index if not exists idx_crew_channel_messages_by_channel_created on public.crew_channel_messages (channel_id, created_at);

create table if not exists public.crew_presence_sessions (
  id uuid primary key default gen_random_uuid(),
  crew_external_id text,
  user_id text,
  session_id text,
  last_heartbeat_at double precision,
  connected_at double precision
);
drop trigger if exists trg_crew_presence_sessions_registry on public.crew_presence_sessions;
create trigger trg_crew_presence_sessions_registry after insert on public.crew_presence_sessions for each row execute function public.register_entity();
drop trigger if exists trg_crew_presence_sessions_unregistry on public.crew_presence_sessions;
create trigger trg_crew_presence_sessions_unregistry after delete on public.crew_presence_sessions for each row execute function public.unregister_entity();
create index if not exists idx_crew_presence_sessions_by_crew on public.crew_presence_sessions (crew_external_id);
create index if not exists idx_crew_presence_sessions_by_user on public.crew_presence_sessions (user_id);
create index if not exists idx_crew_presence_sessions_by_crew_user_session on public.crew_presence_sessions (crew_external_id, user_id, session_id);

create table if not exists public.crew_rate_limits (
  id uuid primary key default gen_random_uuid(),
  user_id text,
  action text,
  created_at double precision
);
drop trigger if exists trg_crew_rate_limits_registry on public.crew_rate_limits;
create trigger trg_crew_rate_limits_registry after insert on public.crew_rate_limits for each row execute function public.register_entity();
drop trigger if exists trg_crew_rate_limits_unregistry on public.crew_rate_limits;
create trigger trg_crew_rate_limits_unregistry after delete on public.crew_rate_limits for each row execute function public.unregister_entity();
create index if not exists idx_crew_rate_limits_by_user_action_created on public.crew_rate_limits (user_id, action, created_at);

create table if not exists public.party_rooms (
  id uuid primary key default gen_random_uuid(),
  external_id text,
  name text,
  description text,
  visibility text,
  max_participants double precision,
  status text,
  host_user_id text,
  host_name text,
  host_email text,
  host_avatar text,
  created_at double precision,
  updated_at double precision,
  ended_at double precision,
  ended_by text
);
drop trigger if exists trg_party_rooms_registry on public.party_rooms;
create trigger trg_party_rooms_registry after insert on public.party_rooms for each row execute function public.register_entity();
drop trigger if exists trg_party_rooms_unregistry on public.party_rooms;
create trigger trg_party_rooms_unregistry after delete on public.party_rooms for each row execute function public.unregister_entity();
create index if not exists idx_party_rooms_by_external_id on public.party_rooms (external_id);
create index if not exists idx_party_rooms_by_status on public.party_rooms (status);
create index if not exists idx_party_rooms_by_host on public.party_rooms (host_user_id);

create table if not exists public.party_members (
  id uuid primary key default gen_random_uuid(),
  party_external_id text,
  user_id text,
  name text,
  email text,
  avatar text,
  initials text,
  role text,
  membership_status text,
  joined_at double precision,
  left_at double precision,
  last_seen_at double precision
);
drop trigger if exists trg_party_members_registry on public.party_members;
create trigger trg_party_members_registry after insert on public.party_members for each row execute function public.register_entity();
drop trigger if exists trg_party_members_unregistry on public.party_members;
create trigger trg_party_members_unregistry after delete on public.party_members for each row execute function public.unregister_entity();
create index if not exists idx_party_members_by_party on public.party_members (party_external_id);
create index if not exists idx_party_members_by_party_user on public.party_members (party_external_id, user_id);
create index if not exists idx_party_members_by_user on public.party_members (user_id);

create table if not exists public.party_invitations (
  id uuid primary key default gen_random_uuid(),
  party_external_id text,
  inviter_id text,
  invitee_id text,
  invite_code text,
  status text,
  expires_at double precision,
  created_at double precision,
  updated_at double precision
);
drop trigger if exists trg_party_invitations_registry on public.party_invitations;
create trigger trg_party_invitations_registry after insert on public.party_invitations for each row execute function public.register_entity();
drop trigger if exists trg_party_invitations_unregistry on public.party_invitations;
create trigger trg_party_invitations_unregistry after delete on public.party_invitations for each row execute function public.unregister_entity();
create index if not exists idx_party_invitations_by_party on public.party_invitations (party_external_id);
create index if not exists idx_party_invitations_by_invitee on public.party_invitations (invitee_id);
create index if not exists idx_party_invitations_by_code on public.party_invitations (invite_code);
create index if not exists idx_party_invitations_by_party_invitee on public.party_invitations (party_external_id, invitee_id);

create table if not exists public.party_messages (
  id uuid primary key default gen_random_uuid(),
  party_external_id text,
  author_user_id text,
  author_name text,
  author_avatar text,
  author_initials text,
  text text,
  created_at double precision,
  edited_at double precision,
  deleted_at double precision
);
drop trigger if exists trg_party_messages_registry on public.party_messages;
create trigger trg_party_messages_registry after insert on public.party_messages for each row execute function public.register_entity();
drop trigger if exists trg_party_messages_unregistry on public.party_messages;
create trigger trg_party_messages_unregistry after delete on public.party_messages for each row execute function public.unregister_entity();
create index if not exists idx_party_messages_by_party_created on public.party_messages (party_external_id, created_at);

create table if not exists public.party_rate_limits (
  id uuid primary key default gen_random_uuid(),
  user_id text,
  action text,
  created_at double precision
);
drop trigger if exists trg_party_rate_limits_registry on public.party_rate_limits;
create trigger trg_party_rate_limits_registry after insert on public.party_rate_limits for each row execute function public.register_entity();
drop trigger if exists trg_party_rate_limits_unregistry on public.party_rate_limits;
create trigger trg_party_rate_limits_unregistry after delete on public.party_rate_limits for each row execute function public.unregister_entity();
create index if not exists idx_party_rate_limits_by_user_action_created on public.party_rate_limits (user_id, action, created_at);

create table if not exists public.study_files (
  id uuid primary key default gen_random_uuid(),
  zone_slug text,
  uploader_email text,
  uploader_name text,
  uploader_avatar text,
  storage_id text,
  sha256 text,
  file_name text,
  content_type text,
  size double precision,
  category text,
  text_status text,
  created_at double precision
);
drop trigger if exists trg_study_files_registry on public.study_files;
create trigger trg_study_files_registry after insert on public.study_files for each row execute function public.register_entity();
drop trigger if exists trg_study_files_unregistry on public.study_files;
create trigger trg_study_files_unregistry after delete on public.study_files for each row execute function public.unregister_entity();
create index if not exists idx_study_files_by_zone_created on public.study_files (zone_slug, created_at);
create index if not exists idx_study_files_by_uploader on public.study_files (uploader_email);

create table if not exists public.study_file_chunks (
  id uuid primary key default gen_random_uuid(),
  file_id text,
  chunk_index double precision,
  text text,
  page double precision
);
drop trigger if exists trg_study_file_chunks_registry on public.study_file_chunks;
create trigger trg_study_file_chunks_registry after insert on public.study_file_chunks for each row execute function public.register_entity();
drop trigger if exists trg_study_file_chunks_unregistry on public.study_file_chunks;
create trigger trg_study_file_chunks_unregistry after delete on public.study_file_chunks for each row execute function public.unregister_entity();
create index if not exists idx_study_file_chunks_by_file on public.study_file_chunks (file_id, chunk_index);

create table if not exists public.study_conversations (
  id uuid primary key default gen_random_uuid(),
  owner_email text,
  zone_slug text,
  title text,
  created_at double precision,
  updated_at double precision
);
drop trigger if exists trg_study_conversations_registry on public.study_conversations;
create trigger trg_study_conversations_registry after insert on public.study_conversations for each row execute function public.register_entity();
drop trigger if exists trg_study_conversations_unregistry on public.study_conversations;
create trigger trg_study_conversations_unregistry after delete on public.study_conversations for each row execute function public.unregister_entity();
create index if not exists idx_study_conversations_by_owner_updated on public.study_conversations (owner_email, updated_at);

create table if not exists public.study_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id text,
  role text,
  content text,
  citations text,
  created_at double precision
);
drop trigger if exists trg_study_messages_registry on public.study_messages;
create trigger trg_study_messages_registry after insert on public.study_messages for each row execute function public.register_entity();
drop trigger if exists trg_study_messages_unregistry on public.study_messages;
create trigger trg_study_messages_unregistry after delete on public.study_messages for each row execute function public.unregister_entity();
create index if not exists idx_study_messages_by_conversation_created on public.study_messages (conversation_id, created_at);

create table if not exists public.study_ai_usage (
  id uuid primary key default gen_random_uuid(),
  owner_email text,
  kind text,
  created_at double precision
);
drop trigger if exists trg_study_ai_usage_registry on public.study_ai_usage;
create trigger trg_study_ai_usage_registry after insert on public.study_ai_usage for each row execute function public.register_entity();
drop trigger if exists trg_study_ai_usage_unregistry on public.study_ai_usage;
create trigger trg_study_ai_usage_unregistry after delete on public.study_ai_usage for each row execute function public.unregister_entity();
create index if not exists idx_study_ai_usage_by_owner_kind_created on public.study_ai_usage (owner_email, kind, created_at);

create table if not exists public.study_quizzes (
  id uuid primary key default gen_random_uuid(),
  owner_email text,
  title text,
  source text,
  difficulty text,
  questions jsonb,
  created_at double precision
);
drop trigger if exists trg_study_quizzes_registry on public.study_quizzes;
create trigger trg_study_quizzes_registry after insert on public.study_quizzes for each row execute function public.register_entity();
drop trigger if exists trg_study_quizzes_unregistry on public.study_quizzes;
create trigger trg_study_quizzes_unregistry after delete on public.study_quizzes for each row execute function public.unregister_entity();
create index if not exists idx_study_quizzes_by_owner_created on public.study_quizzes (owner_email, created_at);

create table if not exists public.study_quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id text,
  owner_email text,
  score double precision,
  total double precision,
  answers jsonb,
  created_at double precision
);
drop trigger if exists trg_study_quiz_attempts_registry on public.study_quiz_attempts;
create trigger trg_study_quiz_attempts_registry after insert on public.study_quiz_attempts for each row execute function public.register_entity();
drop trigger if exists trg_study_quiz_attempts_unregistry on public.study_quiz_attempts;
create trigger trg_study_quiz_attempts_unregistry after delete on public.study_quiz_attempts for each row execute function public.unregister_entity();
create index if not exists idx_study_quiz_attempts_by_owner_created on public.study_quiz_attempts (owner_email, created_at);
create index if not exists idx_study_quiz_attempts_by_quiz on public.study_quiz_attempts (quiz_id);

create table if not exists public.study_goals (
  id uuid primary key default gen_random_uuid(),
  owner_email text,
  subject text,
  topic text,
  deadline double precision,
  created_at double precision
);
drop trigger if exists trg_study_goals_registry on public.study_goals;
create trigger trg_study_goals_registry after insert on public.study_goals for each row execute function public.register_entity();
drop trigger if exists trg_study_goals_unregistry on public.study_goals;
create trigger trg_study_goals_unregistry after delete on public.study_goals for each row execute function public.unregister_entity();
create index if not exists idx_study_goals_by_owner_created on public.study_goals (owner_email, created_at);

create table if not exists public.study_tasks (
  id uuid primary key default gen_random_uuid(),
  goal_id text,
  owner_email text,
  title text,
  kind text,
  due_at double precision,
  completed boolean,
  completed_at double precision,
  created_at double precision
);
drop trigger if exists trg_study_tasks_registry on public.study_tasks;
create trigger trg_study_tasks_registry after insert on public.study_tasks for each row execute function public.register_entity();
drop trigger if exists trg_study_tasks_unregistry on public.study_tasks;
create trigger trg_study_tasks_unregistry after delete on public.study_tasks for each row execute function public.unregister_entity();
create index if not exists idx_study_tasks_by_goal on public.study_tasks (goal_id);
create index if not exists idx_study_tasks_by_owner_completed on public.study_tasks (owner_email, completed);

create table if not exists public.call_participants (
  id uuid primary key default gen_random_uuid(),
  call_room_id text,
  name text,
  email text,
  avatar text,
  initials text,
  role text,
  status text,
  is_muted boolean,
  is_camera_on boolean,
  is_screen_sharing boolean,
  joined_at double precision,
  left_at double precision,
  missed_at double precision,
  last_seen_at double precision
);
drop trigger if exists trg_call_participants_registry on public.call_participants;
create trigger trg_call_participants_registry after insert on public.call_participants for each row execute function public.register_entity();
drop trigger if exists trg_call_participants_unregistry on public.call_participants;
create trigger trg_call_participants_unregistry after delete on public.call_participants for each row execute function public.unregister_entity();
create index if not exists idx_call_participants_by_call on public.call_participants (call_room_id);
create index if not exists idx_call_participants_by_call_name on public.call_participants (call_room_id, name);
create index if not exists idx_call_participants_by_email on public.call_participants (email);

create table if not exists public.call_messages (
  id uuid primary key default gen_random_uuid(),
  call_room_id text,
  author_name text,
  author_avatar text,
  text text,
  created_at double precision
);
drop trigger if exists trg_call_messages_registry on public.call_messages;
create trigger trg_call_messages_registry after insert on public.call_messages for each row execute function public.register_entity();
drop trigger if exists trg_call_messages_unregistry on public.call_messages;
create trigger trg_call_messages_unregistry after delete on public.call_messages for each row execute function public.unregister_entity();
create index if not exists idx_call_messages_by_call_created on public.call_messages (call_room_id, created_at);

create table if not exists public.voice_channel_presence (
  id uuid primary key default gen_random_uuid(),
  zone_external_id text,
  name text,
  email text,
  avatar text,
  status text,
  is_muted boolean,
  is_deafened boolean,
  is_camera_on boolean,
  is_screen_sharing boolean,
  call_client_key text,
  updated_at double precision
);
drop trigger if exists trg_voice_channel_presence_registry on public.voice_channel_presence;
create trigger trg_voice_channel_presence_registry after insert on public.voice_channel_presence for each row execute function public.register_entity();
drop trigger if exists trg_voice_channel_presence_unregistry on public.voice_channel_presence;
create trigger trg_voice_channel_presence_unregistry after delete on public.voice_channel_presence for each row execute function public.unregister_entity();
create index if not exists idx_voice_channel_presence_by_zone on public.voice_channel_presence (zone_external_id);

create table if not exists public.watch_parties (
  id uuid primary key default gen_random_uuid(),
  client_key text,
  call_room_id text,
  host_email text,
  host_name text,
  controllers jsonb,
  source_url text,
  embed_url text,
  source_kind text,
  source_title text,
  is_playing boolean,
  position_seconds double precision,
  playback_rate double precision,
  status text,
  updated_by_email text,
  updated_at double precision,
  ended_at double precision
);
drop trigger if exists trg_watch_parties_registry on public.watch_parties;
create trigger trg_watch_parties_registry after insert on public.watch_parties for each row execute function public.register_entity();
drop trigger if exists trg_watch_parties_unregistry on public.watch_parties;
create trigger trg_watch_parties_unregistry after delete on public.watch_parties for each row execute function public.unregister_entity();
create index if not exists idx_watch_parties_by_client_key on public.watch_parties (client_key);

create table if not exists public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id text,
  email text,
  code text,
  role text,
  invited_by text,
  max_uses double precision,
  uses double precision,
  expires_at double precision,
  created_at double precision
);
drop trigger if exists trg_workspace_invitations_registry on public.workspace_invitations;
create trigger trg_workspace_invitations_registry after insert on public.workspace_invitations for each row execute function public.register_entity();
drop trigger if exists trg_workspace_invitations_unregistry on public.workspace_invitations;
create trigger trg_workspace_invitations_unregistry after delete on public.workspace_invitations for each row execute function public.unregister_entity();
create index if not exists idx_workspace_invitations_by_workspace on public.workspace_invitations (workspace_id);
create index if not exists idx_workspace_invitations_by_code on public.workspace_invitations (code);
create index if not exists idx_workspace_invitations_by_email on public.workspace_invitations (email);

create table if not exists public.music_likes (
  id uuid primary key default gen_random_uuid(),
  owner_key text,
  track_id text,
  title text,
  artist text,
  artist_id text,
  album text,
  album_id text,
  cover_image text,
  duration_sec double precision,
  vibe text,
  stream_url text,
  non_commercial boolean,
  license_ccurl text,
  created_at double precision
);
drop trigger if exists trg_music_likes_registry on public.music_likes;
create trigger trg_music_likes_registry after insert on public.music_likes for each row execute function public.register_entity();
drop trigger if exists trg_music_likes_unregistry on public.music_likes;
create trigger trg_music_likes_unregistry after delete on public.music_likes for each row execute function public.unregister_entity();
create index if not exists idx_music_likes_by_owner on public.music_likes (owner_key);
create index if not exists idx_music_likes_by_owner_track on public.music_likes (owner_key, id);

create table if not exists public.music_playlists (
  id uuid primary key default gen_random_uuid(),
  owner_key text,
  name text,
  description text,
  created_at double precision,
  updated_at double precision
);
drop trigger if exists trg_music_playlists_registry on public.music_playlists;
create trigger trg_music_playlists_registry after insert on public.music_playlists for each row execute function public.register_entity();
drop trigger if exists trg_music_playlists_unregistry on public.music_playlists;
create trigger trg_music_playlists_unregistry after delete on public.music_playlists for each row execute function public.unregister_entity();
create index if not exists idx_music_playlists_by_owner on public.music_playlists (owner_key);

create table if not exists public.music_playlist_tracks (
  id uuid primary key default gen_random_uuid(),
  owner_key text,
  playlist_id text,
  track_id text,
  title text,
  artist text,
  artist_id text,
  album text,
  album_id text,
  cover_image text,
  duration_sec double precision,
  vibe text,
  stream_url text,
  non_commercial boolean,
  license_ccurl text,
  position double precision,
  added_at double precision
);
drop trigger if exists trg_music_playlist_tracks_registry on public.music_playlist_tracks;
create trigger trg_music_playlist_tracks_registry after insert on public.music_playlist_tracks for each row execute function public.register_entity();
drop trigger if exists trg_music_playlist_tracks_unregistry on public.music_playlist_tracks;
create trigger trg_music_playlist_tracks_unregistry after delete on public.music_playlist_tracks for each row execute function public.unregister_entity();
create index if not exists idx_music_playlist_tracks_by_playlist on public.music_playlist_tracks (playlist_id);
create index if not exists idx_music_playlist_tracks_by_playlist_position on public.music_playlist_tracks (playlist_id, position);
create index if not exists idx_music_playlist_tracks_by_owner on public.music_playlist_tracks (owner_key);

create table if not exists public.music_recently_played (
  id uuid primary key default gen_random_uuid(),
  owner_key text,
  track_id text,
  played_at double precision
);
drop trigger if exists trg_music_recently_played_registry on public.music_recently_played;
create trigger trg_music_recently_played_registry after insert on public.music_recently_played for each row execute function public.register_entity();
drop trigger if exists trg_music_recently_played_unregistry on public.music_recently_played;
create trigger trg_music_recently_played_unregistry after delete on public.music_recently_played for each row execute function public.unregister_entity();
create index if not exists idx_music_recently_played_by_owner on public.music_recently_played (owner_key);

create table if not exists public.music_followed_artists (
  id uuid primary key default gen_random_uuid(),
  owner_key text,
  artist_id text,
  artist_name text,
  updated_at double precision
);
drop trigger if exists trg_music_followed_artists_registry on public.music_followed_artists;
create trigger trg_music_followed_artists_registry after insert on public.music_followed_artists for each row execute function public.register_entity();
drop trigger if exists trg_music_followed_artists_unregistry on public.music_followed_artists;
create trigger trg_music_followed_artists_unregistry after delete on public.music_followed_artists for each row execute function public.unregister_entity();
create index if not exists idx_music_followed_artists_by_owner on public.music_followed_artists (owner_key);
create index if not exists idx_music_followed_artists_by_artist on public.music_followed_artists (artist_id);

create table if not exists public.music_saved_albums (
  id uuid primary key default gen_random_uuid(),
  owner_key text,
  album_id text,
  album_name text,
  artist_name text,
  updated_at double precision
);
drop trigger if exists trg_music_saved_albums_registry on public.music_saved_albums;
create trigger trg_music_saved_albums_registry after insert on public.music_saved_albums for each row execute function public.register_entity();
drop trigger if exists trg_music_saved_albums_unregistry on public.music_saved_albums;
create trigger trg_music_saved_albums_unregistry after delete on public.music_saved_albums for each row execute function public.unregister_entity();
create index if not exists idx_music_saved_albums_by_owner on public.music_saved_albums (owner_key);
create index if not exists idx_music_saved_albums_by_album on public.music_saved_albums (album_id);

create table if not exists public.music_playback_state (
  id uuid primary key default gen_random_uuid(),
  owner_key text,
  current_track_id text,
  current_time_sec double precision,
  updated_at double precision
);
drop trigger if exists trg_music_playback_state_registry on public.music_playback_state;
create trigger trg_music_playback_state_registry after insert on public.music_playback_state for each row execute function public.register_entity();
drop trigger if exists trg_music_playback_state_unregistry on public.music_playback_state;
create trigger trg_music_playback_state_unregistry after delete on public.music_playback_state for each row execute function public.unregister_entity();
create index if not exists idx_music_playback_state_by_owner on public.music_playback_state (owner_key);

create table if not exists public.music_discovery_cache (
  id uuid primary key default gen_random_uuid(),
  key text,
  payload text,
  generated_at double precision,
  expires_at double precision
);
drop trigger if exists trg_music_discovery_cache_registry on public.music_discovery_cache;
create trigger trg_music_discovery_cache_registry after insert on public.music_discovery_cache for each row execute function public.register_entity();
drop trigger if exists trg_music_discovery_cache_unregistry on public.music_discovery_cache;
create trigger trg_music_discovery_cache_unregistry after delete on public.music_discovery_cache for each row execute function public.unregister_entity();
create index if not exists idx_music_discovery_cache_by_key on public.music_discovery_cache (key);

-- Unique constraints matching Convex `.unique()` lookups
create unique index if not exists uq_users_clerk_id on public.users (clerk_id) where clerk_id is not null;
create unique index if not exists uq_users_username_lower on public.users (username_lower) where username_lower is not null;
create unique index if not exists uq_users_email_normalized on public.users (email_normalized) where email_normalized is not null;
create unique index if not exists uq_call_rooms_client_key on public.call_rooms (client_key);
create unique index if not exists uq_inbox_threads_external_id on public.inbox_threads (external_id);
create unique index if not exists uq_watch_parties_client_key on public.watch_parties (client_key);
create unique index if not exists uq_zone_members_zone_user on public.zone_members (zone_id, user_id);
create unique index if not exists uq_crew_members_crew_user on public.crew_members (crew_external_id, user_id);
create unique index if not exists uq_crew_channels_crew_name on public.crew_channels (crew_external_id, name);
create unique index if not exists uq_crew_presence_crew_user_session on public.crew_presence_sessions (crew_external_id, user_id, session_id);
create unique index if not exists uq_party_members_party_user on public.party_members (party_external_id, user_id);
create unique index if not exists uq_music_likes_owner_track on public.music_likes (owner_key, track_id);

;
