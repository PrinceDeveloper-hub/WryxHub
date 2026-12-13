import { Link, useLocation } from "react-router-dom";
import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Compass,
  Home,
  MessageSquare,
  Plus,
  Settings,
  Users,
  Video,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { BrandMark } from "./BrandMark";

type NavItem = { to: string; label: string; icon: typeof Home };

const GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: "Workspace",
    items: [
      { to: "/app", label: "Home", icon: Home },
      { to: "/app/messages", label: "Messages", icon: MessageSquare },
      { to: "/app/workspaces", label: "Workspaces", icon: Users },
      { to: "/app/discover", label: "Discover", icon: Compass },
    ],
  },
  {
    label: "Schedule",
    items: [
      { to: "/app/meetings", label: "Meetings", icon: Video },
      { to: "/app/calendar", label: "Calendar", icon: Calendar },
    ],
  },
  {
    label: "Account",
    items: [{ to: "/app/settings", label: "Settings", icon: Settings }],
  },
];

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const reduce = useReducedMotion();

  const isActive = (to: string) =>
    to === "/app" ? location.pathname === "/app" : location.pathname.startsWith(to);

  return (
    <motion.aside
      initial={false}
      animate={{ width: collapsed ? 78 : 264 }}
      transition={
        reduce
          ? { duration: 0 }
          : { type: "spring", stiffness: 320, damping: 34, mass: 0.9 }
      }
      className="relative hidden flex-shrink-0 flex-col overflow-hidden border-r border-app-line bg-app-panel lg:flex"
      aria-label="Main navigation"
    >
      {/* Brand */}
      <div className="flex h-16 items-center justify-between gap-2 px-3">
        <Link
          to="/app"
          className="flex min-w-0 items-center gap-2.5 rounded-lg px-1 py-1"
          aria-label="WryxHub console home"
        >
          <BrandMark size={30} />
          {!collapsed && (
            <motion.span
              initial={reduce ? false : { opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              className="min-w-0"
            >
              <span className="block truncate text-[15px] font-semibold leading-tight tracking-tight text-app-text">
                WryxHub
              </span>
              <span className="block truncate text-[10px] font-medium uppercase tracking-[0.22em] text-app-muted">
                Console
              </span>
            </motion.span>
          )}
        </Link>

        {!collapsed && (
          <button
            type="button"
            onClick={() => setCollapsed(true)}
            className="app-icon-button flex-shrink-0"
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
          >
            <ChevronLeft size={17} />
          </button>
        )}
      </div>

      {collapsed && (
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="mx-3 mb-2 grid h-8 place-items-center rounded-lg border border-app-line text-app-muted transition-colors hover:bg-app-hover hover:text-app-text"
          aria-label="Expand sidebar"
          title="Expand sidebar"
        >
          <ChevronRight size={16} />
        </button>
      )}

      {/* Workspace identity */}
      {collapsed ? (
        <div className="mx-3 mb-3 flex justify-center">
          <Link
            to="/app/workspaces"
            title="WryxHub HQ"
            className="grid h-10 w-10 place-items-center rounded-xl border border-app-accent/40 bg-gradient-to-br from-[#2a5bd7] to-[#0f2a52] text-[12px] font-bold text-white shadow-[0_12px_26px_-16px_rgba(65,105,245,0.9)]"
          >
            WH
          </Link>
        </div>
      ) : (
        <Link
          to="/app/workspaces"
          className="mx-3 mb-3 flex items-center gap-3 rounded-xl border border-app-line bg-app-raised px-2.5 py-2 transition-colors hover:border-app-accent/40 hover:bg-app-hover"
        >
          <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#2a5bd7] to-[#0f2a52] text-[12px] font-bold text-white">
            WH
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-app-text">
              WryxHub HQ
            </span>
            <span className="block truncate text-[11px] text-app-text2">
              24 members · Private
            </span>
          </span>
        </Link>
      )}

      {/* Navigation */}
      <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2 pb-3" aria-label="App sections">
        {GROUPS.map((group) => (
          <div key={group.label} className="mb-4">
            <p
              className={cn(
                "mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-app-muted",
                collapsed && "sr-only",
              )}
            >
              {group.label}
            </p>
            <div className="space-y-1">
              {group.items.map(({ to, label, icon: Icon }) => {
                const active = isActive(to);
                return (
                  <Link
                    key={to}
                    to={to}
                    data-active={active}
                    aria-current={active ? "page" : undefined}
                    title={collapsed ? label : undefined}
                    className={cn("app-nav-item", collapsed && "justify-center px-0")}
                  >
                    <Icon size={18} strokeWidth={2} aria-hidden="true" className="flex-shrink-0" />
                    {!collapsed && <span className="truncate">{label}</span>}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}

        <Link
          to="/app/workspaces/create"
          title={collapsed ? "Create Workspace" : undefined}
          className={cn(
            "app-nav-item border-dashed border-app-line text-app-text2",
            collapsed && "justify-center px-0",
          )}
        >
          <Plus size={18} strokeWidth={2} aria-hidden="true" className="flex-shrink-0" />
          {!collapsed && <span className="truncate">Create Workspace</span>}
        </Link>
      </nav>

      {/* Footer */}
      {!collapsed && (
        <div className="border-t border-app-line px-4 py-3">
          <div className="flex items-center gap-2 text-[11px] text-app-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]" />
            <span>All systems live</span>
          </div>
        </div>
      )}
    </motion.aside>
  );
}
