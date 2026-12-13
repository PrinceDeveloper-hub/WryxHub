import { useMemo, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Archive,
  Bell,
  BellOff,
  CheckCheck,
  MessageSquare,
  MoreVertical,
  Pin,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { format, isToday, isYesterday } from "date-fns";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
import { deleteChat, markChatRead, patchChat, useChats, type ChatSummary } from "@/lib/chatStore";

type Filter = "all" | "unread" | "groups";

function formatStamp(time: number) {
  const date = new Date(time);
  if (isToday(date)) return format(date, "HH:mm");
  if (isYesterday(date)) return "Yesterday";
  return format(date, "dd/MM/yyyy");
}

export function ChatInbox() {
  const chats = useChats();
  const location = useLocation();
  const activeId = location.pathname.split("/").pop() ?? "";
  const [query, setQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");

  const visibleChats = useMemo(() => {
    const q = query.trim().toLowerCase();
    return chats
      .filter((chat) => (showArchived ? chat.isArchived : !chat.isArchived))
      .filter((chat) => {
        if (filter === "unread") return chat.unread > 0;
        if (filter === "groups") return chat.isGroup;
        return true;
      })
      .filter(
        (chat) =>
          !q ||
          chat.name.toLowerCase().includes(q) ||
          chat.lastMessage.text.toLowerCase().includes(q),
      )
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.lastMessage.time - a.lastMessage.time;
      });
  }, [chats, query, filter, showArchived]);

  const archivedCount = chats.filter((chat) => chat.isArchived).length;

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <header className="flex h-16 items-center justify-between gap-2 border-b border-border px-4">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-semibold">Chats</h1>
          {showArchived && (
            <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] text-muted-foreground">
              Archived
            </span>
          )}
        </div>
        <div className="flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            aria-label={showSearch ? "Close search" : "Search chats"}
            onClick={() => {
              setShowSearch((value) => !value);
              if (showSearch) setQuery("");
            }}
          >
            {showSearch ? <X size={18} /> : <Search size={18} />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={showArchived ? "Show active chats" : "Show archived chats"}
            onClick={() => setShowArchived((value) => !value)}
            className={cn(showArchived && "text-primary")}
          >
            <Archive size={18} />
            {archivedCount > 0 && !showArchived && (
              <span className="ml-0.5 text-[10px] text-muted-foreground">{archivedCount}</span>
            )}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Chat options">
                <MoreVertical size={18} />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuLabel>Options</DropdownMenuLabel>
              <DropdownMenuItem disabled>New group</DropdownMenuItem>
              <DropdownMenuItem disabled>New contact</DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => setShowArchived((value) => !value)}>
                <Archive className="mr-2 h-4 w-4" />
                {showArchived ? "Show active chats" : "Archived chats"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <AnimatePresence initial={false}>
        {showSearch && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden border-b border-border px-3 py-2"
          >
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <Input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search chats"
                className="pl-9"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex gap-1 border-b border-border px-3 py-2">
        {(
          [
            { id: "all", label: "All" },
            { id: "unread", label: "Unread" },
            { id: "groups", label: "Groups" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={cn(
              "rounded-full px-3 py-1 text-xs font-medium transition-colors",
              filter === tab.id
                ? "bg-primary text-primary-foreground"
                : "bg-accent text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
            {tab.id === "unread" && (
              <span className="ml-1">
                {chats.filter((chat) => !chat.isArchived && chat.unread > 0).length}
              </span>
            )}
          </button>
        ))}
      </div>

      <ScrollArea className="flex-1">
        <div className="flex flex-col">
          {visibleChats.length === 0 && (
            <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
              <MessageSquare size={28} className="text-muted-foreground" />
              <p className="text-sm font-medium">
                {showArchived ? "No archived chats" : "No chats found"}
              </p>
              <p className="text-xs text-muted-foreground">
                {query
                  ? `Nothing matches "${query}".`
                  : showArchived
                    ? "Archived conversations will appear here."
                    : "Start a new conversation to see it here."}
              </p>
            </div>
          )}

          <AnimatePresence initial={false}>
            {visibleChats.map((chat) => (
              <motion.div
                key={chat.id}
                layout
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, height: 0 }}
              >
                <ChatRow chat={chat} active={chat.id === activeId} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </ScrollArea>
    </div>
  );
}

function ChatRow({ chat, active }: { chat: ChatSummary; active: boolean }) {
  const unread = chat.unread > 0 && !chat.isMuted;

  return (
    <div
      className={cn(
        "group relative flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-accent/70",
        active && "bg-accent",
      )}
    >
      <Link
        to={`/app/messages/${chat.id}`}
        onClick={() => markChatRead(chat.id)}
        className="flex min-w-0 flex-1 items-center gap-3"
      >
        <span className="relative shrink-0">
          <Avatar className="h-11 w-11">
            <AvatarImage src={chat.avatar} alt={chat.name} />
            <AvatarFallback>{chat.name.charAt(0)}</AvatarFallback>
          </Avatar>
          {!chat.isGroup && chat.online === "online" && (
            <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-background bg-emerald-500" />
          )}
        </span>

        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1.5">
            <span className={cn("truncate text-sm", unread ? "font-semibold" : "font-medium")}>
              {chat.name}
            </span>
            {chat.isGroup && <Users size={12} className="shrink-0 text-muted-foreground" />}
            {chat.isMuted && <BellOff size={12} className="shrink-0 text-muted-foreground" />}
            {chat.isPinned && <Pin size={11} className="shrink-0 text-muted-foreground" />}
          </span>
          <span className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground">
            {chat.lastMessage.fromMe && (
              <CheckCheck
                size={13}
                className={chat.lastMessage.status === "read" ? "text-sky-500" : ""}
              />
            )}
            <span className={cn("truncate", unread && "text-foreground")}>{chat.lastMessage.text}</span>
          </span>
        </span>

        <span className="flex shrink-0 flex-col items-end gap-1">
          <span className={cn("text-[11px]", unread ? "text-emerald-600" : "text-muted-foreground")}>
            {formatStamp(chat.lastMessage.time)}
          </span>
          {chat.unread > 0 && (
            <span
              className={cn(
                "flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px]",
                chat.isMuted ? "bg-muted text-muted-foreground" : "bg-emerald-500 text-white",
              )}
            >
              {chat.unread}
            </span>
          )}
        </span>
      </Link>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Actions for ${chat.name}`}
            className="absolute right-1 top-1 h-7 w-7 opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
          >
            <MoreVertical size={14} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={() => patchChat(chat.id, { isPinned: !chat.isPinned })}>
            <Pin className="mr-2 h-4 w-4" />
            {chat.isPinned ? "Unpin chat" : "Pin chat"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => patchChat(chat.id, { isMuted: !chat.isMuted })}>
            {chat.isMuted ? <Bell className="mr-2 h-4 w-4" /> : <BellOff className="mr-2 h-4 w-4" />}
            {chat.isMuted ? "Unmute" : "Mute"}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => markChatRead(chat.id)} disabled={chat.unread === 0}>
            <CheckCheck className="mr-2 h-4 w-4" />
            Mark as read
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => patchChat(chat.id, { isArchived: !chat.isArchived })}>
            <Archive className="mr-2 h-4 w-4" />
            {chat.isArchived ? "Unarchive" : "Archive"}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-destructive" onClick={() => deleteChat(chat.id)}>
            <Trash2 className="mr-2 h-4 w-4" />
            Delete chat
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export default ChatInbox;
