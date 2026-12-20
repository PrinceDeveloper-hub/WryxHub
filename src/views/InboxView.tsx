import React, { useEffect, useRef, useState } from 'react';
import {
  AttachmentDraft,
  FriendProfile,
  InboxAttachment,
  InboxAttachmentKind,
  InboxCallStatus,
  InboxMessage,
  InboxMessageKind,
  InboxReplyReference,
  VoiceChannelPresence,
  WorkspaceScreen,
  ZoneItem,
} from '../types';
import { resolvePresence } from '../utils/username';
import { EMOJI_CHOICES, REACTION_GIFS } from '../data/chatMedia';
import { Icon } from '../components/Icon';
import { MotionAside, MotionMain } from '../components/MotionShell';
import { UserAvatar } from '../components/UserAvatar';
import { TopHeader } from '../components/TopHeader';
import {
  BUBBLE_SWATCHES,
  CHAT_THEME_PRESETS,
  DEFAULT_CHAT_THEME,
  chatBackdropStyle,
  loadChatTheme,
  patternStyle,
  readableTextColor,
  saveChatTheme,
  type ChatTheme,
} from '../lib/chatTheme';

function formatDuration(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function formatBytes(size?: number) {
  if (!size) return '';
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${Math.round(size / 1024)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

const PRESENCE_DOT: Record<FriendProfile['status'], string> = {
  online: 'bg-online',
  idle: 'bg-amber-400',
  dnd: 'bg-dark-error',
  offline: 'bg-dark-outline-variant',
};

/**
 * System and call logs are events, not chat. Detect them by row kind (the
 * server's message type) or a "System" author name before any mine/peer
 * alignment or avatar handling.
 */
const isSystemLog = (message: { kind?: InboxMessageKind; author: string }) =>
  message.kind === 'call' ||
  message.kind === 'system' ||
  message.author.trim().toLowerCase() === 'system';

interface BubbleData {
  id: string;
  author: string;
  timestamp: string;
  text: string;
  mine: boolean;
  /** Message row kind; system/call rows render as a centered pill. */
  kind?: InboxMessageKind;
  callStatus?: InboxCallStatus;
  avatar?: string;
  /** Primary user row id; the avatar resolves live from the directory. */
  userId?: string;
  avatarUpdatedAt?: number;
  fallbackAvatar?: string;
  initials?: string;
  createdAt?: number;
  edited?: boolean;
  deleted?: boolean;
  pending?: boolean;
  failed?: boolean;
  replyTo?: InboxReplyReference;
  attachment?: InboxAttachment;
}

interface InboxViewProps {
  items: InboxMessage[];
  /** Live friends list used for presence labels and DM gating. */
  friends?: FriendProfile[];
  /** When true, only accepted friends can DM or call. */
  enforceFriendGate?: boolean;
  /** Display name of the signed-in user, used to align own messages. */
  currentUserName: string;
  /** Primary user row id of the signed-in user (live mode); own avatars resolve from it. */
  currentUserId?: string;
  currentUserAvatar: string;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  notificationCount: number;
  onClearNotifications: () => void;
  onMarkRead: (id: string) => void;
  /** Persist mute/unmute for a conversation. */
  onToggleMute: (id: string, muted: boolean) => void;
  onReply: (id: string, text: string, replyTo?: InboxReplyReference) => void;
  /** Edit an own message; Convex enforces the 5-minute window. */
  onSendAttachment: (threadId: string, draft: AttachmentDraft) => void;
  onEditMessage?: (threadId: string, messageId: string, text: string) => void;
  onDeleteMessage?: (threadId: string, messageId: string) => void;
  onResendMessage?: (threadId: string, messageId: string) => void;
  /** Start a 1:1 or group call with the selected conversation. */
  onCall: (target: InboxMessage, kind: 'voice' | 'video') => void;
  onStartMeeting: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
  onShowToast: (msg: string) => void;
  /** Zones are shown as live voice channels in the Clan panel. */
  zones: ZoneItem[];
  /** Live voice-channel presence from Convex (one row per joined user). */
  voicePresence?: VoiceChannelPresence[];
  /** Zone the signed-in user is currently connected to, if any. */
  activeVoiceZoneId?: string | null;
  onJoinVoiceChannel?: (zone: ZoneItem) => void;
  onLeaveVoiceChannel?: (zone: ZoneItem) => void;
  /** Open this thread id or contact name when coming from Friends. */
  focusKey?: string | null;
}

export const InboxView: React.FC<InboxViewProps> = ({
  items,
  friends = [],
  enforceFriendGate = false,
  currentUserName,
  currentUserId,
  currentUserAvatar,
  searchQuery,
  onSearchChange,
  notificationCount,
  onClearNotifications,
  onMarkRead,
  onToggleMute,
  onReply,
  onSendAttachment,
  onEditMessage,
  onDeleteMessage,
  onResendMessage,
  onCall,
  onStartMeeting,
  onNavigate,
  onShowToast,
  zones,
  voicePresence = [],
  activeVoiceZoneId = null,
  onJoinVoiceChannel,
  onLeaveVoiceChannel,
  focusKey,
}) => {
  const [selectedId, setSelectedId] = useState<string>(items[0]?.id ?? '');
  const [draft, setDraft] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [mutedIds, setMutedIds] = useState<string[]>(() =>
    items.filter((item) => item.muted).map((item) => item.id)
  );
  const threadRef = useRef<HTMLDivElement>(null);

  // Rich message actions: quoted reply, inline edit, delete/resend, menu.
  const [replyTarget, setReplyTarget] = useState<InboxReplyReference | null>(null);
  const [editing, setEditing] = useState<{ id: string; draft: string } | null>(null);
  const [menu, setMenu] = useState<{ data: BubbleData; x: number; y: number } | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [swipingId, setSwipingId] = useState<string | null>(null);
  const swipeRef = useRef<{ id: string; startX: number; dx: number } | null>(null);

  // Per-conversation chat theme, stored in localStorage under the thread id.
  const [theme, setTheme] = useState<ChatTheme>(DEFAULT_CHAT_THEME);
  const [themePanelOpen, setThemePanelOpen] = useState(false);
  const [themeNotice, setThemeNotice] = useState<{ text: string; id: number } | null>(null);
  const [themeError, setThemeError] = useState<string | null>(null);

  // Composer: pending attachments, popovers and voice recording.
  const [pending, setPending] = useState<
    { id: string; file: File; url: string; kind: InboxAttachmentKind }[]
  >([]);
  const [plusOpen, setPlusOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [gifOpen, setGifOpen] = useState(false);
  const [gifQuery, setGifQuery] = useState('');
  const [composerError, setComposerError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordChunks = useRef<Blob[]>([]);
  const recordStartRef = useRef(0);

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => setRecordSec((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [recording]);

  const kindOf = (file: File): InboxAttachmentKind =>
    file.type.startsWith('image/')
      ? 'image'
      : file.type.startsWith('video/')
        ? 'video'
        : file.type.startsWith('audio/')
          ? 'audio'
          : 'file';

  const addFiles = (files: FileList | File[]) => {
    const next = Array.from(files).map((file) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      url: URL.createObjectURL(file),
      kind: kindOf(file),
    }));
    setPending((prev) => [...prev, ...next].slice(0, 5));
  };

  const removePending = (id: string) => {
    setPending((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((item) => item.id !== id);
    });
  };

  const sendPending = () => {
    if (!selectedItem) return;
    pending.forEach((item) => onSendAttachment(selectedItem.id, { file: item.file, kind: item.kind }));
    pending.forEach((item) => URL.revokeObjectURL(item.url));
    setPending([]);
  };

  const insertEmoji = (emoji: string) => {
    const input = inputRef.current;
    if (!input) {
      setDraft((value) => value + emoji);
      return;
    }
    const start = input.selectionStart ?? draft.length;
    const end = input.selectionEnd ?? start;
    setDraft(draft.slice(0, start) + emoji + draft.slice(end));
    window.requestAnimationFrame(() => {
      input.focus();
      const caret = start + emoji.length;
      input.setSelectionRange(caret, caret);
    });
  };

  const sendGif = (gif: { url: string; name: string }) => {
    if (!selectedItem) return;
    onSendAttachment(selectedItem.id, { url: gif.url, kind: 'image', name: gif.name });
    setGifOpen(false);
    setGifQuery('');
  };

  const startRecording = async () => {
    setComposerError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      recordChunks.current = [];
      recordStartRef.current = Date.now();
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) recordChunks.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        const blob = new Blob(recordChunks.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        const seconds = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        if (blob.size > 0 && selectedItem) {
          const name = `Voice note ${new Date().toLocaleTimeString()}.webm`;
          onSendAttachment(selectedItem.id, {
            file: new File([blob], name, { type: blob.type }),
            kind: 'audio',
            durationSec: seconds,
          });
        }
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecordSec(0);
      setRecording(true);
    } catch {
      setComposerError('Microphone access was blocked.');
    }
  };

  const cancelRecording = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      recorder.stop();
      recorder.stream.getTracks().forEach((track) => track.stop());
    }
    recorderRef.current = null;
    setRecording(false);
    setRecordSec(0);
  };

  const finishRecording = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    recorderRef.current = null;
    setRecording(false);
    setRecordSec(0);
  };

  const takeSnapshot = async () => {
    setPlusOpen(false);
    setComposerError(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const video = document.createElement('video');
      video.srcObject = stream;
      await video.play();
      await new Promise((resolve) => window.setTimeout(resolve, 250));
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || 1280;
      canvas.height = video.videoHeight || 720;
      canvas.getContext('2d')?.drawImage(video, 0, 0);
      stream.getTracks().forEach((track) => track.stop());
      canvas.toBlob((blob) => {
        if (blob) addFiles([new File([blob], 'snapshot.png', { type: 'image/png' })]);
      }, 'image/png');
    } catch {
      // The picker was cancelled, which needs no message.
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const files = Array.from(event.clipboardData.files);
    if (files.length === 0) return;
    event.preventDefault();
    addFiles(files);
  };

  const visibleGifs = REACTION_GIFS.filter((gif) =>
    gif.tags.some((tag) => tag.includes(gifQuery.trim().toLowerCase()))
  );

  useEffect(() => {
    setTheme(selectedId ? loadChatTheme(selectedId) : DEFAULT_CHAT_THEME);
  }, [selectedId]);

  useEffect(() => {
    if (!themeNotice) return;
    const timer = window.setTimeout(() => setThemeNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [themeNotice]);

  useEffect(() => {
    if (!menuOpen && !themePanelOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      setThemePanelOpen(false);
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menuOpen, themePanelOpen]);

  const announceTheme = (text: string) =>
    setThemeNotice({ text, id: Date.now() + Math.random() });

  const updateTheme = (patch: Partial<ChatTheme>) => {
    setThemeError(null);
    setTheme((prev) => {
      const next = { ...prev, ...patch };
      if (selectedId) saveChatTheme(selectedId, next);
      return next;
    });
    announceTheme('You updated the chat theme');
  };

  const applyPreset = (presetId: string) => {
    const preset = CHAT_THEME_PRESETS.find((entry) => entry.id === presetId);
    if (!preset) return;
    setTheme(preset.theme);
    if (selectedId) saveChatTheme(selectedId, preset.theme);
    announceTheme('You updated the chat theme');
  };

  const resetTheme = () => {
    setTheme(DEFAULT_CHAT_THEME);
    if (selectedId) saveChatTheme(selectedId, DEFAULT_CHAT_THEME);
    announceTheme('You reset the chat theme');
  };

  const handleThemeImage = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    // localStorage holds the image, so keep the upload small.
    if (file.size > 1_500_000) {
      setThemeError('Use an image smaller than 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateTheme({ bgImage: reader.result, bgType: 'image' });
      }
    };
    reader.readAsDataURL(file);
  };

  const EDIT_WINDOW_MS = 5 * 60 * 1000;
  const canEdit = (createdAt?: number) =>
    typeof createdAt === 'number' && Date.now() - createdAt <= EDIT_WINDOW_MS;

  // Follow mute flags that arrive from the backend (or a reload) without
  // clobbering the optimistic toggle while the list itself is unchanged.
  const mutedSignature = items
    .filter((item) => item.muted)
    .map((item) => item.id)
    .join('|');
  useEffect(() => {
    setMutedIds(mutedSignature ? mutedSignature.split('|') : []);
  }, [mutedSignature]);

  const query = searchQuery.trim().toLowerCase();
  const conversations = items.filter(
    (item) =>
      !query ||
      item.senderName.toLowerCase().includes(query) ||
      item.summary.toLowerCase().includes(query) ||
      item.detailText.toLowerCase().includes(query)
  );

  const selectedItem =
    conversations.find((item) => item.id === selectedId) ?? conversations[0] ?? null;

  const clans = items.filter((item) => item.isGroup);
  const directThreads = conversations.filter((item) => !item.isGroup);
  const isCurrentUser = (author: string) =>
    author.trim().toLocaleLowerCase() === currentUserName.trim().toLocaleLowerCase();

  const friendForThread = (item: InboxMessage) => {
    const name = item.senderName.trim().toLowerCase();
    const bare = name.replace(/^@/, '');
    return friends.find(
      (friend) =>
        friend.name.trim().toLowerCase() === name ||
        friend.username.toLowerCase() === bare
    );
  };
  const presenceOf = (item: InboxMessage) => {
    const friend = friendForThread(item);
    return resolvePresence(friend?.status ?? 'offline', friend?.lastSeenAt);
  };
  const statusOf = (item: InboxMessage): FriendProfile['status'] =>
    presenceOf(item).status;
  const isDirectBlocked = (item: InboxMessage | null) =>
    Boolean(enforceFriendGate && item && !item.isGroup && !friendForThread(item));
  const selectedBlocked = isDirectBlocked(selectedItem);

  // Live roster for the compact member panel: accepted friends plus clan members.
  const onlineMembers: {
    name: string;
    userId?: string;
    avatar?: string;
    avatarUpdatedAt?: number;
    initials?: string;
    presence: string;
    status: FriendProfile['status'];
  }[] = [];
  const seenMembers = new Set<string>();
  const addOnlineMember = (
    name: string,
    avatar?: string,
    initials?: string,
    friend?: FriendProfile,
    userId?: string,
    avatarUpdatedAt?: number
  ) => {
    const key = name.trim().toLocaleLowerCase();
    if (!name || key === currentUserName.trim().toLocaleLowerCase() || seenMembers.has(key)) return;
    seenMembers.add(key);
    const presence = resolvePresence(friend?.status ?? 'offline', friend?.lastSeenAt);
    onlineMembers.push({
      name,
      userId,
      avatar: avatar ?? friend?.avatarUrl,
      avatarUpdatedAt,
      initials,
      status: presence.status,
      presence: friend ? presence.label : 'Member',
    });
  };
  directThreads.forEach((item) => {
    const friend = friendForThread(item);
    addOnlineMember(
      item.senderName,
      item.senderAvatar ?? friend?.avatarUrl,
      item.senderInitials,
      friend,
      item.senderUserId,
      item.senderAvatarUpdatedAt
    );
  });
  friends.forEach((friend) => {
    addOnlineMember(
      friend.name,
      friend.avatarUrl ?? undefined,
      undefined,
      friend,
      friend.id,
      friend.avatarUpdatedAt
    );
  });
  clans.forEach((item) =>
    (item.members ?? []).forEach((member) => {
      const name = member.name.trim().toLowerCase();
      const friend = friends.find((f) => f.name.trim().toLowerCase() === name);
      addOnlineMember(
        member.name,
        member.avatar ?? friend?.avatarUrl,
        member.initials,
        friend,
        member.userId,
        member.avatarUpdatedAt
      );
    })
  );

  useEffect(() => {
    if (!focusKey) return;
    const match = items.find(
      (item) =>
        !item.isGroup &&
        (item.id === focusKey ||
          item.senderName.toLowerCase() === focusKey.toLowerCase())
    );
    if (match) setSelectedId(match.id);
  }, [focusKey, items]);

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setMenuOpen(false);
    setReplyTarget(null);
    setEditing(null);
    setMenu(null);
    const target = items.find((item) => item.id === id);
    if (target?.unread) onMarkRead(id);
  };

  const toggleMute = (id: string) => {
    const isMuted = mutedIds.includes(id);
    setMutedIds((prev) =>
      prev.includes(id) ? prev.filter((m) => m !== id) : [...prev, id]
    );
    onToggleMute(id, !isMuted);
    const name = items.find((item) => item.id === id)?.senderName ?? 'conversation';
    onShowToast(isMuted ? `Unmuted ${name}.` : `Muted ${name}.`);
  };

  const handleVoiceCall = () => {
    if (!selectedItem) return;
    if (isDirectBlocked(selectedItem)) {
      onShowToast('Accept friend request first to message or call');
      return;
    }
    setMenuOpen(false);
    onShowToast(`Starting voice call with ${selectedItem.senderName}...`);
    onCall(selectedItem, 'voice');
  };

  const handleVideoCall = () => {
    if (!selectedItem) return;
    if (isDirectBlocked(selectedItem)) {
      onShowToast('Accept friend request first to message or call');
      return;
    }
    setMenuOpen(false);
    onShowToast(`Starting video call with ${selectedItem.senderName}...`);
    onCall(selectedItem, 'video');
  };

  const handleMarkRead = () => {
    if (!selectedItem) return;
    onMarkRead(selectedItem.id);
    setMenuOpen(false);
    onShowToast(`Marked ${selectedItem.senderName} as read.`);
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) return;
    if (isDirectBlocked(selectedItem)) {
      onShowToast('Accept friend request first to message or call');
      return;
    }
    const text = draft.trim();
    if (!text && pending.length === 0) return;
    if (text) onReply(selectedItem.id, text, replyTarget ?? undefined);
    if (pending.length > 0) sendPending();
    setDraft('');
    setReplyTarget(null);
  };

  // Keep the newest message in view when switching conversations or sending.
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [selectedItem?.id, selectedItem?.replies.length]);

  const renderAvatar = (item: InboxMessage, size: string, shape = 'rounded-full') => {
    if (item.isBot) {
      return (
        <span
          className={`${size} ${shape} bg-dark-primary-container text-dark-on-primary-container flex items-center justify-center shrink-0`}
        >
          <Icon name={item.botIcon || 'code'} size={18} />
        </span>
      );
    }
    return (
      <UserAvatar
        userId={item.senderUserId}
        name={item.senderName}
        avatarUrl={item.senderAvatar}
        avatarUpdatedAt={item.senderAvatarUpdatedAt}
        initials={item.senderInitials || item.senderName.slice(0, 2).toUpperCase()}
        className={`${size} ${shape} object-cover shrink-0`}
        fallbackClassName="bg-dark-secondary-container text-dark-on-secondary-container"
      />
    );
  };

  // --- message actions (shared by the hover bar, right-click and swipe) ---
  const openMessageMenu = (event: React.MouseEvent, data: BubbleData) => {
    event.preventDefault();
    event.stopPropagation();
    setMenu({ data, x: event.clientX, y: event.clientY });
  };

  const startReply = (data: BubbleData) => {
    setReplyTarget({
      id: data.id,
      author: data.author,
      text: data.deleted ? 'Message deleted' : data.text,
    });
    setMenu(null);
  };

  const jumpToMessage = (id: string) => {
    const node = document.getElementById(`inbox-msg-${id}`);
    node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightId(id);
    window.setTimeout(() => setHighlightId(null), 1800);
  };

  const saveEdit = () => {
    if (!editing || !editing.draft.trim() || !selectedItem) return;
    onEditMessage?.(selectedItem.id, editing.id, editing.draft.trim());
    setEditing(null);
  };

  const removeMessage = (id: string) => {
    if (!selectedItem) return;
    onDeleteMessage?.(selectedItem.id, id);
    setMenu(null);
  };

  const resendMessage = (id: string) => {
    if (!selectedItem) return;
    onResendMessage?.(selectedItem.id, id);
    setMenu(null);
  };

  const renderAttachment = (attachment: InboxAttachment) => {
    if (attachment.kind === 'image') {
      return (
        <a href={attachment.url} target="_blank" rel="noreferrer" className="block">
          <img
            src={attachment.url}
            alt={attachment.name}
            loading="lazy"
            className="rounded-lg max-h-56 w-auto object-cover"
          />
        </a>
      );
    }
    if (attachment.kind === 'video') {
      return (
        <video
          src={attachment.url}
          controls
          className="rounded-lg max-h-56 w-full bg-black/40"
        />
      );
    }
    if (attachment.kind === 'audio') {
      return (
        <div className="flex items-center gap-gutter-sm min-w-[210px]">
          <Icon name="graphic_eq" size={16} className="shrink-0 opacity-80" />
          <audio src={attachment.url} controls className="h-8 flex-1" />
          {attachment.durationSec ? (
            <span className="font-mono text-mono-sm opacity-70 tabular-nums">
              {formatDuration(attachment.durationSec)}
            </span>
          ) : null}
        </div>
      );
    }
    return (
      <a
        href={attachment.url}
        download={attachment.name}
        target="_blank"
        rel="noreferrer"
        className="flex items-center gap-gutter-sm rounded-lg bg-black/20 px-gutter-sm py-1.5 min-w-[210px]"
      >
        <Icon name="description" size={18} className="shrink-0 opacity-80" />
        <span className="min-w-0 flex-1">
          <span className="block font-label text-label-md truncate max-w-[170px]">
            {attachment.name}
          </span>
          <span className="block font-label text-label-sm opacity-70">
            {formatBytes(attachment.size) || 'File'}
          </span>
        </span>
        <Icon name="download" size={16} className="shrink-0 opacity-70" />
      </a>
    );
  };

  const renderBubble = (data: BubbleData) => {
    const { id, author, timestamp, text, mine } = data;
    // System and call logs are events, not chat: render a subtle centered
    // pill before any mine/peer alignment or avatar handling.
    if (isSystemLog(data)) {
      return (
        <div key={id} id={`inbox-msg-${id}`} className="flex justify-center py-0.5">
          <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-full bg-dark-surface-container-high/70 text-dark-on-surface-variant clay-pill">
            <Icon
              name={
                data.kind === 'call'
                  ? data.callStatus === 'missed'
                    ? 'call_missed'
                    : 'call'
                  : 'info'
              }
              size={13}
              className="shrink-0"
            />
            <span className="font-body text-body-sm">{text}</span>
            {timestamp && (
              <span className="font-mono text-mono-sm opacity-70 tabular-nums shrink-0">
                {timestamp}
              </span>
            )}
          </span>
        </div>
      );
    }
    const isEditing = editing !== null && editing.id === id;
    const swipeOffset = swipingId === id ? (swipeRef.current?.dx ?? 0) : 0;
    const avatar = mine
      ? currentUserAvatar || data.avatar
      : data.avatar ?? data.fallbackAvatar;
    const showActions = !data.deleted && Boolean(selectedItem);

    return (
      <div
        key={id}
        id={`inbox-msg-${id}`}
        onContextMenu={(event) => openMessageMenu(event, data)}
        onPointerDown={(event) => {
          if (event.pointerType === 'mouse') return;
          swipeRef.current = { id, startX: event.clientX, dx: 0 };
        }}
        onPointerMove={(event) => {
          const swipe = swipeRef.current;
          if (!swipe || swipe.id !== id) return;
          swipe.dx = event.clientX - swipe.startX;
          setSwipingId(Math.abs(swipe.dx) > 18 ? id : null);
        }}
        onPointerUp={() => {
          const swipe = swipeRef.current;
          swipeRef.current = null;
          setSwipingId(null);
          if (swipe && swipe.id === id && Math.abs(swipe.dx) > 60) startReply(data);
        }}
        onPointerCancel={() => {
          swipeRef.current = null;
          setSwipingId(null);
        }}
        style={
          swipeOffset
            ? { transform: `translateX(${Math.max(-28, Math.min(28, swipeOffset))}px)` }
            : undefined
        }
        className={`group flex gap-gutter-sm items-end ${
          mine ? 'justify-start' : 'justify-end'
        } ${
          highlightId === id
            ? 'rounded-xl ring-2 ring-dark-secondary/70'
            : ''
        }`}
      >
        {mine && (
          <span className="shrink-0">
            {renderBubbleAvatar(
              author,
              avatar,
              data.initials,
              'primary',
              currentUserId ?? data.userId,
              data.avatarUpdatedAt
            )}
          </span>
        )}

        <div className="relative max-w-[65%]">
          <div
            className={`p-gutter-sm rounded-xl clay-inset flex flex-col gap-0.5 ${
              mine ? '' : 'bg-dark-surface-container-lowest text-dark-on-surface'
            }`}
            style={
              mine
                ? {
                    backgroundColor: theme.bubbleColor,
                    color: readableTextColor(theme.bubbleColor),
                  }
                : undefined
            }
          >
          {isEditing && editing ? (
            <div className="flex flex-col gap-gutter-xs min-w-[220px]">
              <textarea
                value={editing.draft}
                onChange={(event) => setEditing({ id, draft: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    saveEdit();
                  }
                  if (event.key === 'Escape') setEditing(null);
                }}
                autoFocus
                rows={2}
                aria-label="Edit message"
                className="w-full resize-none rounded-lg bg-dark-surface-container-lowest text-dark-on-surface px-gutter-sm py-1 font-body text-body-sm outline-none"
              />
              <div className="flex items-center justify-end gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-gutter-sm py-0.5 rounded-md bg-dark-surface-container-high text-dark-secondary font-label text-label-sm"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveEdit}
                  className="px-gutter-sm py-0.5 rounded-md bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm"
                >
                  Save
                </button>
              </div>
            </div>
          ) : (
            <>
              {!mine && !data.deleted && (
                <div className="flex items-center justify-end gap-gutter-sm text-right">
                  <span className="font-label text-label-sm text-dark-secondary">{author}</span>
                  <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                    {timestamp}
                    {data.edited && <span className="opacity-70"> (edited)</span>}
                  </span>
                </div>
              )}

              {data.replyTo && !data.deleted && (
                <button
                  type="button"
                  onClick={() => data.replyTo && jumpToMessage(data.replyTo.id)}
                  className="text-left rounded-md border-l-2 border-dark-secondary/70 pl-gutter-sm pr-gutter-xs py-0.5 bg-dark-surface-container-high/40"
                >
                  <span className="block font-label text-label-sm text-dark-secondary truncate">
                    {data.replyTo.author}
                  </span>
                  <span className="block font-body text-body-sm opacity-80 truncate max-w-[220px]">
                    {data.replyTo.text}
                  </span>
                </button>
              )}

              {data.attachment && !data.deleted && renderAttachment(data.attachment)}

              {data.deleted ? (
                <p className="font-body text-body-sm italic opacity-70">Message deleted</p>
              ) : (
                text && (
                  <p className="font-body text-body-sm whitespace-pre-wrap break-words">{text}</p>
                )
              )}

              {mine && (
                <div className="flex items-center justify-end gap-gutter-sm">
                  <span className="font-mono text-mono-sm opacity-70 tabular-nums">
                    {timestamp}
                    {data.edited && <span className="opacity-80"> (edited)</span>}
                  </span>
                </div>
              )}
              {data.pending && (
                <span className="font-label text-label-sm opacity-70">Sending…</span>
              )}
            </>
          )}

          </div>

          {showActions && !isEditing && (
            <span
              className={`absolute top-0 ${
                mine ? '-right-9' : '-left-9'
              } opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex flex-col gap-1 z-10`}
            >
              <button
                type="button"
                onClick={() => startReply(data)}
                aria-label="Reply to message"
                title="Reply"
                className="w-6 h-6 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface"
              >
                <Icon name="reply" size={13} />
              </button>
              <button
                type="button"
                onClick={(event) => openMessageMenu(event, data)}
                aria-label="Message actions"
                aria-haspopup="menu"
                title="More"
                className="w-6 h-6 rounded-full flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface"
              >
                <Icon name="more_horiz" size={13} />
              </button>
            </span>
          )}
        </div>

        {!mine && (
          <span className="shrink-0">
            {renderBubbleAvatar(
              author,
              data.avatar ?? data.fallbackAvatar,
              data.initials,
              'secondary',
              data.userId,
              data.avatarUpdatedAt
            )}
          </span>
        )}
      </div>
    );
  };

  const renderBubbleAvatar = (
    author: string,
    avatar: string | undefined,
    initials: string | undefined,
    tone: 'primary' | 'secondary',
    userId?: string,
    avatarUpdatedAt?: number
  ) => (
    <span
      className={`w-8 h-8 rounded-full ${
        tone === 'primary'
          ? 'bg-dark-primary-container text-dark-on-primary-container'
          : 'bg-dark-secondary-container text-dark-on-secondary-container'
      } flex items-center justify-center shrink-0 overflow-hidden`}
    >
      <UserAvatar
        userId={userId}
        name={author}
        avatarUrl={avatar}
        avatarUpdatedAt={avatarUpdatedAt}
        initials={initials || author.slice(0, 2).toUpperCase()}
        className="w-full h-full rounded-full object-cover"
        fallbackClassName={
          tone === 'primary'
            ? 'bg-dark-primary-container text-dark-on-primary-container'
            : 'bg-dark-secondary-container text-dark-on-secondary-container'
        }
      />
    </span>
  );

  return (
    <>
      <MotionMain className="h-full flex flex-col min-w-0 overflow-hidden">
        <TopHeader
          compact
          searchPlaceholder="Search conversations..."
          searchQuery={searchQuery}
          onSearchChange={onSearchChange}
          notificationCount={notificationCount}
          onClearNotifications={onClearNotifications}
          onOpenMembers={() => onNavigate('crew')}
          onStartMeeting={onStartMeeting}
        />

        <section
          aria-label="Direct messages"
          className="flex-1 min-h-0 flex flex-col overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
        >
          <div className="flex items-center justify-between gap-gutter-sm">
            <h1 className="font-headline text-headline-lg text-dark-on-surface">Inbox</h1>
          </div>

          {/* Compact horizontal recent/recently online avatar row */}
          <div
            aria-label="Recent direct messages"
            className="flex items-center gap-5 overflow-x-auto py-1 mb-3 pb-3 border-b border-white/5"
          >
            {directThreads.map((item) => {
              const isSelected = selectedItem?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelect(item.id)}
                  aria-pressed={isSelected}
                  title={`${item.senderName} · ${presenceOf(item).label}`}
                  className="flex flex-col items-center gap-0.5 shrink-0 group"
                >
                  <span
                    className={`relative rounded-xl p-0.5 transition-colors ${
                      isSelected
                        ? 'ring-2 ring-dark-secondary'
                        : 'ring-0 group-hover:ring-2 group-hover:ring-dark-outline-variant/60'
                    }`}
                  >
                    {renderAvatar(item, 'w-11 h-11', 'rounded-xl')}
                    {item.unread && !mutedIds.includes(item.id) && (
                      <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-dark-secondary ring-2 ring-dark-surface-container-low" />
                    )}
                    <span
                      className={`absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full ring-2 ring-dark-surface-container-low ${PRESENCE_DOT[statusOf(item)]}`}
                      aria-label={presenceOf(item).label}
                    />
                  </span>
                  <span
                    className={`font-label text-label-sm max-w-[60px] truncate ${
                      isSelected ? 'text-dark-on-surface' : 'text-dark-on-surface-variant'
                    }`}
                  >
                    {item.senderName.split(' ')[0]}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Active conversation thread — expands across center pane */}
          <div className="flex-1 min-h-0 flex flex-col gap-gutter-sm">
              {/* Active conversation header */}
              {selectedItem && (
                <div className="flex items-center gap-gutter-sm pb-gutter-sm border-b border-dark-outline-variant/40">
                  {renderAvatar(selectedItem, 'w-9 h-9')}
                  <div className="flex-1 min-w-0 flex flex-col">
                    <span className="font-title text-title-md text-dark-on-surface truncate">
                      {selectedItem.senderName}
                    </span>
                    <span className="inline-flex items-center gap-gutter-xs">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          selectedItem.isGroup ? 'bg-dark-secondary' : PRESENCE_DOT[statusOf(selectedItem)]
                        }`}
                        aria-hidden="true"
                      />
                      <span className="font-label text-label-sm text-dark-on-surface-variant">
                        {selectedItem.isGroup ? 'Group chat' : presenceOf(selectedItem).label}
                      </span>
                      {mutedIds.includes(selectedItem.id) && (
                        <Icon
                          name="notifications_off"
                          size={12}
                          className="text-dark-on-surface-variant"
                        />
                      )}
                    </span>
                  </div>

                  <div className="relative flex items-center gap-gutter-xs shrink-0">
                    {(menuOpen || themePanelOpen) && (
                      <div
                        aria-hidden="true"
                        className="fixed inset-0 z-20"
                        onPointerDown={() => {
                          setMenuOpen(false);
                          setThemePanelOpen(false);
                        }}
                      />
                    )}
                    <button
                      type="button"
                      onClick={handleVoiceCall}
                      disabled={selectedBlocked}
                      aria-label="Start voice call"
                      title={selectedBlocked ? 'Accept friend request first to call' : 'Voice call'}
                      className="w-8 h-8 rounded-lg bg-dark-surface-container clay-pill text-dark-secondary hover:text-dark-on-surface flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Icon name="call" size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={handleVideoCall}
                      disabled={selectedBlocked}
                      aria-label="Start video call"
                      title={selectedBlocked ? 'Accept friend request first to call' : 'Video call'}
                      className="w-8 h-8 rounded-lg bg-dark-surface-container clay-pill text-dark-secondary hover:text-dark-on-surface flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Icon name="videocam" size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMenuOpen((open) => !open)}
                      aria-label="Conversation options"
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      className="w-8 h-8 rounded-lg bg-dark-surface-container clay-pill text-dark-secondary hover:text-dark-on-surface flex items-center justify-center"
                    >
                      <Icon name="more_vert" size={16} />
                    </button>

                    {menuOpen && (
                      <div
                        role="menu"
                        aria-label="Conversation options"
                        className="absolute right-0 top-full mt-1 z-30 w-52 p-gutter-xs rounded-xl bg-dark-surface-container-high clay-panel shadow-lg flex flex-col"
                      >
                        <button
                          role="menuitem"
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            setThemePanelOpen(true);
                          }}
                          className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
                        >
                          <Icon name="palette" size={16} className="text-dark-on-surface-variant" />
                          <span className="font-label text-label-md text-dark-on-surface">
                            Chat Theme
                          </span>
                        </button>
                        <button
                          role="menuitem"
                          type="button"
                          onClick={handleMarkRead}
                          className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
                        >
                          <Icon name="done_all" size={16} className="text-dark-on-surface-variant" />
                          <span className="font-label text-label-md text-dark-on-surface">
                            Mark as read
                          </span>
                        </button>
                        <button
                          role="menuitem"
                          type="button"
                          onClick={() => {
                            toggleMute(selectedItem.id);
                            setMenuOpen(false);
                          }}
                          className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
                        >
                          <Icon
                            name={mutedIds.includes(selectedItem.id) ? 'notifications' : 'notifications_off'}
                            size={16}
                            className="text-dark-on-surface-variant"
                          />
                          <span className="font-label text-label-md text-dark-on-surface">
                            {mutedIds.includes(selectedItem.id)
                              ? 'Unmute conversation'
                              : 'Mute conversation'}
                          </span>
                        </button>
                        <button
                          role="menuitem"
                          type="button"
                          onClick={handleVoiceCall}
                          className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
                        >
                          <Icon name="call" size={16} className="text-dark-on-surface-variant" />
                          <span className="font-label text-label-md text-dark-on-surface">
                            Voice call
                          </span>
                        </button>
                        <button
                          role="menuitem"
                          type="button"
                          onClick={handleVideoCall}
                          className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
                        >
                          <Icon name="videocam" size={16} className="text-dark-on-surface-variant" />
                          <span className="font-label text-label-md text-dark-on-surface">
                            Video call
                          </span>
                        </button>
                      </div>
                    )}

                    {themePanelOpen && selectedItem && (
                      <div
                        role="dialog"
                        aria-label="Chat theme"
                        className="absolute right-0 top-full mt-1 z-40 w-[22rem] max-h-[68vh] overflow-y-auto p-gutter-sm rounded-xl bg-dark-surface-container-high clay-panel shadow-lg flex flex-col gap-gutter-sm"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-title text-title-md text-dark-on-surface">
                            Chat Theme
                          </span>
                          <button
                            type="button"
                            onClick={() => setThemePanelOpen(false)}
                            aria-label="Close theme panel"
                            className="w-6 h-6 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface"
                          >
                            <Icon name="close" size={14} />
                          </button>
                        </div>

                        <div className="flex flex-col gap-gutter-xs">
                          <span className="font-label text-label-sm text-dark-on-surface-variant">
                            Presets
                          </span>
                          <div className="grid grid-cols-2 gap-gutter-xs">
                            {CHAT_THEME_PRESETS.map((presetItem) => (
                              <button
                                key={presetItem.id}
                                type="button"
                                onClick={() => applyPreset(presetItem.id)}
                                className="flex items-center gap-gutter-xs px-gutter-sm py-1 rounded-lg bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-on-surface text-left"
                              >
                                <span
                                  className="w-3 h-3 rounded-full border border-white/20 shrink-0"
                                  style={{ backgroundColor: presetItem.theme.bubbleColor }}
                                />
                                <span className="font-label text-label-sm truncate">
                                  {presetItem.name}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>

                        <div className="flex flex-col gap-gutter-xs">
                          <span className="font-label text-label-sm text-dark-on-surface-variant">
                            Sent bubble color
                          </span>
                          <div className="flex items-center gap-gutter-xs flex-wrap">
                            {BUBBLE_SWATCHES.map((swatch) => (
                              <button
                                key={swatch}
                                type="button"
                                aria-label={`Use ${swatch}`}
                                onClick={() => updateTheme({ bubbleColor: swatch })}
                                className={`w-5 h-5 rounded-full border ${
                                  theme.bubbleColor.toLowerCase() === swatch
                                    ? 'border-dark-on-surface'
                                    : 'border-white/15'
                                }`}
                                style={{ backgroundColor: swatch }}
                              />
                            ))}
                            <label className="inline-flex items-center gap-1 cursor-pointer">
                              <input
                                type="color"
                                value={theme.bubbleColor}
                                onChange={(event) =>
                                  updateTheme({ bubbleColor: event.target.value })
                                }
                                aria-label="Custom sent bubble color"
                                className="w-6 h-6 rounded-md bg-transparent border border-dark-outline-variant p-0 cursor-pointer"
                              />
                              <span className="font-label text-label-sm text-dark-on-surface-variant">
                                Custom
                              </span>
                            </label>
                          </div>
                          <span
                            className="self-start px-gutter-sm py-0.5 rounded-full font-label text-label-sm"
                            style={{
                              backgroundColor: theme.bubbleColor,
                              color: readableTextColor(theme.bubbleColor),
                            }}
                          >
                            Text stays readable
                          </span>
                        </div>

                        <div className="flex flex-col gap-gutter-xs">
                          <span className="font-label text-label-sm text-dark-on-surface-variant">
                            Chat backdrop
                          </span>
                          <div className="flex items-center gap-1">
                            {(['solid', 'gradient', 'image'] as const).map((bgType) => (
                              <button
                                key={bgType}
                                type="button"
                                onClick={() => updateTheme({ bgType })}
                                className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm capitalize ${
                                  theme.bgType === bgType
                                    ? 'bg-dark-primary-container text-dark-on-primary-container'
                                    : 'bg-dark-surface-container text-dark-on-surface-variant'
                                }`}
                              >
                                {bgType}
                              </button>
                            ))}
                          </div>

                          {theme.bgType === 'solid' && (
                            <label className="flex items-center justify-between gap-gutter-sm">
                              <span className="font-label text-label-sm text-dark-on-surface-variant">
                                Tint
                              </span>
                              <input
                                type="color"
                                value={
                                  theme.bgColor1 === 'transparent' ? '#16151c' : theme.bgColor1
                                }
                                onChange={(event) => updateTheme({ bgColor1: event.target.value })}
                                aria-label="Backdrop color"
                                className="w-7 h-7 rounded-md bg-transparent border border-dark-outline-variant p-0 cursor-pointer"
                              />
                            </label>
                          )}

                          {theme.bgType === 'gradient' && (
                            <div className="flex items-center justify-between gap-gutter-sm">
                              <label className="flex items-center gap-1">
                                <span className="font-label text-label-sm text-dark-on-surface-variant">
                                  Start
                                </span>
                                <input
                                  type="color"
                                  value={
                                    theme.bgColor1 === 'transparent'
                                      ? '#16151c'
                                      : theme.bgColor1
                                  }
                                  onChange={(event) =>
                                    updateTheme({ bgColor1: event.target.value })
                                  }
                                  aria-label="Gradient start color"
                                  className="w-7 h-7 rounded-md bg-transparent border border-dark-outline-variant p-0 cursor-pointer"
                                />
                              </label>
                              <label className="flex items-center gap-1">
                                <span className="font-label text-label-sm text-dark-on-surface-variant">
                                  End
                                </span>
                                <input
                                  type="color"
                                  value={theme.bgColor2}
                                  onChange={(event) => updateTheme({ bgColor2: event.target.value })}
                                  aria-label="Gradient end color"
                                  className="w-7 h-7 rounded-md bg-transparent border border-dark-outline-variant p-0 cursor-pointer"
                                />
                              </label>
                            </div>
                          )}

                          {theme.bgType === 'image' && (
                            <div className="flex flex-col gap-gutter-xs">
                              <input
                                type="text"
                                value={theme.bgImage.startsWith('data:') ? '' : theme.bgImage}
                                onChange={(event) => updateTheme({ bgImage: event.target.value })}
                                placeholder={
                                  theme.bgImage.startsWith('data:')
                                    ? 'Uploaded image'
                                    : 'Image URL...'
                                }
                                aria-label="Background image URL"
                                className="w-full rounded-md bg-dark-surface-container-lowest px-gutter-sm py-1 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none"
                              />
                              <label className="inline-flex items-center gap-1 cursor-pointer font-label text-label-sm text-dark-secondary hover:text-dark-on-surface">
                                <Icon name="upload" size={14} />
                                <span>Upload image</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={handleThemeImage}
                                />
                              </label>
                            </div>
                          )}

                          {themeError && (
                            <span className="font-label text-label-sm text-dark-error">
                              {themeError}
                            </span>
                          )}

                          <label className="flex flex-col gap-0.5">
                            <span className="flex items-center justify-between font-label text-label-sm text-dark-on-surface-variant">
                              <span>Dim overlay</span>
                              <span>{theme.overlayOpacity}%</span>
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={90}
                              value={theme.overlayOpacity}
                              onChange={(event) =>
                                updateTheme({ overlayOpacity: Number(event.target.value) })
                              }
                              aria-label="Dim overlay"
                              className="w-full"
                            />
                          </label>

                          <label className="flex flex-col gap-0.5">
                            <span className="flex items-center justify-between font-label text-label-sm text-dark-on-surface-variant">
                              <span>Blur</span>
                              <span>{theme.blur}px</span>
                            </span>
                            <input
                              type="range"
                              min={0}
                              max={20}
                              value={theme.blur}
                              onChange={(event) => updateTheme({ blur: Number(event.target.value) })}
                              aria-label="Backdrop blur"
                              className="w-full"
                            />
                          </label>
                        </div>

                        <div className="flex flex-col gap-gutter-xs">
                          <span className="font-label text-label-sm text-dark-on-surface-variant">
                            Wallpaper pattern
                          </span>
                          <div className="flex items-center gap-1">
                            {(['none', 'dots', 'grid', 'diagonal'] as const).map((pattern) => (
                              <button
                                key={pattern}
                                type="button"
                                onClick={() => updateTheme({ pattern })}
                                className={`px-gutter-sm py-0.5 rounded-full font-label text-label-sm capitalize ${
                                  theme.pattern === pattern
                                    ? 'bg-dark-primary-container text-dark-on-primary-container'
                                    : 'bg-dark-surface-container text-dark-on-surface-variant'
                                }`}
                              >
                                {pattern}
                              </button>
                            ))}
                          </div>
                          {theme.pattern !== 'none' && (
                            <label className="flex flex-col gap-0.5">
                              <span className="flex items-center justify-between font-label text-label-sm text-dark-on-surface-variant">
                                <span>Pattern opacity</span>
                                <span>{theme.patternOpacity}%</span>
                              </span>
                              <input
                                type="range"
                                min={5}
                                max={60}
                                value={theme.patternOpacity}
                                onChange={(event) =>
                                  updateTheme({ patternOpacity: Number(event.target.value) })
                                }
                                aria-label="Pattern opacity"
                                className="w-full"
                              />
                            </label>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={resetTheme}
                          className="w-full px-gutter-sm py-1 rounded-lg bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-on-surface font-label text-label-md"
                        >
                          Reset Theme
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Conversation thread — full-width with proper left/right alignment */}
              <div className="relative flex-1 min-h-0 rounded-xl overflow-hidden">
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={chatBackdropStyle(theme)}
                />
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundColor: `rgba(0,0,0,${theme.overlayOpacity / 100})`,
                    backdropFilter: theme.blur ? `blur(${theme.blur}px)` : undefined,
                  }}
                />
                {theme.pattern !== 'none' && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={patternStyle(theme)}
                  />
                )}
                <div
                  ref={threadRef}
                  className="relative z-10 h-full flex flex-col overflow-y-auto px-gutter-md py-gutter-sm"
                >
                {selectedItem ? (
                  <div className="flex w-full flex-col gap-gutter-xs">
                    {renderBubble({
                      id: selectedItem.detailId ?? `${selectedItem.id}-message`,
                      author: selectedItem.detailAuthor ?? selectedItem.senderName,
                      timestamp: selectedItem.timestamp,
                      text: selectedItem.detailText,
                      mine: isCurrentUser(selectedItem.detailAuthor ?? selectedItem.senderName),
                      avatar: selectedItem.detailAvatar ?? selectedItem.senderAvatar,
                      userId: selectedItem.detailUserId ?? selectedItem.senderUserId,
                      avatarUpdatedAt:
                        selectedItem.detailAvatarUpdatedAt ?? selectedItem.senderAvatarUpdatedAt,
                      kind: selectedItem.detailKind,
                      callStatus: selectedItem.detailCallStatus,
                      initials: selectedItem.detailInitials ?? selectedItem.senderInitials,
                      createdAt: selectedItem.detailCreatedAt,
                      edited: selectedItem.detailEdited,
                      deleted: selectedItem.detailDeleted,
                      replyTo: selectedItem.detailReplyTo,
                      attachment: selectedItem.detailAttachment,
                    })}
                    {selectedItem.replies.map((rep) =>
                      renderBubble({
                        id: rep.id,
                        author: rep.author,
                        timestamp: rep.timestamp,
                        text: rep.text,
                        mine: isCurrentUser(rep.author),
                        avatar: rep.authorAvatar,
                        userId: rep.authorUserId,
                        avatarUpdatedAt: rep.authorAvatarUpdatedAt,
                        kind: rep.kind,
                        callStatus: rep.callStatus,
                        fallbackAvatar: selectedItem.senderAvatar,
                        initials: rep.authorInitials,
                        createdAt: rep.createdAt,
                        edited: rep.edited,
                        deleted: rep.deleted,
                        pending: rep.pending,
                        failed: rep.failed,
                        replyTo: rep.replyTo,
                        attachment: rep.attachment,
                      })
                    )}
                  </div>
                ) : (
                  <p className="font-body text-body-md text-dark-on-surface-variant">
                    No conversations yet. Add a friend to start a live DM.
                  </p>
                )}
                {themeNotice && (
                  <div
                    key={themeNotice.id}
                    className="mx-auto mt-gutter-sm px-gutter-sm py-0.5 rounded-full bg-dark-surface-container-high/85 text-dark-on-surface-variant font-label text-label-sm clay-pill"
                  >
                    {themeNotice.text}
                  </div>
                )}
                </div>
              </div>

              {/* Message composer — structure unchanged */}
              <div className="shrink-0 w-full flex flex-col gap-gutter-xs">
                {selectedBlocked && (
                  <p className="px-gutter-sm py-2 rounded-xl bg-dark-surface-container-high clay-inset font-body text-body-sm text-dark-on-surface-variant">
                    Accept friend request first to message or call — send a request from Friends.
                  </p>
                )}
                {replyTarget && (
                  <div className="flex items-center justify-between gap-gutter-sm px-gutter-sm py-1 rounded-lg bg-dark-surface-container-high clay-pill border-l-2 border-dark-secondary">
                    <div className="min-w-0">
                      <span className="block font-label text-label-sm text-dark-secondary truncate">
                        Replying to {replyTarget.author}
                      </span>
                      <span className="block font-body text-body-sm text-dark-on-surface-variant truncate">
                        {replyTarget.text}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyTarget(null)}
                      aria-label="Cancel reply"
                      className="w-6 h-6 rounded-md flex items-center justify-center text-dark-on-surface-variant hover:text-dark-on-surface shrink-0"
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                )}
                <div
                  className={`relative flex flex-col gap-gutter-xs ${
                    dragging ? 'rounded-xl ring-2 ring-dark-secondary/60' : ''
                  }`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    if (event.dataTransfer.files.length > 0) addFiles(event.dataTransfer.files);
                  }}
                >
                  {pending.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto py-1">
                      {pending.map((item) => (
                        <div
                          key={item.id}
                          className="relative shrink-0 rounded-lg overflow-hidden bg-dark-surface-container-high clay-pill"
                        >
                          {item.kind === 'image' ? (
                            <img
                              src={item.url}
                              alt={item.file.name}
                              className="w-14 h-14 object-cover"
                            />
                          ) : (
                            <span className="flex items-center gap-1 px-gutter-sm py-1 font-label text-label-sm text-dark-on-surface-variant max-w-[150px]">
                              <Icon
                                name={
                                  item.kind === 'video'
                                    ? 'movie'
                                    : item.kind === 'audio'
                                      ? 'graphic_eq'
                                      : 'description'
                                }
                                size={14}
                                className="shrink-0"
                              />
                              <span className="truncate">{item.file.name}</span>
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => removePending(item.id)}
                            aria-label={`Remove ${item.file.name}`}
                            className="absolute top-0 right-0 w-4 h-4 rounded-bl-md bg-dark-surface-container-lowest/90 text-dark-on-surface-variant flex items-center justify-center"
                          >
                            <Icon name="close" size={10} />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {recording && (
                    <div className="flex items-center gap-gutter-sm px-gutter-sm py-1 rounded-xl bg-dark-surface-container-high clay-pill">
                      <span className="w-2 h-2 rounded-full bg-dark-error animate-pulse" />
                      <span className="font-mono text-mono-sm text-dark-on-surface tabular-nums">
                        {formatDuration(recordSec)}
                      </span>
                      <span className="flex items-end gap-0.5 h-4" aria-hidden="true">
                        {[6, 10, 14, 8, 12, 16, 9, 12, 7, 14, 10, 6].map((height, index) => (
                          <span
                            key={index}
                            className="w-0.5 rounded-full bg-dark-secondary/80 animate-pulse"
                            style={{ height: `${height}px`, animationDelay: `${index * 60}ms` }}
                          />
                        ))}
                      </span>
                      <span className="font-label text-label-sm text-dark-on-surface-variant">
                        Recording…
                      </span>
                      <span className="ml-auto flex items-center gap-1">
                        <button
                          type="button"
                          onClick={cancelRecording}
                          className="px-gutter-sm py-0.5 rounded-md bg-dark-surface-container text-dark-on-surface-variant font-label text-label-sm"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={finishRecording}
                          className="px-gutter-sm py-0.5 rounded-md bg-dark-primary-container text-dark-on-primary-container clay-btn-primary font-label text-label-sm"
                        >
                          Send
                        </button>
                      </span>
                    </div>
                  )}

                  {composerError && (
                    <span className="font-label text-label-sm text-dark-error">{composerError}</span>
                  )}

                  {plusOpen && (
                    <div className="absolute bottom-full left-0 mb-2 z-30 w-56 p-gutter-xs rounded-xl bg-dark-surface-container-high clay-panel shadow-lg flex flex-col">
                      <button
                        type="button"
                        onClick={() => {
                          setPlusOpen(false);
                          photoInputRef.current?.click();
                        }}
                        className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
                      >
                        <Icon name="photo_library" size={16} className="text-dark-on-surface-variant" />
                        <span className="font-label text-label-md text-dark-on-surface">
                          Photos &amp; videos
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPlusOpen(false);
                          fileInputRef.current?.click();
                        }}
                        className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
                      >
                        <Icon name="description" size={16} className="text-dark-on-surface-variant" />
                        <span className="font-label text-label-md text-dark-on-surface">
                          Document / file
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={takeSnapshot}
                        className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
                      >
                        <Icon name="screenshot" size={16} className="text-dark-on-surface-variant" />
                        <span className="font-label text-label-md text-dark-on-surface">
                          Quick snapshot
                        </span>
                      </button>
                    </div>
                  )}

                  {emojiOpen && (
                    <div className="absolute bottom-full right-0 mb-2 z-30 w-64 p-gutter-sm rounded-xl bg-dark-surface-container-high clay-panel shadow-lg grid grid-cols-8 gap-1">
                      {EMOJI_CHOICES.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => insertEmoji(emoji)}
                          className="w-6 h-6 rounded flex items-center justify-center text-base hover:bg-dark-surface-container"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  )}

                  {gifOpen && (
                    <div className="absolute bottom-full right-0 mb-2 z-30 w-72 p-gutter-sm rounded-xl bg-dark-surface-container-high clay-panel shadow-lg flex flex-col gap-gutter-xs">
                      <input
                        type="text"
                        value={gifQuery}
                        onChange={(event) => setGifQuery(event.target.value)}
                        placeholder="Search GIFs..."
                        aria-label="Search GIFs"
                        className="w-full rounded-md bg-dark-surface-container-lowest px-gutter-sm py-1 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none"
                      />
                      <div className="grid grid-cols-3 gap-1 max-h-56 overflow-y-auto">
                        {visibleGifs.map((gif) => (
                          <button
                            key={gif.id}
                            type="button"
                            onClick={() => sendGif(gif)}
                            aria-label={`Send ${gif.name} GIF`}
                            className="rounded-md overflow-hidden bg-dark-surface-container"
                          >
                            <img
                              src={gif.url}
                              alt={gif.name}
                              loading="lazy"
                              className="w-full h-16 object-cover"
                            />
                          </button>
                        ))}
                        {visibleGifs.length === 0 && (
                          <span className="col-span-3 font-label text-label-sm text-dark-on-surface-variant">
                            No GIFs found.
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  <form
                    onSubmit={handleSendMessage}
                    aria-disabled={selectedBlocked}
                    className={`flex items-center gap-gutter-xs p-gutter-xs rounded-xl bg-dark-surface-container-lowest clay-inset ${
                      selectedBlocked ? 'pointer-events-none opacity-50' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPlusOpen((open) => !open);
                        setEmojiOpen(false);
                        setGifOpen(false);
                      }}
                      aria-label="Add attachment"
                      aria-expanded={plusOpen}
                      className="w-8 h-8 rounded-full bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-on-surface flex items-center justify-center shrink-0"
                    >
                      <Icon name="add" size={18} />
                    </button>
                    <input
                      ref={inputRef}
                      type="text"
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      onPaste={handlePaste}
                      placeholder={
                        selectedItem
                          ? `Message ${selectedItem.senderName.split(' ')[0]}...`
                          : 'Select a user...'
                      }
                      aria-label="Message"
                      disabled={!selectedItem}
                      className="flex-1 min-w-0 bg-transparent border-0 px-gutter-sm py-1.5 font-body text-body-sm text-dark-on-surface placeholder:text-dark-on-surface-variant focus:outline-none focus:ring-0 disabled:cursor-not-allowed"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setEmojiOpen((open) => !open);
                        setPlusOpen(false);
                        setGifOpen(false);
                      }}
                      aria-label="Insert emoji"
                      aria-expanded={emojiOpen}
                      className="w-7 h-7 rounded-md text-base leading-none flex items-center justify-center shrink-0 hover:bg-dark-surface-container"
                    >
                      😊
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setGifOpen((open) => !open);
                        setPlusOpen(false);
                        setEmojiOpen(false);
                      }}
                      aria-label="Send a GIF"
                      aria-expanded={gifOpen}
                      className="px-1 h-6 rounded-md border border-dark-outline-variant/60 font-label text-[10px] tracking-wide text-dark-on-surface-variant hover:text-dark-on-surface shrink-0"
                    >
                      GIF
                    </button>
                    {draft.trim() || pending.length > 0 ? (
                      <button
                        type="submit"
                        aria-label="Send message"
                        disabled={!selectedItem}
                        className="w-8 h-8 rounded-lg bg-dark-primary-container text-dark-on-primary-container clay-btn-primary flex items-center justify-center shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Icon name="send" size={16} />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={startRecording}
                        aria-label="Record voice note"
                        disabled={!selectedItem || recording}
                        className="w-8 h-8 rounded-lg bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-on-surface flex items-center justify-center shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <Icon name="mic" size={16} />
                      </button>
                    )}
                  </form>

                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    className="hidden"
                    onChange={(event) => {
                      if (event.target.files) addFiles(event.target.files);
                      event.target.value = '';
                    }}
                  />
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(event) => {
                      if (event.target.files) addFiles(event.target.files);
                      event.target.value = '';
                    }}
                  />
                </div>
              </div>
            </div>
          </section>
      </MotionMain>

      {/* RIGHT PANEL — clans, voice channels, online members */}
      <MotionAside
        aria-label="Created groups"
        className="h-full flex flex-col overflow-y-auto rounded-2xl bg-dark-surface-container-low clay-panel p-gutter-md"
      >
        <h2 className="font-headline text-headline-md text-dark-on-surface">Clan</h2>

        <div className="flex flex-col gap-gutter-xs">
          {clans.length === 0 && (
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              No clans created yet.
            </p>
          )}

          {clans.map((item) => {
            const isSelected = selectedItem?.id === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                aria-pressed={isSelected}
                className={`w-full flex items-center gap-gutter-sm p-gutter-xs rounded-xl text-left transition-colors ${
                  isSelected
                    ? 'bg-dark-surface-container-high clay-pill'
                    : 'hover:bg-dark-surface-container'
                }`}
              >
                <span className="relative shrink-0">
                  {renderAvatar(item, 'w-9 h-9')}
                  {item.unread && !mutedIds.includes(item.id) && (
                    <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-dark-secondary ring-2 ring-dark-surface-container-low" />
                  )}
                </span>
                <span className="flex flex-col min-w-0">
                  <span
                    className={`font-title text-title-md truncate ${
                      isSelected ? 'text-dark-on-surface' : 'text-dark-on-surface-variant'
                    }`}
                  >
                    {item.senderName}
                  </span>
                  <span className="font-body text-body-sm text-dark-on-surface-variant truncate">
                    {item.summary}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="pt-gutter-sm border-t border-dark-outline-variant/40 flex flex-col gap-gutter-xs">
          <h3 className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Active Voice Channels
          </h3>
          {zones.length > 0 || voicePresence.length > 0 ? (
            (zones.length > 0 ? zones.slice(0, 6) : []).map((zone) => {
              const joinedHere = voicePresence.filter(
                (person) => person.zoneId === zone.id && person.status === 'joined'
              );
              const isActive = activeVoiceZoneId === zone.id;
              return (
                <div
                  key={zone.id}
                  title={
                    joinedHere.length > 0
                      ? joinedHere.map((person) => person.name).join(', ')
                      : 'No one connected'
                  }
                  className={`flex items-center gap-gutter-xs px-gutter-xs py-1 rounded-lg clay-inset ${
                    isActive
                      ? 'bg-dark-primary-container/20 ring-1 ring-dark-primary/50'
                      : 'bg-dark-surface-container-lowest'
                  }`}
                >
                  <Icon name={zone.icon || 'headphones'} size={14} className="text-dark-secondary shrink-0" />
                  <span className="font-label text-label-md text-dark-on-surface truncate flex-1">
                    {zone.name}
                  </span>
                  <span className="font-mono text-mono-sm text-dark-on-surface-variant tabular-nums">
                    {joinedHere.length}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      isActive
                        ? onLeaveVoiceChannel?.(zone)
                        : onJoinVoiceChannel?.(zone)
                    }
                    className={`shrink-0 rounded-full px-gutter-sm py-0.5 font-label text-label-sm ${
                      isActive
                        ? 'bg-dark-error-container text-dark-on-error-container'
                        : 'bg-dark-surface-container text-dark-on-surface-variant hover:text-dark-on-surface'
                    }`}
                  >
                    {isActive ? 'Leave' : 'Join'}
                  </button>
                </div>
              );
            })
          ) : (
            <p className="font-body text-body-sm text-dark-on-surface-variant px-gutter-xs py-gutter-xs">
              No voice channels yet
            </p>
          )}
        </div>

        <div className="pt-gutter-sm border-t border-dark-outline-variant/40 flex flex-col gap-gutter-xs">
          <h3 className="font-label text-label-sm uppercase tracking-wider text-dark-on-surface-variant">
            Online Clan Members
          </h3>
          {onlineMembers.length === 0 && (
            <p className="font-body text-body-sm text-dark-on-surface-variant">
              No members yet. Add a friend to see live presence here.
            </p>
          )}
          {onlineMembers.slice(0, 8).map((member) => (
            <div key={member.name} className="flex items-center gap-gutter-xs min-w-0">
              <span className="relative shrink-0">
                <UserAvatar
                  userId={member.userId}
                  name={member.name}
                  avatarUrl={member.avatar}
                  avatarUpdatedAt={member.avatarUpdatedAt}
                  initials={member.initials || member.name.slice(0, 2).toUpperCase()}
                  className="w-7 h-7 rounded-full object-cover"
                />
                <span
                  className={`absolute bottom-0 right-0 w-2 h-2 rounded-full ring-2 ring-dark-surface-container-low ${PRESENCE_DOT[member.status]}`}
                  aria-label={member.presence}
                />
              </span>
              <span className="font-body text-body-sm text-dark-on-surface truncate flex-1">
                {member.name}
              </span>
              <span className="font-label text-label-sm text-dark-on-surface-variant shrink-0">
                {member.presence}
              </span>
            </div>
          ))}
        </div>
      </MotionAside>

      {/* Right-click / hover message menu */}
      {menu && (
        <div
          className="fixed inset-0 z-40"
          onPointerDown={() => setMenu(null)}
          onContextMenu={(event) => {
            event.preventDefault();
            setMenu(null);
          }}
        >
          <div
            role="menu"
            aria-label="Message actions"
            onPointerDown={(event) => event.stopPropagation()}
            style={{
              left: Math.min(menu.x, window.innerWidth - 190),
              top: Math.min(menu.y, window.innerHeight - 190),
            }}
            className="fixed w-44 p-gutter-xs rounded-xl bg-dark-surface-container-high clay-panel shadow-lg flex flex-col"
          >
            <button
              role="menuitem"
              type="button"
              onClick={() => startReply(menu.data)}
              className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
            >
              <Icon name="reply" size={15} className="text-dark-on-surface-variant" />
              <span className="font-label text-label-md text-dark-on-surface">Reply</span>
            </button>
            {menu.data.mine && canEdit(menu.data.createdAt) && !menu.data.deleted && (
              <button
                role="menuitem"
                type="button"
                onClick={() => {
                  setEditing({ id: menu.data.id, draft: menu.data.text });
                  setMenu(null);
                }}
                className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
              >
                <Icon name="edit" size={15} className="text-dark-on-surface-variant" />
                <span className="font-label text-label-md text-dark-on-surface">Edit</span>
              </button>
            )}
            {menu.data.mine && !menu.data.deleted && (
              <button
                role="menuitem"
                type="button"
                onClick={() => resendMessage(menu.data.id)}
                className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
              >
                <Icon name="refresh" size={15} className="text-dark-on-surface-variant" />
                <span className="font-label text-label-md text-dark-on-surface">Resend</span>
              </button>
            )}
            {menu.data.mine && !menu.data.deleted && (
              <button
                role="menuitem"
                type="button"
                onClick={() => removeMessage(menu.data.id)}
                className="w-full flex items-center gap-gutter-sm px-gutter-sm py-1.5 rounded-lg hover:bg-dark-surface-container text-left"
              >
                <Icon name="delete" size={15} className="text-dark-error" />
                <span className="font-label text-label-md text-dark-error">Delete</span>
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
};
