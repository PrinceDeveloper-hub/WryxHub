// Generated table map used by the Edge Function Postgres document adapter.
export const SCHEMA = {
  users: {
    table: 'users',
    columns: {"email":"email","name":"name","image":"image","clerkId":"clerk_id","authId":"auth_id","username":"username","usernameLower":"username_lower","emailNormalized":"email_normalized","avatarUrl":"avatar_url","avatarUpdatedAt":"avatar_updated_at","status":"status","lastSeenAt":"last_seen_at","bio":"bio","tag":"tag","ownerKey":"owner_key","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_email":["email"],"by_clerk_id":["clerkId"],"by_auth_id":["authId"],"by_username_lower":["usernameLower"],"by_email_normalized":["emailNormalized"],"by_owner_key":["ownerKey"]},
  },
  friendRequests: {
    table: 'friend_requests',
    columns: {"senderId":"sender_id","receiverId":"receiver_id","status":"status","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_receiver_status":["receiverId","status"],"by_sender_status":["senderId","status"],"by_pair":["senderId","receiverId"]},
  },
  friendships: {
    table: 'friendships',
    columns: {"userId":"user_id","friendId":"friend_id","createdAt":"created_at"},
    indexes: {"by_user":["userId"],"by_pair":["userId","friendId"]},
  },
  members: {
    table: 'members',
    columns: {"email":"email","joined":"joined","lastSeen":"last_seen","name":"name","role":"role","status":"status","rooms":"rooms"},
    indexes: {"by_status":["status"],"by_role":["role"],"by_email":["email"]},
  },
  rooms: {
    table: 'rooms',
    columns: {"host":"host","kind":"kind","name":"name","opened":"opened","people":"people","state":"state","topic":"topic"},
    indexes: {"by_state":["state"],"by_kind":["kind"]},
  },
  callRooms: {
    table: 'call_rooms',
    columns: {"clientKey":"client_key","kind":"kind","scope":"scope","title":"title","threadExternalId":"thread_external_id","zoneExternalId":"zone_external_id","startedBy":"started_by","startedByEmail":"started_by_email","startedAt":"started_at","lastActivityAt":"last_activity_at","status":"status","webrtcRoomName":"webrtc_room_name","jitsiRoomName":"jitsi_room_name","livekitRoomName":"livekit_room_name","maxParticipants":"max_participants","endedAt":"ended_at","endedBy":"ended_by"},
    indexes: {"by_client_key":["clientKey"],"by_status":["status"],"by_kind":["kind"]},
  },
  reports: {
    table: 'reports',
    columns: {"opened":"opened","reporter":"reporter","reason":"reason","severity":"severity","state":"state","subject":"subject"},
    indexes: {"by_state":["state"],"by_severity":["severity"]},
  },
  settings: {
    table: 'settings',
    columns: {"allowGuests":"allow_guests","aiDigest":"ai_digest","domain":"domain","partyLimit":"party_limit","requireApproval":"require_approval","retentionDays":"retention_days","workspace":"workspace"},
    indexes: {},
  },
  activities: {
    table: 'activities',
    columns: {"actor":"actor","action":"action","at":"at","target":"target"},
    indexes: {"by_actor":["actor"],"by_date":["at"]},
  },
  files: {
    table: 'files',
    columns: {"userId":"user_id","storageId":"storage_id","fileName":"file_name","contentType":"content_type","size":"size","createdAt":"created_at"},
    indexes: {"by_user":["userId"]},
  },
  callSignals: {
    table: 'call_signals',
    columns: {"callId":"call_id","senderId":"sender_id","senderName":"sender_name","receiverId":"receiver_id","type":"type","payload":"payload","createdAt":"created_at","processedAt":"processed_at"},
    indexes: {"by_call_receiver":["callId","receiverId","createdAt"],"by_call_sender":["callId","senderId","createdAt"],"by_call_created":["callId","createdAt"]},
  },
  workspaces: {
    table: 'workspaces',
    columns: {"name":"name","slug":"slug","description":"description","image":"image","ownerId":"owner_id","isPublic":"is_public","requireApproval":"require_approval","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_slug":["slug"],"by_owner":["ownerId"]},
  },
  workspaceMembers: {
    table: 'workspace_members',
    columns: {"workspaceId":"workspace_id","userId":"user_id","role":"role","status":"status","joinedAt":"joined_at","notificationPrefs":"notification_prefs"},
    indexes: {"by_workspace":["workspaceId"],"by_user":["userId"],"by_workspace_user":["workspaceId","userId"]},
  },
  channelCategories: {
    table: 'channel_categories',
    columns: {"workspaceId":"workspace_id","name":"name","position":"position","createdAt":"created_at"},
    indexes: {"by_workspace":["workspaceId"]},
  },
  channels: {
    table: 'channels',
    columns: {"workspaceId":"workspace_id","name":"name","description":"description","type":"type","categoryId":"category_id","position":"position","isPrivate":"is_private","createdBy":"created_by","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_workspace":["workspaceId"],"by_category":["categoryId"]},
  },
  messages: {
    table: 'messages',
    columns: {"channelId":"channel_id","userId":"user_id","content":"content","type":"type","replyTo":"reply_to","attachments":"attachments","editedAt":"edited_at","deletedAt":"deleted_at","createdAt":"created_at"},
    indexes: {"by_channel":["channelId"],"by_channel_created":["channelId","createdAt"],"by_user":["userId"]},
  },
  messageReactions: {
    table: 'message_reactions',
    columns: {"messageId":"message_id","userId":"user_id","emoji":"emoji","createdAt":"created_at"},
    indexes: {"by_message":["messageId"],"by_message_user_emoji":["messageId","userId","emoji"]},
  },
  conversations: {
    table: 'conversations',
    columns: {"type":"type","name":"name","image":"image","createdBy":"created_by","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_user":["createdBy"]},
  },
  conversationParticipants: {
    table: 'conversation_participants',
    columns: {"conversationId":"conversation_id","userId":"user_id","joinedAt":"joined_at","lastReadAt":"last_read_at"},
    indexes: {"by_conversation":["conversationId"],"by_user":["userId"],"by_conversation_user":["conversationId","userId"]},
  },
  dmMessages: {
    table: 'dm_messages',
    columns: {"conversationId":"conversation_id","userId":"user_id","content":"content","type":"type","replyTo":"reply_to","attachments":"attachments","editedAt":"edited_at","deletedAt":"deleted_at","createdAt":"created_at"},
    indexes: {"by_conversation":["conversationId"],"by_conversation_created":["conversationId","createdAt"],"by_user":["userId"]},
  },
  voiceRooms: {
    table: 'voice_rooms',
    columns: {"workspaceId":"workspace_id","channelId":"channel_id","name":"name","type":"type","maxParticipants":"max_participants","isPrivate":"is_private","createdBy":"created_by","webrtcRoomName":"webrtc_room_name","createdAt":"created_at","endedAt":"ended_at"},
    indexes: {"by_workspace":["workspaceId"],"by_channel":["channelId"]},
  },
  voiceRoomParticipants: {
    table: 'voice_room_participants',
    columns: {"voiceRoomId":"voice_room_id","userId":"user_id","joinedAt":"joined_at","leftAt":"left_at","isMuted":"is_muted","isDeafened":"is_deafened","isSpeaking":"is_speaking","volume":"volume"},
    indexes: {"by_voice_room":["voiceRoomId"],"by_user":["userId"]},
  },
  meetings: {
    table: 'meetings',
    columns: {"workspaceId":"workspace_id","channelId":"channel_id","conversationId":"conversation_id","title":"title","description":"description","hostId":"host_id","scheduledStart":"scheduled_start","scheduledEnd":"scheduled_end","actualStart":"actual_start","actualEnd":"actual_end","webrtcRoomName":"webrtc_room_name","settings":"settings","status":"status","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_workspace":["workspaceId"],"by_host":["hostId"],"by_status":["status"],"by_webrtc_room":["webrtcRoomName"]},
  },
  meetingParticipants: {
    table: 'meeting_participants',
    columns: {"meetingId":"meeting_id","userId":"user_id","role":"role","joinedAt":"joined_at","leftAt":"left_at","isMuted":"is_muted","isCameraOn":"is_camera_on","isScreenSharing":"is_screen_sharing","handRaised":"hand_raised","handRaisedAt":"hand_raised_at"},
    indexes: {"by_meeting":["meetingId"],"by_user":["userId"],"by_meeting_user":["meetingId","userId"]},
  },
  meetingMessages: {
    table: 'meeting_messages',
    columns: {"meetingId":"meeting_id","userId":"user_id","content":"content","type":"type","createdAt":"created_at"},
    indexes: {"by_meeting":["meetingId"],"by_meeting_created":["meetingId","createdAt"]},
  },
  userPresence: {
    table: 'user_presence',
    columns: {"userId":"user_id","status":"status","customStatus":"custom_status","customStatusExpiresAt":"custom_status_expires_at","lastActiveAt":"last_active_at","clientInfo":"client_info"},
    indexes: {"by_user":["userId"],"by_status":["status"]},
  },
  notifications: {
    table: 'notifications',
    columns: {"userId":"user_id","type":"type","title":"title","body":"body","data":"data","readAt":"read_at","createdAt":"created_at"},
    indexes: {"by_user":["userId"],"by_user_unread":["userId","readAt"],"by_user_created":["userId","createdAt"]},
  },
  pushSubscriptions: {
    table: 'push_subscriptions',
    columns: {"userId":"user_id","endpoint":"endpoint","p256dh":"p256dh","auth":"auth","userAgent":"user_agent","createdAt":"created_at"},
    indexes: {"by_user":["userId"]},
  },
  userSettings: {
    table: 'user_settings',
    columns: {"userId":"user_id","theme":"theme","notifications":"notifications","privacy":"privacy","appearance":"appearance","devices":"devices","keyboardShortcuts":"keyboard_shortcuts","language":"language","timezone":"timezone","updatedAt":"updated_at"},
    indexes: {"by_user":["userId"]},
  },
  blockedUsers: {
    table: 'blocked_users',
    columns: {"blockerId":"blocker_id","blockedId":"blocked_id","createdAt":"created_at"},
    indexes: {"by_blocker":["blockerId"],"by_blocked":["blockedId"],"by_blocker_blocked":["blockerId","blockedId"]},
  },
  userReports: {
    table: 'user_reports',
    columns: {"reporterId":"reporter_id","reportedUserId":"reported_user_id","reportedMessageId":"reported_message_id","reportedDmMessageId":"reported_dm_message_id","reason":"reason","severity":"severity","category":"category","state":"state","resolvedBy":"resolved_by","resolvedAt":"resolved_at","createdAt":"created_at"},
    indexes: {"by_reporter":["reporterId"],"by_reported_user":["reportedUserId"],"by_state":["state"],"by_severity":["severity"]},
  },
  zones: {
    table: 'zones',
    columns: {"externalId":"external_id","ownerKey":"owner_key","name":"name","icon":"icon","iconColorClass":"icon_color_class","onlineMembers":"online_members","messageCount":"message_count","description":"description","shieldOn":"shield_on","bitrate":"bitrate","bannerImage":"banner_image","voiceAllowedEmails":"voice_allowed_emails","position":"position"},
    indexes: {"by_external_id":["externalId"],"by_position":["position"]},
  },
  zoneMembers: {
    table: 'zone_members',
    columns: {"zoneId":"zone_id","userId":"user_id","role":"role","joinedAt":"joined_at"},
    indexes: {"by_zone":["zoneId"],"by_zone_user":["zoneId","userId"],"by_user":["userId"]},
  },
  zoneInvitations: {
    table: 'zone_invitations',
    columns: {"zoneId":"zone_id","email":"email","code":"code","role":"role","invitedBy":"invited_by","maxUses":"max_uses","uses":"uses","expiresAt":"expires_at","createdAt":"created_at"},
    indexes: {"by_zone":["zoneId"],"by_code":["code"],"by_email":["email"]},
  },
  zoneMessages: {
    table: 'zone_messages',
    columns: {"zoneId":"zone_id","channelId":"channel_id","authorId":"author_id","content":"content","replyTo":"reply_to","editedAt":"edited_at","deletedAt":"deleted_at","createdAt":"created_at"},
    indexes: {"by_zone":["zoneId"],"by_zone_created":["zoneId","createdAt"],"by_zone_channel_created":["zoneId","channelId","createdAt"],"by_author":["authorId"]},
  },
  zoneMessageReactions: {
    table: 'zone_message_reactions',
    columns: {"messageId":"message_id","userId":"user_id","emoji":"emoji","createdAt":"created_at"},
    indexes: {"by_message":["messageId"],"by_message_user_emoji":["messageId","userId","emoji"]},
  },
  inboxThreads: {
    table: 'inbox_threads',
    columns: {"externalId":"external_id","ownerKey":"owner_key","participantOwnerKeys":"participant_owner_keys","kind":"kind","title":"title","avatar":"avatar","initials":"initials","ringClass":"ring_class","isBot":"is_bot","botIcon":"bot_icon","tag":"tag","tagStyleClass":"tag_style_class","category":"category","dmUserIds":"dm_user_ids","channelLabel":"channel_label","summary":"summary","lastMessageAt":"last_message_at","unreadCount":"unread_count","muted":"muted","members":"members","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_external_id":["externalId"],"by_last_message":["lastMessageAt"]},
  },
  inboxMessages: {
    table: 'inbox_messages',
    columns: {"threadId":"thread_id","replyToMessageId":"reply_to_message_id","attachment":"attachment","editedAt":"edited_at","deletedAt":"deleted_at","authorUserId":"author_user_id","authorName":"author_name","authorAvatar":"author_avatar","authorInitials":"author_initials","text":"text","kind":"kind","callKind":"call_kind","callStatus":"call_status","timestamp":"timestamp","createdAt":"created_at"},
    indexes: {"by_thread_created":["threadId","createdAt"]},
  },
  chatMessages: {
    table: 'chat_messages',
    columns: {"externalId":"external_id","ownerKey":"owner_key","zoneId":"zone_id","channelId":"channel_id","authorName":"author_name","authorAvatar":"author_avatar","authorInitials":"author_initials","authorRingClass":"author_ring_class","isApp":"is_app","appIcon":"app_icon","text":"text","inlineIcon":"inline_icon","inlineIconColorClass":"inline_icon_color_class","inlineSuffix":"inline_suffix","timestamp":"timestamp","reactions":"reactions","meetingCard":"meeting_card","attachmentImage":"attachment_image","createdAt":"created_at"},
    indexes: {"by_zone_channel":["zoneId","channelId"],"by_created":["createdAt"],"by_external_id":["externalId"]},
  },
  crews: {
    table: 'crews',
    columns: {"externalId":"external_id","ownerKey":"owner_key","name":"name","category":"category","members":"members","online":"online","image":"image","joined":"joined","description":"description","featured":"featured","managed":"managed","ownerId":"owner_id","visibility":"visibility","maxMembers":"max_members","allowMemberInvites":"allow_member_invites","isDefault":"is_default","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_external_id":["externalId"]},
  },
  crewMembers: {
    table: 'crew_members',
    columns: {"crewExternalId":"crew_external_id","userId":"user_id","name":"name","email":"email","avatar":"avatar","initials":"initials","role":"role","membershipStatus":"membership_status","joinedAt":"joined_at","leftAt":"left_at"},
    indexes: {"by_crew":["crewExternalId"],"by_crew_user":["crewExternalId","userId"],"by_user":["userId"]},
  },
  crewInvitations: {
    table: 'crew_invitations',
    columns: {"crewExternalId":"crew_external_id","inviterId":"inviter_id","inviteeId":"invitee_id","inviteCode":"invite_code","status":"status","expiresAt":"expires_at","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_crew":["crewExternalId"],"by_invitee":["inviteeId"],"by_code":["inviteCode"],"by_crew_invitee":["crewExternalId","inviteeId"]},
  },
  crewChannels: {
    table: 'crew_channels',
    columns: {"crewExternalId":"crew_external_id","name":"name","type":"type","createdBy":"created_by","createdByName":"created_by_name","createdAt":"created_at"},
    indexes: {"by_crew":["crewExternalId"]},
  },
  crewChannelMessages: {
    table: 'crew_channel_messages',
    columns: {"crewExternalId":"crew_external_id","channelId":"channel_id","authorId":"author_id","authorName":"author_name","authorAvatar":"author_avatar","text":"text","createdAt":"created_at"},
    indexes: {"by_crew":["crewExternalId"],"by_channel_created":["channelId","createdAt"]},
  },
  crewPresenceSessions: {
    table: 'crew_presence_sessions',
    columns: {"crewExternalId":"crew_external_id","userId":"user_id","sessionId":"session_id","lastHeartbeatAt":"last_heartbeat_at","connectedAt":"connected_at"},
    indexes: {"by_crew":["crewExternalId"],"by_user":["userId"],"by_crew_user_session":["crewExternalId","userId","sessionId"]},
  },
  crewRateLimits: {
    table: 'crew_rate_limits',
    columns: {"userId":"user_id","action":"action","createdAt":"created_at"},
    indexes: {"by_user_action_created":["userId","action","createdAt"]},
  },
  partyRooms: {
    table: 'party_rooms',
    columns: {"externalId":"external_id","name":"name","description":"description","visibility":"visibility","maxParticipants":"max_participants","status":"status","hostUserId":"host_user_id","hostName":"host_name","hostEmail":"host_email","hostAvatar":"host_avatar","createdAt":"created_at","updatedAt":"updated_at","endedAt":"ended_at","endedBy":"ended_by"},
    indexes: {"by_external_id":["externalId"],"by_status":["status"],"by_host":["hostUserId"]},
  },
  partyMembers: {
    table: 'party_members',
    columns: {"partyExternalId":"party_external_id","userId":"user_id","name":"name","email":"email","avatar":"avatar","initials":"initials","role":"role","membershipStatus":"membership_status","joinedAt":"joined_at","leftAt":"left_at","lastSeenAt":"last_seen_at"},
    indexes: {"by_party":["partyExternalId"],"by_party_user":["partyExternalId","userId"],"by_user":["userId"]},
  },
  partyInvitations: {
    table: 'party_invitations',
    columns: {"partyExternalId":"party_external_id","inviterId":"inviter_id","inviteeId":"invitee_id","inviteCode":"invite_code","status":"status","expiresAt":"expires_at","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_party":["partyExternalId"],"by_invitee":["inviteeId"],"by_code":["inviteCode"],"by_party_invitee":["partyExternalId","inviteeId"]},
  },
  partyMessages: {
    table: 'party_messages',
    columns: {"partyExternalId":"party_external_id","authorUserId":"author_user_id","authorName":"author_name","authorAvatar":"author_avatar","authorInitials":"author_initials","text":"text","createdAt":"created_at","editedAt":"edited_at","deletedAt":"deleted_at"},
    indexes: {"by_party_created":["partyExternalId","createdAt"]},
  },
  partyRateLimits: {
    table: 'party_rate_limits',
    columns: {"userId":"user_id","action":"action","createdAt":"created_at"},
    indexes: {"by_user_action_created":["userId","action","createdAt"]},
  },
  studyFiles: {
    table: 'study_files',
    columns: {"zoneSlug":"zone_slug","uploaderEmail":"uploader_email","uploaderName":"uploader_name","uploaderAvatar":"uploader_avatar","storageId":"storage_id","sha256":"sha256","fileName":"file_name","contentType":"content_type","size":"size","category":"category","textStatus":"text_status","createdAt":"created_at"},
    indexes: {"by_zone_created":["zoneSlug","createdAt"],"by_uploader":["uploaderEmail"]},
  },
  studyFileChunks: {
    table: 'study_file_chunks',
    columns: {"fileId":"file_id","chunkIndex":"chunk_index","text":"text","page":"page"},
    indexes: {"by_file":["fileId","chunkIndex"]},
  },
  studyConversations: {
    table: 'study_conversations',
    columns: {"ownerEmail":"owner_email","zoneSlug":"zone_slug","title":"title","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_owner_updated":["ownerEmail","updatedAt"]},
  },
  studyMessages: {
    table: 'study_messages',
    columns: {"conversationId":"conversation_id","role":"role","content":"content","citations":"citations","createdAt":"created_at"},
    indexes: {"by_conversation_created":["conversationId","createdAt"]},
  },
  studyAiUsage: {
    table: 'study_ai_usage',
    columns: {"ownerEmail":"owner_email","kind":"kind","createdAt":"created_at"},
    indexes: {"by_owner_kind_created":["ownerEmail","kind","createdAt"]},
  },
  studyQuizzes: {
    table: 'study_quizzes',
    columns: {"ownerEmail":"owner_email","title":"title","source":"source","difficulty":"difficulty","questions":"questions","createdAt":"created_at"},
    indexes: {"by_owner_created":["ownerEmail","createdAt"]},
  },
  studyQuizAttempts: {
    table: 'study_quiz_attempts',
    columns: {"quizId":"quiz_id","ownerEmail":"owner_email","score":"score","total":"total","answers":"answers","createdAt":"created_at"},
    indexes: {"by_owner_created":["ownerEmail","createdAt"],"by_quiz":["quizId"]},
  },
  studyGoals: {
    table: 'study_goals',
    columns: {"ownerEmail":"owner_email","subject":"subject","topic":"topic","deadline":"deadline","createdAt":"created_at"},
    indexes: {"by_owner_created":["ownerEmail","createdAt"]},
  },
  studyTasks: {
    table: 'study_tasks',
    columns: {"goalId":"goal_id","ownerEmail":"owner_email","title":"title","kind":"kind","dueAt":"due_at","completed":"completed","completedAt":"completed_at","createdAt":"created_at"},
    indexes: {"by_goal":["goalId"],"by_owner_completed":["ownerEmail","completed"]},
  },
  callParticipants: {
    table: 'call_participants',
    columns: {"callRoomId":"call_room_id","name":"name","email":"email","avatar":"avatar","initials":"initials","role":"role","status":"status","isMuted":"is_muted","isCameraOn":"is_camera_on","isScreenSharing":"is_screen_sharing","joinedAt":"joined_at","leftAt":"left_at","missedAt":"missed_at","lastSeenAt":"last_seen_at"},
    indexes: {"by_call":["callRoomId"],"by_call_name":["callRoomId","name"],"by_email":["email"]},
  },
  callMessages: {
    table: 'call_messages',
    columns: {"callRoomId":"call_room_id","authorName":"author_name","authorAvatar":"author_avatar","text":"text","createdAt":"created_at"},
    indexes: {"by_call_created":["callRoomId","createdAt"]},
  },
  voiceChannelPresence: {
    table: 'voice_channel_presence',
    columns: {"zoneExternalId":"zone_external_id","name":"name","email":"email","avatar":"avatar","status":"status","isMuted":"is_muted","isDeafened":"is_deafened","isCameraOn":"is_camera_on","isScreenSharing":"is_screen_sharing","callClientKey":"call_client_key","updatedAt":"updated_at"},
    indexes: {"by_zone":["zoneExternalId"]},
  },
  watchParties: {
    table: 'watch_parties',
    columns: {"clientKey":"client_key","callRoomId":"call_room_id","hostEmail":"host_email","hostName":"host_name","controllers":"controllers","sourceUrl":"source_url","embedUrl":"embed_url","sourceKind":"source_kind","sourceTitle":"source_title","isPlaying":"is_playing","positionSeconds":"position_seconds","playbackRate":"playback_rate","status":"status","updatedByEmail":"updated_by_email","updatedAt":"updated_at","endedAt":"ended_at"},
    indexes: {"by_client_key":["clientKey"]},
  },
  workspaceInvitations: {
    table: 'workspace_invitations',
    columns: {"workspaceId":"workspace_id","email":"email","code":"code","role":"role","invitedBy":"invited_by","maxUses":"max_uses","uses":"uses","expiresAt":"expires_at","createdAt":"created_at"},
    indexes: {"by_workspace":["workspaceId"],"by_code":["code"],"by_email":["email"]},
  },
  musicLikes: {
    table: 'music_likes',
    columns: {"ownerKey":"owner_key","id":"track_id","title":"title","artist":"artist","artistId":"artist_id","album":"album","albumId":"album_id","coverImage":"cover_image","durationSec":"duration_sec","vibe":"vibe","streamUrl":"stream_url","nonCommercial":"non_commercial","licenseCcurl":"license_ccurl","createdAt":"created_at"},
    indexes: {"by_owner":["ownerKey"],"by_owner_track":["ownerKey","id"]},
  },
  musicPlaylists: {
    table: 'music_playlists',
    columns: {"ownerKey":"owner_key","name":"name","description":"description","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_owner":["ownerKey"]},
  },
  musicPlaylistTracks: {
    table: 'music_playlist_tracks',
    columns: {"ownerKey":"owner_key","playlistId":"playlist_id","id":"track_id","title":"title","artist":"artist","artistId":"artist_id","album":"album","albumId":"album_id","coverImage":"cover_image","durationSec":"duration_sec","vibe":"vibe","streamUrl":"stream_url","nonCommercial":"non_commercial","licenseCcurl":"license_ccurl","position":"position","addedAt":"added_at"},
    indexes: {"by_playlist":["playlistId"],"by_playlist_position":["playlistId","position"],"by_owner":["ownerKey"]},
  },
  musicRecentlyPlayed: {
    table: 'music_recently_played',
    columns: {"ownerKey":"owner_key","trackId":"track_id","playedAt":"played_at"},
    indexes: {"by_owner":["ownerKey"]},
  },
  musicFollowedArtists: {
    table: 'music_followed_artists',
    columns: {"ownerKey":"owner_key","artistId":"artist_id","artistName":"artist_name","updatedAt":"updated_at"},
    indexes: {"by_owner":["ownerKey"],"by_artist":["artistId"]},
  },
  musicSavedAlbums: {
    table: 'music_saved_albums',
    columns: {"ownerKey":"owner_key","albumId":"album_id","albumName":"album_name","artistName":"artist_name","updatedAt":"updated_at"},
    indexes: {"by_owner":["ownerKey"],"by_album":["albumId"]},
  },
  musicPlaybackState: {
    table: 'music_playback_state',
    columns: {"ownerKey":"owner_key","currentTrackId":"current_track_id","currentTimeSec":"current_time_sec","updatedAt":"updated_at"},
    indexes: {"by_owner":["ownerKey"]},
  },
  musicDiscoveryCache: {
    table: 'music_discovery_cache',
    columns: {"key":"key","payload":"payload","generatedAt":"generated_at","expiresAt":"expires_at"},
    indexes: {"by_key":["key"]},
  },
  streamRooms: {
    table: 'stream_rooms',
    columns: {"externalId":"external_id","title":"title","description":"description","category":"category","status":"status","startedBy":"started_by","startedByName":"started_by_name","startedByEmail":"started_by_email","startedAt":"started_at","endedAt":"ended_at","viewerCount":"viewer_count","maxViewers":"max_viewers","thumbnailUrl":"thumbnail_url","clientKey":"client_key","webrtcRoomName":"webrtc_room_name","recordingEnabled":"recording_enabled","recordingPeerId":"recording_peer_id","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_external_id":["externalId"],"by_status":["status"],"by_started_by":["startedBy"]},
  },
  streamViewers: {
    table: 'stream_viewers',
    columns: {"streamId":"stream_id","viewerUserId":"viewer_user_id","viewerName":"viewer_name","viewerEmail":"viewer_email","status":"status","joinedAt":"joined_at","leftAt":"left_at","clientKey":"client_key"},
    indexes: {"by_stream":["streamId"],"by_stream_status":["streamId","status"],"by_stream_viewer":["streamId","viewerUserId"]},
  },
  streamSignals: {
    table: 'stream_signals',
    columns: {"streamId":"stream_id","senderId":"sender_id","senderName":"sender_name","receiverId":"receiver_id","type":"type","payload":"payload","createdAt":"created_at","processedAt":"processed_at"},
    indexes: {"by_stream_receiver":["streamId","receiverId","createdAt"],"by_stream_sender":["streamId","senderId","createdAt"],"by_stream_created":["streamId","createdAt"]},
  },
  streamClips: {
    table: 'stream_clips',
    columns: {"streamId":"stream_id","clipId":"clip_id","title":"title","description":"description","startOffsetSec":"start_offset_sec","endOffsetSec":"end_offset_sec","durationSec":"duration_sec","state":"state","videoUrl":"video_url","thumbnailUrl":"thumbnail_url","createdBy":"created_by","createdByName":"created_by_name","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_stream":["streamId"],"by_state":["state"],"by_creator":["createdBy"]},
  },
  streamRecordings: {
    table: 'stream_recordings',
    columns: {"streamId":"stream_id","recordingId":"recording_id","state":"state","segmentIndex":"segment_index","segmentStartSec":"segment_start_sec","segmentEndSec":"segment_end_sec","videoUrl":"video_url","durationSec":"duration_sec","createdBy":"created_by","createdAt":"created_at","updatedAt":"updated_at"},
    indexes: {"by_stream":["streamId"],"by_state":["state"]},
  },
  streamRateLimits: {
    table: 'stream_rate_limits',
    columns: {"userId":"user_id","action":"action","createdAt":"created_at"},
    indexes: {"by_user_action_created":["userId","action","createdAt"]},
  },
} as const;

/** Tables whose `text` columns hold JSON objects that the document adapter
 * must stringify on write and parse on read (e.g. `call_signals.payload` carries
 * SDP/ICE objects). Marking them here keeps the adapter column-type agnostic. */
export const JSON_TEXT_COLUMNS: Record<string, string[]> = {
  callSignals: ['payload'],
  streamSignals: ['payload'],
} as const;

export type TableName = keyof typeof SCHEMA;
