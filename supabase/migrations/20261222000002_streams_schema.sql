-- WryxHub Streams & Replays schema.
-- Isolated from Party tables (call_rooms/call_participants/call_signals) -- no
-- Party code or table is touched by streams. A separate Realtime clientKey
-- scope `stream-<external_id>` carries WebRTC signaling.
--
-- All writes go through the `api` Edge Function (service role). Clients get
-- SELECT-only RLS; Realtime pushes stream_rooms/stream_signals/stream_clips
-- changes to subscribers.

-- ---------------------------------------------------------------------------
-- stream_rooms — one row per live broadcast.
-- ---------------------------------------------------------------------------
create table if not exists public.stream_rooms (
  id uuid primary key default gen_random_uuid(),
  external_id text,
  title text,
  description text,
  category text,
  status text,                 -- 'live' | 'paused' | 'ended'
  started_by text,             -- Clerk sub (app_clerk_sub)
  started_by_name text,
  started_by_email text,
  started_at double precision, -- ms epoch
  ended_at double precision,   -- ms epoch
  viewer_count double precision,
  max_viewers double precision,-- default 20
  thumbnail_url text,
  client_key text,             -- 'stream-<external_id>' scope
  webrtc_room_name text,
  recording_enabled boolean,
  recording_peer_id text,      -- dedicated recording peer (not a viewer slot)
  created_at double precision,
  updated_at double precision
);
drop trigger if exists trg_stream_rooms_registry on public.stream_rooms;
create trigger trg_stream_rooms_registry after insert on public.stream_rooms for each row execute function public.register_entity();
drop trigger if exists trg_stream_rooms_unregistry on public.stream_rooms;
create trigger trg_stream_rooms_unregistry after delete on public.stream_rooms for each row execute function public.unregister_entity();
create index if not exists idx_stream_rooms_by_external_id on public.stream_rooms (external_id);
create index if not exists idx_stream_rooms_by_status on public.stream_rooms (status);
create index if not exists idx_stream_rooms_by_started_by on public.stream_rooms (started_by);

-- ---------------------------------------------------------------------------
-- stream_viewers — atomic slot reservations (max 20 joined per stream).
-- unique(stream_id, viewer_user_id) prevents double-count on reconnect.
-- ---------------------------------------------------------------------------
create table if not exists public.stream_viewers (
  id uuid primary key default gen_random_uuid(),
  stream_id text,              -- references stream_rooms.external_id
  viewer_user_id text,         -- Clerk sub
  viewer_name text,
  viewer_email text,
  status text,                 -- 'joined' | 'left'
  joined_at double precision,  -- ms epoch
  left_at double precision,    -- ms epoch
  client_key text
);
drop trigger if exists trg_stream_viewers_registry on public.stream_viewers;
create trigger trg_stream_viewers_registry after insert on public.stream_viewers for each row execute function public.register_entity();
drop trigger if exists trg_stream_viewers_unregistry on public.stream_viewers;
create trigger trg_stream_viewers_unregistry after delete on public.stream_viewers for each row execute function public.unregister_entity();
create index if not exists idx_stream_viewers_by_stream on public.stream_viewers (stream_id);
create index if not exists idx_stream_viewers_by_stream_status on public.stream_viewers (stream_id, status);
create index if not exists idx_stream_viewers_by_stream_viewer on public.stream_viewers (stream_id, viewer_user_id);

-- ---------------------------------------------------------------------------
-- stream_signals — SDP/ICE signaling addressed to viewer row ids.
-- payload is JSON text (SDP/ICE objects).
-- ---------------------------------------------------------------------------
create table if not exists public.stream_signals (
  id uuid primary key default gen_random_uuid(),
  stream_id text,
  sender_id text,
  sender_name text,
  receiver_id text,            -- viewer id or null for broadcast signals
  type text,                   -- 'offer' | 'answer' | 'ice-candidate' | 'hangup' | 'media-update'
  payload text,
  created_at double precision, -- ms epoch
  processed_at double precision
);
drop trigger if exists trg_stream_signals_registry on public.stream_signals;
create trigger trg_stream_signals_registry after insert on public.stream_signals for each row execute function public.register_entity();
drop trigger if exists trg_stream_signals_unregistry on public.stream_signals;
create trigger trg_stream_signals_unregistry after delete on public.stream_signals for each row execute function public.unregister_entity();
create index if not exists idx_stream_signals_by_stream_receiver on public.stream_signals (stream_id, receiver_id, created_at);
create index if not exists idx_stream_signals_by_stream_sender on public.stream_signals (stream_id, sender_id, created_at);
create index if not exists idx_stream_signals_by_stream_created on public.stream_signals (stream_id, created_at);

