import { Link, useLocation } from "react-router-dom";
import {
  Home,
  MessageSquare,
  Users,
  Compass,
  Calendar,
  Settings,
  Video,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { useLocalAuth } from "@/components/LocalAuthProvider";

const NAV_ITEMS = [
  { to: "/app", label: "Home", icon: Home },
  { to: "/app/messages", label: "Messages", icon: MessageSquare },
  { to: "/app/workspaces", label: "Workspaces", icon: Users },
  { to: "/app/discover", label: "Discover", icon: Compass },
  { to: "/app/meetings", label: "Meetings", icon: Video },
  { to: "/app/calendar", label: "Calendar", icon: Calendar },
  { to: "/app/settings", label: "Settings", icon: Settings },
];

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const { user } = useLocalAuth();

  return (
    <aside
      className={cn(
        "flex flex-col bg-background border-r border-border transition-all duration-300 ease-out",
        collapsed ? "w-16" : "w-72"
      )}
      aria-label="Main navigation"
    >
      {/* Workspace header */}
      <div className="flex items-center justify-between h-16 px-4 border-b border-border">
        {!collapsed && (
          <Link to="/app/workspaces" className="flex items-center gap-3 flex-1 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center flex-shrink-0">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <circle cx="12" cy="12" r="10" />
                <path d="M8 14s1.5 2 4 2 4-2 4-2" />
                <line x1="9" y1="9" x2="9.01" y2="9" />
                <line x1="15" y1="9" x2="15.01" y2="9" />
              </svg>
            </div>
            <span className="font-semibold truncate">WryxHub HQ</span>
          </Link>
        )}

        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          className={cn(
            "p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-colors flex-shrink-0",
            collapsed && "rotate-180"
          )}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
        >
          {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-1" aria-label="App sections">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className={cn(
              "flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors",
              "hover:bg-accent hover:text-foreground",
              location.pathname === to ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground",
              collapsed && "justify-center"
            )}
            title={collapsed ? label : undefined}
          >
            <Icon size={18} strokeWidth={2} aria-hidden="true" className="flex-shrink-0" />
            {!collapsed && <span className="truncate">{label}</span>}
          </Link>
        ))}

        {/* Create workspace button */}
        {!collapsed && (
          <Link
            to="/app/workspaces/create"
            className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
          >
            <svg width="18" height="18" strokeWidth={2} viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>Create Workspace</span>
          </Link>
        )}
      </nav>

      {/* User profile at bottom */}
      <div className="p-3 border-t border-border">
        {collapsed ? (
          <div className="flex justify-center">
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-medium text-sm">
              {user?.name?.charAt(0).toUpperCase() ?? "U"}
            </div>
          </div>
        ) : (
          <Link to="/app/settings" className="flex items-center gap-3 px-2 py-2 rounded-lg hover:bg-accent transition-colors">
            <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-medium text-sm flex-shrink-0">
              {user?.name?.charAt(0).toUpperCase() ?? "U"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium truncate">{user?.name ?? "User"}</p>
              <p className="text-xs text-muted-foreground truncate">{user?.email}</p>
            </div>
            <svg width="16" height="16" strokeWidth={2} className="text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </Link>
        )}
      </div>
    </aside>
  );
}