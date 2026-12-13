import { Link, useLocation } from "react-router-dom";
import {
  Hash,
  Mic,
  Megaphone,
  MessageSquare,
  Plus,
  ChevronDown,
  ChevronUp,
  Lock,
  Settings,
  MoreHorizontal,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

interface ChannelCategory {
  id: string;
  name: string;
  position: number;
  channels: Channel[];
  collapsed?: boolean;
}

interface Channel {
  id: string;
  name: string;
  type: "text" | "voice" | "announcement" | "forum";
  isPrivate: boolean;
  position: number;
  unreadCount?: number;
  active?: boolean;
}

const mockCategories: ChannelCategory[] = [
  {
    id: "cat1",
    name: "GENERAL",
    position: 0,
    collapsed: false,
    channels: [
      { id: "ch1", name: "general", type: "text", isPrivate: false, position: 0, active: true },
      { id: "ch2", name: "random", type: "text", isPrivate: false, position: 1 },
      { id: "ch3", name: "announcements", type: "announcement", isPrivate: false, position: 2 },
    ],
  },
  {
    id: "cat2",
    name: "VOICE CHANNELS",
    position: 1,
    collapsed: false,
    channels: [
      { id: "ch4", name: "General Voice", type: "voice", isPrivate: false, position: 0 },
      { id: "ch5", name: "Music Room", type: "voice", isPrivate: false, position: 1 },
    ],
  },
  {
    id: "cat3",
    name: "PROJECTS",
    position: 2,
    collapsed: true,
    channels: [
      { id: "ch6", name: "frontend", type: "text", isPrivate: false, position: 0, unreadCount: 3 },
      { id: "ch7", name: "backend", type: "text", isPrivate: false, position: 1 },
      { id: "ch8", name: "design", type: "text", isPrivate: true, position: 2 },
    ],
  },
];

export function ChannelSidebar() {
  const location = useLocation();
  const [categories] = useState<ChannelCategory[]>(mockCategories);

  const activeChannelId = location.pathname.split("/").pop() || "ch1";

  const toggleCategory = (categoryId: string) => {
    // In a real app, this would update localStorage or Convex
    console.log("Toggle category:", categoryId);
  };

  return (
    <aside className="w-72 flex flex-col bg-background border-r border-border overflow-hidden">
      {/* Workspace header with actions */}
      <div className="flex items-center justify-between h-12 px-3 border-b border-border">
        <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider flex-1 truncate">
          WryxHub HQ
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            aria-label="Workspace menu"
          >
            <MoreHorizontal size={16} />
          </button>
          <button
            type="button"
            className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            aria-label="Create channel"
          >
            <Plus size={16} />
          </button>
        </div>
      </div>

      {/* Channel list */}
      <nav className="flex-1 overflow-y-auto px-2 py-2" aria-label="Channels">
        {categories.map((category) => (
          <ChannelCategoryView
            key={category.id}
            category={category}
            activeChannelId={activeChannelId}
            onToggle={() => toggleCategory(category.id)}
          />
        ))}
      </nav>

      {/* Bottom actions */}
      <div className="p-3 border-t border-border space-y-2">
        <Link
          to="/app/workspaces/settings"
          className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent rounded-lg transition-colors"
        >
          <Settings size={16} />
          <span>Workspace Settings</span>
        </Link>
        <Link
          to="/app/workspaces/members"
          className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-accent rounded-lg transition-colors"
        >
          <svg width={16} height={16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
            <circle cx="9" cy="7" r="4" />
            <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
            <path d="M16 3.13a4 4 0 0 1 0 7.75" />
          </svg>
          <span>Members</span>
        </Link>
      </div>
    </aside>
  );
}

function ChannelCategoryView({
  category,
  activeChannelId,
  onToggle,
}: {
  category: ChannelCategory;
  activeChannelId: string;
  onToggle: () => void;
}) {
  return (
    <div className="space-y-1">
      {/* Category header */}
      <button
        type="button"
        onClick={onToggle}
        className="flex items-center gap-2 w-full px-2 py-1.5 text-xs font-semibold text-muted-foreground uppercase tracking-wider hover:text-foreground transition-colors"
        aria-expanded={!category.collapsed}
      >
        {category.collapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
        <span className="flex-1 truncate">{category.name}</span>
        <button
          type="button"
          className="p-1 rounded text-muted-foreground hover:text-foreground hover:bg-accent opacity-0 group-hover:opacity-100 transition-opacity"
          aria-label={`Add channel to ${category.name}`}
        >
          <Plus size={12} />
        </button>
      </button>

      {/* Channels */}
      {!category.collapsed && (
        <ul className="space-y-0.5 pl-2" role="list">
          {category.channels.map((channel) => (
            <ChannelItem
              key={channel.id}
              channel={channel}
              isActive={channel.id === activeChannelId}
            />
          ))}
        </ul>
      )}
    </div>
  );
}

function ChannelItem({ channel, isActive }: { channel: Channel; isActive: boolean }) {
  return (
    <li>
      <Link
        to={`/app/channels/${channel.id}`}
        className={cn(
          "flex items-center gap-2 px-2 py-1.5 rounded-lg text-sm font-medium transition-colors",
          "group relative",
          isActive
            ? "bg-primary/10 text-primary"
            : "text-muted-foreground hover:text-foreground hover:bg-accent",
          channel.unreadCount && "font-semibold"
        )}
        aria-current={isActive ? "page" : undefined}
      >
        {channel.type === "voice" ? (
          <Mic width={16} height={16} strokeWidth={2} className="flex-shrink-0 text-green-500" aria-hidden="true" />
        ) : channel.type === "announcement" ? (
          <Megaphone width={16} height={16} strokeWidth={2} className="flex-shrink-0" aria-hidden="true" />
        ) : channel.type === "forum" ? (
          <MessageSquare width={16} height={16} strokeWidth={2} className="flex-shrink-0" aria-hidden="true" />
        ) : (
          <Hash width={16} height={16} strokeWidth={2} className="flex-shrink-0" aria-hidden="true" />
        )}

        <span className="flex-1 truncate">{channel.name}</span>

        {channel.isPrivate && <Lock size={12} className="flex-shrink-0 opacity-50" />}
        {channel.unreadCount && (
          <span className="flex-shrink-0 px-1.5 py-0.5 text-xs bg-primary text-primary-foreground rounded-full">
            {channel.unreadCount > 9 ? "9+" : channel.unreadCount}
          </span>
        )}
      </Link>
    </li>
  );
}