-- ---------------------------------------------------------------------------
-- stream_clips — viewer-created clips (last 15s/30s/60s/custom range).
-- states: Queued | Processing | Uploading | Published | Failed.
-- Media lives in Backblaze B2; only URLs + metadata stored here.
-- ---------------------------------------------------------------------------
create table if not exists public.stream_clips (
  id uuid primary key default gen_random_uuid(),
  stream_id text,
  clip_id text,
  title text,
  description text,
  start_offset_sec double precision,
  end_offset_sec double precision,
  duration_sec double precision,
  state text,                  -- 'Queued' | 'Processing' | 'Uploading' | 'Published' | 'Failed'
  video_url text,              -- B2 URL
  thumbnail_url text,          -- B2 URL
  created_by text,             -- Clerk sub
  created_by_name text,
  created_at double precision, -- ms epoch
  updated_at double precision
);
drop trigger if exists trg_stream_clips_registry on public.stream_clips;
create trigger trg_stream_clips_registry after insert on public.stream_clips for each row execute function public.register_entity();
drop trigger if exists trg_stream_clips_unregistry on public.stream_clips;
create trigger trg_stream_clips_unregistry after delete on public.stream_clips for each row execute function public.unregister_entity();
create index if not exists idx_stream_clips_by_stream on public.stream_clips (stream_id);
create index if not exists idx_stream_clips_by_state on public.stream_clips (state);
create index if not exists idx_stream_clips_by_creator on public.stream_clips (created_by);

-- ---------------------------------------------------------------------------
-- stream_recordings — dedicated recording peer output (not a viewer slot).
-- AV sync, timestamped segments, rolling 5-min DVR buffer, cleanup.
-- ---------------------------------------------------------------------------
create table if not exists public.stream_recordings (
  id uuid primary key default gen_random_uuid(),
  stream_id text,
  recording_id text,
  state text,                  -- 'Recording' | 'Processing' | 'Uploading' | 'Published' | 'Failed'
  segment_index double precision,
  segment_start_sec double precision,
  segment_end_sec double precision,
  video_url text,              -- B2 URL
  duration_sec double precision,
  created_by text,             -- Clerk sub (streamer)
  created_at double precision, -- ms epoch
  updated_at double precision
);
drop trigger if exists trg_stream_recordings_registry on public.stream_recordings;
create trigger trg_stream_recordings_registry after insert on public.stream_recordings for each row execute function public.register_entity();
drop trigger if exists trg_stream_recordings_unregistry on public.stream_recordings;
create trigger trg_stream_recordings_unregistry after delete on public.stream_recordings for each row execute function public.unregister_entity();
create index if not exists idx_stream_recordings_by_stream on public.stream_recordings (stream_id);
create index if not exists idx_stream_recordings_by_state on public.stream_recordings (state);

-- ---------------------------------------------------------------------------
-- stream_rate_limits — per-user per-action rate limiting (mirrors
-- party_rate_limits / crew_rate_limits).
-- ---------------------------------------------------------------------------
create table if not exists public.stream_rate_limits (
  id uuid primary key default gen_random_uuid(),
  user_id text,                -- Clerk sub
  action text,                 -- 'create_stream' | 'join_stream' | 'create_clip' | ...
  created_at double precision  -- ms epoch
);
drop trigger if exists trg_stream_rate_limits_registry on public.stream_rate_limits;
create trigger trg_stream_rate_limits_registry after insert on public.stream_rate_limits for each row execute function public.register_entity();
drop trigger if exists trg_stream_rate_limits_unregistry on public.stream_rate_limits;
create trigger trg_stream_rate_limits_unregistry after delete on public.stream_rate_limits for each row execute function public.unregister_entity();
create index if not exists idx_stream_rate_limits_by_user_action_created on public.stream_rate_limits (user_id, action, created_at);

-- ---------------------------------------------------------------------------
-- Unique constraints matching Convex `.unique()` lookups.
-- ---------------------------------------------------------------------------
create unique index if not exists uq_stream_rooms_external_id on public.stream_rooms (external_id);
create unique index if not exists uq_stream_viewers_stream_viewer on public.stream_viewers (stream_id, viewer_user_id);
create unique index if not exists uq_stream_clips_clip_id on public.stream_clips (clip_id);
create unique index if not exists uq_stream_recordings_recording_id on public.stream_recordings (recording_id);

;
