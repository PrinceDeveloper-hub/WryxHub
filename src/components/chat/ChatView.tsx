import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Bell,
  BellOff,
  Camera,
  Check,
  CheckCheck,
  Clock,
  Copy,
  Download,
  FileText,
  Forward,
  Info,
  Lock,
  MapPin,
  MessageSquare,
  Mic2,
  MoreVertical,
  Paperclip,
  Phone,
  Pin,
  Play,
  Reply,
  Search,
  Send,
  Shield,
  Smile,
  Star,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { format } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { getChat, patchChat } from "@/lib/chatStore";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

type MessageStatus = "sending" | "sent" | "delivered" | "read" | "failed";
type MessageType =
  | "text"
  | "image"
  | "video"
  | "audio"
  | "document"
  | "location"
  | "sticker";

interface Reaction {
  emoji: string;
  users: string[];
}

interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  content: string;
  type: MessageType;
  time: Date;
  status: MessageStatus;
  repliedTo?: { senderName: string; content: string; type: MessageType };
  forwarded?: boolean;
  starred?: boolean;
  mediaUrl?: string;
  mediaName?: string;
  mediaSize?: number;
  mediaDuration?: number;
  reactions?: Reaction[];
  isDeleted?: boolean;
  deletedForEveryone?: boolean;
}

interface ChatMeta {
  id: string;
  name: string;
  isGroup: boolean;
  avatar?: string;
  online?: string;
  participants?: { id: string; name: string; avatar?: string; isAdmin?: boolean }[];
}

const CURRENT_USER_ID = "user_1";
const EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "😡", "🙏", "🎉"];

const CHATS: Record<string, ChatMeta> = {
  "1": {
    id: "1",
    name: "Sarah Johnson",
    isGroup: false,
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Sarah",
    online: "online",
    participants: [{ id: "sarah_1", name: "Sarah Johnson" }],
  },
  "2": {
    id: "2",
    name: "Mike Chen",
    isGroup: false,
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Mike",
    online: "last seen 12 minutes ago",
    participants: [{ id: "mike_1", name: "Mike Chen" }],
  },
  "3": {
    id: "3",
    name: "Project Alpha",
    isGroup: true,
    avatar: "https://api.dicebear.com/7.x/avataaars/svg?seed=Project",
    online: "5 participants",
    participants: [
      { id: "alex_1", name: "Alex Rivera", isAdmin: true },
      { id: "sam_1", name: "Sam Taylor" },
      { id: "jordan_1", name: "Jordan Kim" },
      { id: "user_1", name: "You" },
      { id: "sarah_1", name: "Sarah Johnson" },
    ],
  },
};

function seedMessages(chatId: string, chatName: string): ChatMessage[] {
  const base = Date.now() - 60 * 60 * 1000;
  const senderName = chatName;
  return [
    {
      id: "m1",
      senderId: "sarah_1",
      senderName,
      senderAvatar: CHATS[chatId]?.avatar,
      content: "Hey! Are we still meeting at 3pm?",
      type: "text",
      time: new Date(base),
      status: "read",
    },
    {
      id: "m2",
      senderId: CURRENT_USER_ID,
      senderName: "You",
      content: "Yes, see you there! 👍",
      type: "text",
      time: new Date(base + 60_000),
      status: "read",
    },
    {
      id: "m3",
      senderId: "sarah_1",
      senderName,
      senderAvatar: CHATS[chatId]?.avatar,
      content: "Perfect! I'll bring the documents.",
      type: "text",
      time: new Date(base + 120_000),
      status: "read",
      reactions: [{ emoji: "👍", users: [CURRENT_USER_ID] }],
    },
    {
      id: "m4",
      senderId: "sarah_1",
      senderName,
      senderAvatar: CHATS[chatId]?.avatar,
      content: "Meeting notes",
      type: "document",
      time: new Date(base + 180_000),
      status: "read",
      mediaName: "meeting-notes.pdf",
      mediaSize: 2457600,
    },
    {
      id: "m5",
      senderId: CURRENT_USER_ID,
      senderName: "You",
      content: "Thanks! Got it.",
      type: "text",
      time: new Date(base + 240_000),
      status: "delivered",
    },
  ];
}

function formatTime(date: Date) {
  return format(date, "HH:mm");
}

