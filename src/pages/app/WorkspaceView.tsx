import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { Hash, Megaphone, Mic, MoreHorizontal, Search, Send, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";

type ChannelKind = "text" | "voice" | "announcement";

interface Channel {
  id: string;
  name: string;
  type: ChannelKind;
  category: string;
  unread: number;
  isPrivate?: boolean;
}

interface WorkspaceMessage {
  id: string;
  sender: string;
  content: string;
  time: string;
  own: boolean;
  avatar?: string;
}

const WORKSPACE_NAMES: Record<string, string> = {
  "1": "WryxHub HQ",
  "2": "Design Team",
  "3": "Frontend Engineers",
  "4": "React Developers",
  "5": "TypeScript Tips",
  "6": "Remote Workers",
};

const CATEGORIES = ["GENERAL", "VOICE CHANNELS", "PROJECTS"];

const mockChannels: Channel[] = [
  { id: "ch1", name: "general", type: "text", category: "GENERAL", unread: 3 },
  { id: "ch2", name: "random", type: "text", category: "GENERAL", unread: 0 },
  { id: "ch3", name: "announcements", type: "announcement", category: "GENERAL", unread: 1 },
  { id: "ch4", name: "General Voice", type: "voice", category: "VOICE CHANNELS", unread: 0 },
  { id: "ch5", name: "Music Room", type: "voice", category: "VOICE CHANNELS", unread: 0 },
  { id: "ch6", name: "frontend", type: "text", category: "PROJECTS", unread: 2 },
  { id: "ch7", name: "backend", type: "text", category: "PROJECTS", unread: 0 },
  { id: "ch8", name: "design", type: "text", category: "PROJECTS", unread: 0, isPrivate: true },
];

const seedMessages: WorkspaceMessage[] = [
  {
    id: "1",
    sender: "Maya Okafor",
    content: "Welcome to the general channel! This is where we discuss all things WryxHub.",
    time: "9:00 AM",
    own: false,
    avatar: "MO",
  },
  {
    id: "2",
    sender: "Dev Raman",
    content: "Thanks for setting this up. Looking forward to collaborating!",
    time: "9:15 AM",
    own: false,
    avatar: "DR",
  },
  {
    id: "3",
    sender: "You",
    content: "Excited to be here! 🎉",
    time: "9:20 AM",
    own: true,
  },
  {
    id: "4",
    sender: "Lina Sørensen",
    content: "Don't forget the design review at 3pm today.",
    time: "10:30 AM",
    own: false,
    avatar: "LS",
  },
];

function channelIcon(type: ChannelKind) {
  if (type === "voice") return <Mic size={15} />;
  if (type === "announcement") return <Megaphone size={15} />;
  return <Hash size={15} />;
}

export default function WorkspaceView() {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const [activeChannelId, setActiveChannelId] = useState("ch1");
  const [messages, setMessages] = useState<WorkspaceMessage[]>(seedMessages);
  const [draft, setDraft] = useState("");
  const bottomRef = useRef<HTMLDivElement>(null);

  const workspaceName = (workspaceId && WORKSPACE_NAMES[workspaceId]) || "Workspace";
  const activeChannel = mockChannels.find((channel) => channel.id === activeChannelId);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, activeChannelId]);

  function sendMessage() {
    const text = draft.trim();
    if (!text) return;
    setMessages((prev) => [
      ...prev,
      {
        id: `local-${Date.now()}`,
        sender: "You",
        content: text,
        time: new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
        own: true,
      },
    ]);
    setDraft("");
  }

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      {/* Channel rail */}
      <aside className="hidden w-56 flex-shrink-0 flex-col border-r border-app-line bg-app-panel md:flex">
        <div className="flex h-16 flex-col justify-center border-b border-app-line px-4">
          <p className="truncate text-[13px] font-semibold text-app-text">{workspaceName}</p>
          <p className="text-[11px] text-app-muted">Community canvas</p>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-3" aria-label="Channels">
          {CATEGORIES.map((category) => (
            <div key={category} className="mb-3">
              <p className="mb-1 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-app-muted">
                {category}
              </p>
              {mockChannels
                .filter((channel) => channel.category === category)
                .map((channel) => {
                  const active = channel.id === activeChannelId;
                  return (
                    <button
                      key={channel.id}
                      type="button"
                      onClick={() => setActiveChannelId(channel.id)}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "app-nav-item w-full",
                        active && "bg-app-accent/12 text-app-text",
                      )}
                    >
                      <span className="flex-shrink-0 text-app-muted">{channelIcon(channel.type)}</span>
                      <span className="truncate">{channel.name}</span>
                      {channel.unread > 0 && (
                        <span className="ml-auto grid h-4 min-w-4 place-items-center rounded-full bg-app-accent px-1 text-[10px] font-semibold text-white">
                          {channel.unread}
                        </span>
                      )}
                    </button>
                  );
                })}
            </div>
          ))}
        </nav>
      </aside>

      {/* Channel content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 flex-shrink-0 items-center justify-between border-b border-app-line px-4">
          <div className="flex min-w-0 items-center gap-3">
            {activeChannel && (
              <>
                <span
                  className={cn(
                    "grid h-8 w-8 flex-shrink-0 place-items-center rounded-lg",
                    activeChannel.type === "voice" && "bg-emerald-500/10 text-emerald-500",
                    activeChannel.type === "announcement" && "bg-amber-500/10 text-amber-500",
                    activeChannel.type === "text" && "bg-app-accent/10 text-app-accenttext",
                  )}
                >
                  {channelIcon(activeChannel.type)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-semibold text-app-text">
                    {activeChannel.type === "voice" ? activeChannel.name : `#${activeChannel.name}`}
                  </p>
                  <p className="truncate text-[11px] text-app-muted">{activeChannel.category}</p>
                </div>
              </>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" aria-label="Search channel">
              <Search size={18} />
            </Button>
            <Button variant="ghost" size="icon" aria-label="Channel settings">
              <Settings size={18} />
            </Button>
            <Button variant="ghost" size="icon" aria-label="More channel actions">
              <MoreHorizontal size={18} />
            </Button>
          </div>
        </header>

        <ScrollArea className="min-h-0 flex-1 p-4">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-4">
            {messages.map((message) => (
              <MessageItem key={message.id} message={message} />
            ))}
            <div ref={bottomRef} />
          </div>
        </ScrollArea>

        <div className="flex-shrink-0 border-t border-app-line p-4">
          <form
            className="mx-auto flex w-full max-w-3xl items-end gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage();
            }}
          >
            <div className="relative flex-1">
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder={`Message #${activeChannel?.name ?? "channel"}`}
                aria-label="Message"
                className="min-h-[44px] max-h-40 w-full resize-none rounded-xl border border-[var(--field-line)] bg-[var(--field-bg)] px-4 py-2 text-sm text-foreground outline-none focus:border-accent focus:ring-2 focus:ring-ring"
                rows={1}
              />
            </div>
            <Button type="submit" className="h-10" disabled={!draft.trim()} aria-label="Send message">
              <Send size={18} />
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}

function MessageItem({ message }: { message: WorkspaceMessage }) {
  return (
    <div className={cn("flex gap-2", message.own && "flex-row-reverse")}>
      {!message.own && (
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
          {message.avatar ?? message.sender.charAt(0)}
        </div>
      )}
      <div className={cn("flex max-w-[70%] flex-col", message.own && "items-end")}>
        {!message.own && (
          <p className="mb-1 ml-1 text-xs text-muted-foreground">{message.sender}</p>
        )}
        <div
          className={cn(
            "rounded-2xl px-4 py-2 text-sm",
            message.own
              ? "rounded-tr-sm bg-primary text-primary-foreground"
              : "rounded-tl-sm bg-accent",
          )}
        >
          {message.content}
        </div>
        <p className={cn("mt-1 px-1 text-xs text-muted-foreground", message.own ? "mr-1" : "ml-1")}>
          {message.time}
        </p>
      </div>
      {message.own && (
        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground">
          Y
        </div>
      )}
    </div>
  );
}