function formatDay(date: Date) {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  if (target.getTime() === today.getTime()) return "Today";
  if (target.getTime() === today.getTime() - 86_400_000) return "Yesterday";
  return format(date, now.getFullYear() === date.getFullYear() ? "MMMM d" : "MMMM d, yyyy");
}

function formatFileSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(seconds: number) {
  const mins = Math.floor(seconds / 60);
  return `${mins}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function uid() {
  return `m_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function ChatView() {
  // The route is /app/messages/:conversationId, so read that exact param. Using a
  // different name silently opened the first conversation for every chat.
  const { conversationId } = useParams<{ conversationId: string }>();
  const chatId = conversationId ?? "";
  const navigate = useNavigate();
  const summary = getChat(chatId);
  const chat: ChatMeta = CHATS[chatId] ?? {
    id: chatId || "1",
    name: summary?.name ?? "Conversation",
    isGroup: summary?.isGroup ?? false,
    avatar: summary?.avatar,
    online: summary?.online ?? "Direct message",
  };

  const [messages, setMessages] = useState<ChatMessage[]>(() => seedMessages(chatId, chat.name));
  const [draft, setDraft] = useState("");
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showChatInfo, setShowChatInfo] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [toast, setToast] = useState("");
  const [muted, setMuted] = useState(false);
  const [disappearing, setDisappearing] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const objectUrls = useRef<string[]>([]);

  useEffect(() => {
    setMessages(seedMessages(chatId, chat.name));
    setSelectionMode(false);
    setSelectedIds([]);
    setReplyingTo(null);
    setEditingMessageId(null);
    setDraft("");
  }, [chatId, chat.name]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, searchQuery]);

  useEffect(() => {
    if (!recording) return;
    const id = setInterval(() => setRecordSeconds((value) => value + 1), 1000);
    return () => clearInterval(id);
  }, [recording]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(""), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    const pending = timers.current;
    const urls = objectUrls.current;
    return () => {
      pending.forEach(clearTimeout);
      // Attachment previews are blob URLs; free them when the chat closes.
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return messages;
    const q = searchQuery.toLowerCase();
    return messages.filter((m) => m.content.toLowerCase().includes(q));
  }, [messages, searchQuery]);

  const grouped = useMemo(() => {
    const groups = new Map<string, ChatMessage[]>();
    filtered.forEach((m) => {
      const key = format(m.time, "yyyy-MM-dd");
      const bucket = groups.get(key) ?? [];
      bucket.push(m);
      groups.set(key, bucket);
    });
    return [...groups.entries()];
  }, [filtered]);

  const starredCount = messages.filter((m) => m.starred).length;
  const matchCount = searchQuery.trim() ? filtered.length : 0;

  function pushMessage(partial: Omit<ChatMessage, "id" | "senderId" | "senderName" | "time" | "status">) {
    const id = uid();
    const message: ChatMessage = {
      ...partial,
      id,
      senderId: CURRENT_USER_ID,
      senderName: "You",
      time: new Date(),
      status: "sending",
    };
    setMessages((prev) => [...prev, message]);
    if (getChat(chatId)) {
      const summary = partial.type === "text" ? partial.content : `[${partial.type}]`;
      patchChat(chatId, {
        lastMessage: { text: summary || "Attachment", time: Date.now(), fromMe: true, status: "sent" },
      });
    }
    const toSent = setTimeout(() => updateMessage(id, { status: "sent" }), 300);
    const toDelivered = setTimeout(() => updateMessage(id, { status: "delivered" }), 900);
    const toRead = setTimeout(() => updateMessage(id, { status: "read" }), 1800);
    timers.current.push(toSent, toDelivered, toRead);
    return id;
  }

  function updateMessage(id: string, patch: Partial<ChatMessage>) {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }

  function sendMessage() {
    const text = draft.trim();
    if (!text && !editingMessageId) return;

    if (editingMessageId) {
      updateMessage(editingMessageId, { content: text });
      setEditingMessageId(null);
      setDraft("");
      setToast("Message edited");
      return;
    }

    pushMessage({
      content: text,
      type: "text",
      repliedTo: replyingTo
        ? {
            senderName: replyingTo.senderId === CURRENT_USER_ID ? "You" : replyingTo.senderName,
            content: replyingTo.content,
            type: replyingTo.type,
          }
        : undefined,
    });
    setDraft("");
    setReplyingTo(null);
    setShowEmojiPicker(false);
    textareaRef.current?.focus();
  }

  function toggleReaction(id: string, emoji: string) {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== id) return m;
        const reactions = [...(m.reactions ?? [])];
        const index = reactions.findIndex((r) => r.emoji === emoji);
        if (index === -1) {
          reactions.push({ emoji, users: [CURRENT_USER_ID] });
        } else {
          const entry = reactions[index];
          const has = entry.users.includes(CURRENT_USER_ID);
          const users = has
            ? entry.users.filter((u) => u !== CURRENT_USER_ID)
            : [...entry.users, CURRENT_USER_ID];
          if (users.length === 0) reactions.splice(index, 1);
          else reactions[index] = { ...entry, users };
        }
        return { ...m, reactions };
      }),
    );
  }

  function toggleStar(id: string) {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, starred: !m.starred } : m)));
    const target = messages.find((m) => m.id === id);
    setToast(target?.starred ? "Removed from starred" : "Added to starred");
  }

  function deleteMessage(id: string, forEveryone: boolean) {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === id
          ? { ...m, isDeleted: true, deletedForEveryone: forEveryone, content: "" }
          : m,
      ),
    );
    setToast(forEveryone ? "Deleted for everyone" : "Deleted for you");
  }

  function forwardMessages(ids: string[]) {
    const originals = messages.filter((m) => ids.includes(m.id));
    if (originals.length === 0) return;
    originals.forEach((m) => {
      pushMessage({
        content: m.content,
        type: m.type,
        forwarded: true,
        mediaName: m.mediaName,
        mediaSize: m.mediaSize,
        mediaUrl: m.mediaUrl,
        mediaDuration: m.mediaDuration,
      });
    });
    setSelectionMode(false);
    setSelectedIds([]);
    setToast(`Forwarded ${originals.length} message${originals.length > 1 ? "s" : ""}`);
  }

  function copyMessage(content: string) {
    if (!content) return;
    void navigator.clipboard?.writeText(content);
    setToast("Copied to clipboard");
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function startReply(message: ChatMessage) {
    setReplyingTo(message);
    setSelectionMode(false);
    textareaRef.current?.focus();
  }

  function handleFiles(files: FileList | null, kind: "image" | "video" | "document") {
    if (!files || files.length === 0) return;
    const file = files[0];
    const mediaUrl = URL.createObjectURL(file);
    objectUrls.current.push(mediaUrl);
    pushMessage({
      content: kind === "document" ? "" : file.name,
      type: kind,
      mediaUrl,
      mediaName: file.name,
      mediaSize: file.size,
    });
    setShowAttachMenu(false);
  }

  function finishRecording(send: boolean) {
    const seconds = recordSeconds;
    setRecording(false);
    setRecordSeconds(0);
    if (!send || seconds < 1) return;
    pushMessage({
      content: "",
      type: "audio",
      mediaName: "Voice message",
      mediaDuration: seconds,
    });
  }

  function openChatInfo() {
    setShowChatInfo(true);
  }

  const selectionBar = selectionMode ? (
    <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-accent">
      <span className="text-sm font-medium">{selectedIds.length} selected</span>
      <div className="flex-1" />
      <Button
        variant="ghost"
        size="sm"
        className="gap-1"
        disabled={selectedIds.length === 0}
        onClick={() => forwardMessages(selectedIds)}
      >
        <Forward size={14} /> Forward
      </Button>
      <Button
        variant="ghost"
        size="sm"
        className="gap-1 text-destructive"
        disabled={selectedIds.length === 0}
        onClick={() => {
          selectedIds.forEach((id) => deleteMessage(id, false));
          setSelectionMode(false);
          setSelectedIds([]);
        }}
      >
        <Trash2 size={14} /> Delete
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Cancel selection"
        onClick={() => {
          setSelectionMode(false);
          setSelectedIds([]);
        }}
      >
        <X size={18} />
      </Button>
    </div>
  ) : null;

  return (
    <div className="flex-1 flex flex-col min-w-0 bg-background">
      <header className="flex items-center justify-between gap-2 h-16 px-3 sm:px-4 border-b border-border bg-background/95 backdrop-blur sticky top-0 z-10">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 lg:hidden"
            aria-label="Back to chats"
            onClick={() => navigate("/app/messages")}
          >
            <ArrowLeft size={20} />
          </Button>
          <Avatar className="h-10 w-10 shrink-0">
            <AvatarImage src={chat.avatar} alt={chat.name} />
            <AvatarFallback>{chat.name.charAt(0)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="font-medium truncate flex items-center gap-1">
              {chat.name}
              {chat.isGroup && <span className="text-xs text-muted-foreground">(group)</span>}
            </p>
            <p className="text-xs text-muted-foreground truncate">{chat.online}</p>
          </div>
        </div>

        <div className="flex items-center gap-0.5">
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Voice call">
                  <Phone size={18} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Voice call</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Video call">
                  <Video size={18} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Video call</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <TooltipProvider>
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Search in chat"
                  onClick={() => setShowSearch((v) => !v)}
                >
                  <Search size={18} />
                </Button>
              </TooltipTrigger>
              <TooltipContent>Search</TooltipContent>
            </Tooltip>
          </TooltipProvider>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Chat menu">
                <MoreVertical size={18} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>{chat.name}</DropdownMenuLabel>
              <DropdownMenuItem onClick={openChatInfo}>
                <Info className="mr-2 h-4 w-4" /> Chat info
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setShowSearch(true)}>
                <Search className="mr-2 h-4 w-4" /> Search
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  setSelectionMode(true);
                  setToast("Select messages to act on");
                }}
              >
                <CheckCheck className="mr-2 h-4 w-4" /> Select messages
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setToast(`${starredCount} starred message(s)`)}>
                <Star className="mr-2 h-4 w-4" /> Starred messages
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => { setMuted((v) => !v); setToast(muted ? "Unmuted" : "Muted"); }}>
                {muted ? <BellOff className="mr-2 h-4 w-4" /> : <Bell className="mr-2 h-4 w-4" />}
                {muted ? "Unmute notifications" : "Mute notifications"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setToast("Chat archived")}>
                <Archive className="mr-2 h-4 w-4" /> Archive chat
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setToast("Chat pinned")}>
                <Pin className="mr-2 h-4 w-4" /> Pin chat
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="text-destructive"
                onClick={() => {
                  setMessages([]);
                  setToast("Chat cleared");
                }}
              >
                <Trash2 className="mr-2 h-4 w-4" /> Clear chat
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {showSearch && (
        <div className="px-4 py-2 border-b border-border bg-background">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              autoFocus
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search in conversation"
              className="pl-9 pr-20"
            />
            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {searchQuery && (
                <span className="text-xs text-muted-foreground">{matchCount} found</span>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label="Close search"
                onClick={() => {
                  setShowSearch(false);
                  setSearchQuery("");
                }}
              >
                <X size={16} />
              </Button>
            </div>
          </div>
        </div>
      )}

      {selectionBar}

      {replyingTo && (
        <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-accent/60">
          <Reply size={16} className="text-primary shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-primary truncate">
              Replying to {replyingTo.senderId === CURRENT_USER_ID ? "yourself" : replyingTo.senderName}
            </p>
            <p className="text-xs text-muted-foreground truncate">
              {replyingTo.type === "text" ? replyingTo.content : `[${replyingTo.type}]`}
            </p>
          </div>
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Cancel reply" onClick={() => setReplyingTo(null)}>
            <X size={16} />
          </Button>
        </div>
      )}

      <ScrollArea className="flex-1">
        <div className="max-w-3xl mx-auto px-3 sm:px-4 py-4 flex flex-col gap-4">
          {grouped.length === 0 && (
            <div className="py-16 text-center text-sm text-muted-foreground">
              {searchQuery ? "No messages match your search." : "No messages yet. Say hello!"}
            </div>
          )}

          {grouped.map(([day, dayMessages]) => (
            <div key={day} className="flex flex-col gap-2">
              <div className="flex justify-center">
                <span className="px-2 py-1 rounded-full bg-accent text-[11px] text-muted-foreground">
                  {formatDay(new Date(day))}
                </span>
              </div>
              <AnimatePresence initial={false}>
                {dayMessages.map((message, index) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    isOwn={message.senderId === CURRENT_USER_ID}
                    showAvatar={index === 0 || dayMessages[index - 1].senderId !== message.senderId}
                    selected={selectedIds.includes(message.id)}
                    selectionMode={selectionMode}
                    onToggleSelect={() => toggleSelect(message.id)}
                    onReply={() => startReply(message)}
                    onForward={() => forwardMessages([message.id])}
                    onDelete={() => deleteMessage(message.id, false)}
                    onDeleteForEveryone={() => deleteMessage(message.id, true)}
                    onStar={() => toggleStar(message.id)}
                    onCopy={() => copyMessage(message.content)}
                    onEdit={() => {
                      setEditingMessageId(message.id);
                      setDraft(message.content);
                      textareaRef.current?.focus();
                    }}
                    onReact={(emoji) => toggleReaction(message.id, emoji)}
                  />
                ))}
              </AnimatePresence>
            </div>
          ))}
          <div ref={bottomRef} />
        </div>
      </ScrollArea>

      {editingMessageId && (
        <div className="flex items-center gap-2 px-4 py-1.5 text-xs bg-primary/10 text-primary border-t border-border">
          <span className="font-medium">Editing message</span>
          <div className="flex-1" />
          <Button
            variant="ghost"
            size="sm"
            className="h-6 text-xs"
            onClick={() => {
              setEditingMessageId(null);
              setDraft("");
            }}
          >
            Cancel
          </Button>
        </div>
      )}

      <div className="border-t border-border bg-background px-2 sm:px-4 py-2.5">
        <div className="max-w-3xl mx-auto flex items-end gap-1.5">
          <DropdownMenu open={showAttachMenu} onOpenChange={setShowAttachMenu}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-10 w-10 shrink-0" aria-label="Attach">
                <Paperclip size={20} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top">
              <DropdownMenuItem onClick={() => imageInputRef.current?.click()}>
                <Camera className="mr-2 h-4 w-4" /> Photo
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => videoInputRef.current?.click()}>
                <Video className="mr-2 h-4 w-4" /> Video
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => docInputRef.current?.click()}>
                <FileText className="mr-2 h-4 w-4" /> Document
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Button
            variant="ghost"
            size="icon"
            className="h-10 w-10 shrink-0"
            aria-label="Emoji"
            onClick={() => setShowEmojiPicker((v) => !v)}
          >
            <Smile size={20} />
          </Button>

          <div className="flex-1 relative">
            <Textarea
              ref={textareaRef}
              rows={1}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  sendMessage();
                }
              }}
              placeholder={recording ? "Recording…" : "Type a message"}
              disabled={recording}
              className="min-h-10 max-h-32 resize-none rounded-xl bg-accent border-0 px-3.5 py-2.5 text-sm"
            />
          </div>

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => handleFiles(event.target.files, "image")}
          />
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            onChange={(event) => handleFiles(event.target.files, "video")}
          />
          <input
            ref={docInputRef}
            type="file"
            className="hidden"
            onChange={(event) => handleFiles(event.target.files, "document")}
          />

          {recording ? (
            <div className="flex items-center gap-2 h-10 pl-3 pr-1 rounded-xl bg-destructive/10 text-destructive">
              <span className="h-2 w-2 rounded-full bg-destructive animate-pulse" />
              <span className="text-sm font-mono">{formatDuration(recordSeconds)}</span>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label="Cancel recording"
                onClick={() => finishRecording(false)}
              >
                <Trash2 size={16} />
              </Button>
              <Button
                size="icon"
                className="h-8 w-8"
                aria-label="Send voice message"
                onClick={() => finishRecording(true)}
              >
                <Send size={16} />
              </Button>
            </div>
          ) : draft.trim() ? (
            <Button size="icon" className="h-10 w-10 shrink-0" aria-label="Send message" onClick={sendMessage}>
              <Send size={18} />
            </Button>
          ) : (
            <Button
              size="icon"
              variant="outline"
              className="h-10 w-10 shrink-0"
              aria-label="Record voice message"
              onClick={() => {
                setRecording(true);
                setRecordSeconds(0);
              }}
            >
              <Mic2 size={18} />
            </Button>
          )}
        </div>

        <AnimatePresence>
          {showEmojiPicker && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 10 }}
              className="max-w-3xl mx-auto mt-2 flex flex-wrap gap-1 rounded-xl border border-border bg-background p-2 shadow-sm"
            >
              {EMOJIS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  className="text-xl rounded-lg px-2 py-1 hover:bg-accent"
                  onClick={() => {
                    setDraft((value) => value + emoji);
                    textareaRef.current?.focus();
                  }}
                >
                  {emoji}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 rounded-full bg-foreground text-background px-4 py-2 text-sm shadow-lg"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showChatInfo && (
          <ChatInfoPanel
            chat={chat}
            muted={muted}
            onToggleMute={() => setMuted((v) => !v)}
            disappearing={disappearing}
            onToggleDisappearing={() => setDisappearing((v) => !v)}
            starredCount={starredCount}
            onClose={() => setShowChatInfo(false)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}

function MessageBubble({
  message,
  isOwn,
  showAvatar,
  selected,
  selectionMode,
  onToggleSelect,
  onReply,
  onForward,
  onDelete,
  onDeleteForEveryone,
  onStar,
  onCopy,
  onEdit,
  onReact,
}: {
  message: ChatMessage;
  isOwn: boolean;
  showAvatar: boolean;
  selected: boolean;
  selectionMode: boolean;
  onToggleSelect: () => void;
  onReply: () => void;
  onForward: () => void;
  onDelete: () => void;
  onDeleteForEveryone: () => void;
  onStar: () => void;
  onCopy: () => void;
  onEdit: () => void;
  onReact: (emoji: string) => void;
}) {
  const [showEmojis, setShowEmojis] = useState(false);

  if (message.isDeleted) {
    return (
      <motion.div
        layout
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className={cn("flex", isOwn ? "justify-end" : "justify-start")}
      >
        <div className="max-w-[75%] px-3.5 py-2 rounded-2xl bg-accent text-sm italic text-muted-foreground flex items-center gap-1.5">
          <AlertCircle size={13} />
          {message.deletedForEveryone ? "This message was deleted" : "You deleted this message"}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      className={cn("group flex gap-2", isOwn && "flex-row-reverse")}
    >
      {selectionMode && (
        <button
          type="button"
          aria-label="Select message"
          onClick={onToggleSelect}
          className={cn(
            "mt-1 h-5 w-5 shrink-0 rounded-full border-2 flex items-center justify-center",
            selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40",
          )}
        >
          {selected && <Check size={12} />}
        </button>
      )}

      {!isOwn && (
        <div className="w-8 shrink-0">
          {showAvatar && (
            <Avatar className="h-8 w-8">
              <AvatarImage src={message.senderAvatar} alt={message.senderName} />
              <AvatarFallback>{message.senderName.charAt(0)}</AvatarFallback>
            </Avatar>
          )}
        </div>
      )}

      <div className={cn("flex flex-col max-w-[75%] min-w-0", isOwn && "items-end")}>
        {!isOwn && showAvatar && (
          <span className="text-[11px] text-muted-foreground mb-0.5 px-1">{message.senderName}</span>
        )}

        {message.forwarded && (
          <span className="text-[11px] text-muted-foreground mb-0.5 flex items-center gap-1 px-1">
            <Forward size={10} /> Forwarded
          </span>
        )}

        {message.repliedTo && (
          <div className="mb-1 max-w-full rounded-lg border-l-2 border-primary bg-primary/10 px-2 py-1 text-xs">
            <p className="font-medium text-primary truncate">{message.repliedTo.senderName}</p>
            <p className="text-muted-foreground truncate">
              {message.repliedTo.type === "text" ? message.repliedTo.content : `[${message.repliedTo.type}]`}
            </p>
          </div>
        )}

        <div
          className={cn(
            "relative rounded-2xl px-3 py-2",
            isOwn ? "bg-primary text-primary-foreground rounded-tr-sm" : "bg-accent rounded-tl-sm",
            selected && "ring-2 ring-primary ring-offset-2 ring-offset-background",
          )}
        >
          <MessageContent message={message} />

          {message.reactions && message.reactions.length > 0 && (
            <div className={cn("mt-1.5 flex flex-wrap gap-1", isOwn && "justify-end")}>
              {message.reactions.map((reaction) => (
                <button
                  key={reaction.emoji}
                  type="button"
                  onClick={() => onReact(reaction.emoji)}
                  className={cn(
                    "flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px]",
                    reaction.users.includes(CURRENT_USER_ID)
                      ? "bg-background/30 text-foreground"
                      : "bg-background/60",
                  )}
                >
                  <span>{reaction.emoji}</span>
                  <span>{reaction.users.length}</span>
                </button>
              ))}
            </div>
          )}

          <div className={cn("mt-1 flex items-center gap-1 text-[10px]", isOwn ? "justify-end" : "justify-start")}>
            <span className={isOwn ? "text-primary-foreground/70" : "text-muted-foreground"}>
              {formatTime(message.time)}
            </span>
            {isOwn && <StatusIcon status={message.status} />}
            {message.starred && <Star size={10} className="text-yellow-400" />}
          </div>
        </div>
      </div>

      {!selectionMode && (
        <div className="relative flex items-center">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                aria-label="Message actions"
                className="h-7 w-7 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
              >
                <MoreVertical size={14} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align={isOwn ? "end" : "start"} className="w-44">
              <DropdownMenuItem onClick={onReply}>
                <Reply className="mr-2 h-4 w-4" /> Reply
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onForward}>
                <Forward className="mr-2 h-4 w-4" /> Forward
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onCopy} disabled={!message.content}>
                <Copy className="mr-2 h-4 w-4" /> Copy
              </DropdownMenuItem>
              {isOwn && message.type === "text" && (
                <DropdownMenuItem onClick={onEdit}>
                  <MessageSquare className="mr-2 h-4 w-4" /> Edit
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => setShowEmojis((v) => !v)}>
                <Smile className="mr-2 h-4 w-4" /> React
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onStar}>
                <Star className="mr-2 h-4 w-4" /> {message.starred ? "Unstar" : "Star"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem className="text-destructive" onClick={onDelete}>
                <Trash2 className="mr-2 h-4 w-4" /> Delete for me
              </DropdownMenuItem>
              {isOwn && (
                <DropdownMenuItem className="text-destructive" onClick={onDeleteForEveryone}>
                  <Trash2 className="mr-2 h-4 w-4" /> Delete for everyone
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>

          <AnimatePresence>
            {showEmojis && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="absolute bottom-full right-0 z-20 mb-1 flex gap-0.5 rounded-full border border-border bg-background p-1 shadow-lg"
              >
                {EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    className="rounded-full px-1 text-lg hover:bg-accent"
                    onClick={() => {
                      onReact(emoji);
                      setShowEmojis(false);
                    }}
                  >
                    {emoji}
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </motion.div>
  );
}

function MessageContent({ message }: { message: ChatMessage }) {
  switch (message.type) {
    case "image":
      return (
        <div className="space-y-1">
          <img
            src={message.mediaUrl}
            alt={message.mediaName ?? "Image"}
            className="max-h-72 w-auto rounded-lg object-cover"
            loading="lazy"
          />
          {message.content && <p className="text-sm">{message.content}</p>}
        </div>
      );
    case "video":
      return (
        <div className="space-y-1">
          <video src={message.mediaUrl} controls className="max-h-72 w-full rounded-lg" />
          {message.content && <p className="text-sm">{message.content}</p>}
        </div>
      );
    case "audio":
      return (
        <div className="flex items-center gap-2.5 w-56">
          <Button variant="secondary" size="icon" className="h-9 w-9 shrink-0" aria-label="Play voice message">
            <Play size={16} />
          </Button>
          <div className="flex-1">
            <div className="h-1 rounded-full bg-current/20">
              <div className="h-full w-0 rounded-full bg-current" />
            </div>
            <p className="mt-1 text-[11px] opacity-80">{formatDuration(message.mediaDuration ?? 0)}</p>
          </div>
        </div>
      );
    case "document":
      return (
        <div className="flex items-center gap-2.5 max-w-xs">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-background/30">
            <FileText size={20} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{message.mediaName ?? "Document"}</p>
            <p className="text-[11px] opacity-80">
              {message.mediaSize ? formatFileSize(message.mediaSize) : "Document"}
            </p>
          </div>
          <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Download document">
            <Download size={16} />
          </Button>
        </div>
      );
    case "location":
      return (
        <div className="flex items-center gap-2 text-sm">
          <MapPin size={16} />
          <span>{message.content || "Shared location"}</span>
        </div>
      );
    case "sticker":
      return <img src={message.mediaUrl} alt="Sticker" className="h-28 w-28 object-contain" />;
    default:
      return <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{message.content}</p>;
  }
}

function StatusIcon({ status }: { status: MessageStatus }) {
  if (status === "sending") return <Clock size={11} className="text-primary-foreground/60" />;
  if (status === "sent") return <Check size={11} className="text-primary-foreground/70" />;
  if (status === "failed") return <AlertCircle size={11} className="text-destructive" />;
  if (status === "read") return <CheckCheck size={11} className="text-sky-300" />;
  return <CheckCheck size={11} className="text-primary-foreground/70" />;
}

function ChatInfoPanel({
  chat,
  muted,
  onToggleMute,
  disappearing,
  onToggleDisappearing,
  starredCount,
  onClose,
}: {
  chat: ChatMeta;
  muted: boolean;
  onToggleMute: () => void;
  disappearing: boolean;
  onToggleDisappearing: () => void;
  starredCount: number;
  onClose: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50"
    >
      <button
        type="button"
        aria-label="Close chat info"
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />
      <motion.aside
        initial={{ x: "100%" }}
        animate={{ x: 0 }}
        exit={{ x: "100%" }}
        transition={{ type: "tween", duration: 0.22 }}
        className="absolute right-0 top-0 bottom-0 flex w-full max-w-sm flex-col border-l border-border bg-background shadow-xl"
      >
        <div className="flex h-16 items-center justify-between border-b border-border px-4">
          <h2 className="font-semibold">Chat info</h2>
          <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
            <X size={18} />
          </Button>
        </div>

        <ScrollArea className="flex-1">
          <div className="space-y-5 p-4">
            <div className="flex flex-col items-center gap-2 text-center">
              <Avatar className="h-20 w-20">
                <AvatarImage src={chat.avatar} alt={chat.name} />
                <AvatarFallback>{chat.name.charAt(0)}</AvatarFallback>
              </Avatar>
              <div>
                <p className="text-lg font-semibold">{chat.name}</p>
                <p className="text-sm text-muted-foreground">
                  {chat.isGroup ? `${chat.participants?.length ?? 0} participants` : chat.online}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-emerald-300/50 bg-emerald-50 p-3 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
              <Shield size={18} className="shrink-0" />
              <div>
                <p className="text-sm font-medium">End-to-end encrypted</p>
                <p className="text-xs opacity-80">Messages and calls stay private to this chat.</p>
              </div>
            </div>

            {chat.isGroup && chat.participants && (
              <div className="space-y-2">
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Participants</p>
                {chat.participants.map((participant) => (
                  <div key={participant.id} className="flex items-center gap-3 rounded-lg px-1 py-1.5">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback>{participant.name.charAt(0)}</AvatarFallback>
                    </Avatar>
                    <span className="flex-1 truncate text-sm">{participant.name}</span>
                    {participant.isAdmin && (
                      <span className="rounded-full bg-accent px-2 py-0.5 text-[10px] text-muted-foreground">Admin</span>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-1">
              <InfoRow icon={<Star size={16} />} label="Starred messages" value={String(starredCount)} />
              <InfoRow
                icon={muted ? <BellOff size={16} /> : <Bell size={16} />}
                label="Notifications"
                value={muted ? "Muted" : "On"}
                onClick={onToggleMute}
              />
              <InfoRow
                icon={<Clock size={16} />}
                label="Disappearing messages"
                value={disappearing ? "On · 24h" : "Off"}
                onClick={onToggleDisappearing}
              />
              <InfoRow icon={<Lock size={16} />} label="Encryption" value="Active" />
            </div>

            <Button variant="destructive" className="w-full gap-2">
              <Trash2 size={16} /> Delete chat
            </Button>
          </div>
        </ScrollArea>
      </motion.aside>
    </motion.div>
  );
}

function InfoRow({
  icon,
  label,
  value,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  onClick?: () => void;
}) {
  const content = (
    <>
      <span className="text-muted-foreground">{icon}</span>
      <span className="flex-1 text-left text-sm">{label}</span>
      <span className="text-xs text-muted-foreground">{value}</span>
    </>
  );

  if (!onClick) {
    return <div className="flex items-center gap-3 rounded-lg px-1 py-2">{content}</div>;
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-lg px-1 py-2 hover:bg-accent"
    >
      {content}
    </button>
  );
}

export default ChatView;
