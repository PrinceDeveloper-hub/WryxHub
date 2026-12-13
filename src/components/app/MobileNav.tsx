import { Link, useLocation } from "react-router-dom";
import {
  Home,
  MessageSquare,
  Users,
  Compass,
  Calendar,
  Settings,
  Video,
  Menu,
  X,
} from "lucide-react";
import { useState } from "react";
import { useLocalAuth } from "@/components/LocalAuthProvider";
import { signOut } from "@/lib/session";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { to: "/app", label: "Home", icon: Home },
  { to: "/app/messages", label: "Messages", icon: MessageSquare },
  { to: "/app/workspaces", label: "Workspaces", icon: Users },
  { to: "/app/discover", label: "Discover", icon: Compass },
  { to: "/app/meetings", label: "Meetings", icon: Video },
  { to: "/app/calendar", label: "Calendar", icon: Calendar },
  { to: "/app/settings", label: "Settings", icon: Settings },
];

export function MobileNav() {
  const { user } = useLocalAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [showMenu, setShowMenu] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);

  const handleSignOut = () => {
    signOut();
    navigate("/join", { replace: true });
    setShowMenu(false);
    setShowUserMenu(false);
  };

  // Hide mobile nav on admin routes
  if (location.pathname.startsWith("/admin")) {
    return null;
  }

  return (
    <>
      {/* Mobile bottom navigation */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 lg:hidden bg-background border-t border-border"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-4 gap-1 px-2 py-2">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className={cn(
                "flex flex-col items-center gap-1 px-2 py-2 rounded-lg text-xs transition-colors",
                location.pathname === to ? "text-primary" : "text-muted-foreground hover:text-foreground hover:bg-accent"
              )}
            >
              <Icon size={20} strokeWidth={2} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          ))}
        </div>
      </nav>

      {/* Mobile sidebar menu */}
      <div
        className={cn(
          "fixed inset-0 z-50 lg:hidden transition-opacity duration-300",
          showMenu ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
      >
        {/* Backdrop */}
        <div
          className="absolute inset-0 bg-black/50"
          onClick={() => setShowMenu(false)}
          aria-hidden="true"
        />

        {/* Sidebar panel */}
        <aside className="absolute left-0 top-0 bottom-0 w-72 bg-background border-r border-border shadow-xl animate-slide-in">
          <div className="flex items-center justify-between h-16 px-4 border-b border-border">
            <h2 className="font-semibold">Menu</h2>
            <button
              type="button"
              onClick={() => setShowMenu(false)}
              className="p-2 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label="Close menu"
            >
              <X size={20} />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-2">
            {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
              <Link
                key={to}
                to={to}
                onClick={() => setShowMenu(false)}
                className={cn(
                  "flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium transition-colors",
                  location.pathname === to ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                <Icon size={20} strokeWidth={2} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            ))}

            <div className="pt-4 border-t border-border">
              <Link
                to="/app/workspaces/create"
                onClick={() => setShowMenu(false)}
                className="flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
              >
                <svg width={20} height={20} strokeWidth={2} viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
                  <line x1="12" y1="5" x2="12" y2="19" />
                  <line x1="5" y1="12" x2="19" y2="12" />
                </svg>
                <span>Create Workspace</span>
              </Link>
            </div>
          </nav>

          {/* User profile at bottom */}
          <div className="p-3 border-t border-border">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-medium">
                {user?.name?.charAt(0).toUpperCase() ?? "U"}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{user?.name ?? "User"}</p>
                <p className="text-sm text-muted-foreground truncate">{user?.email}</p>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Floating action button for menu */}
      <button
        type="button"
        onClick={() => setShowMenu(true)}
        className="fixed bottom-20 right-4 z-40 lg:hidden w-12 h-12 rounded-full bg-primary text-primary-foreground shadow-lg flex items-center justify-center"
        aria-label="Open menu"
      >
        <Menu size={24} />
      </button>

      {/* Mobile user dropdown (appears above bottom nav) */}
      {showUserMenu && (
        <div
          className="fixed bottom-16 right-4 z-50 lg:hidden w-56 bg-background border border-border rounded-xl shadow-xl animate-slide-up"
          role="menu"
        >
          <div className="p-3 border-b border-border">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-medium">
                {user?.name?.charAt(0).toUpperCase() ?? "U"}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{user?.name ?? "User"}</p>
                <p className="text-sm text-muted-foreground truncate">{user?.email}</p>
              </div>
            </div>
          </div>

          <div className="py-2">
            <div className="px-3 py-1 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              Status
            </div>
            <div className="space-y-1 px-2">
              {[
                { label: "Online", icon: <span className="w-2 h-2 rounded-full bg-green-500" /> },
                { label: "Idle", icon: <span className="w-2 h-2 rounded-full bg-yellow-500" /> },
                { label: "Do Not Disturb", icon: <span className="w-2 h-2 rounded-full bg-red-500" /> },
                { label: "Invisible", icon: <span className="w-2 h-2 rounded-full bg-gray-400" /> },
              ].map((status) => (
                <button
                  key={status.label}
                  type="button"
                  role="menuitem"
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-accent transition-colors"
                >
                  {status.icon}
                  <span>{status.label}</span>
                </button>
              ))}
            </div>

            <div className="border-t border-border my-2" />

            <button
              type="button"
              role="menuitem"
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-accent transition-colors mx-2"
              onClick={() => { setShowUserMenu(false); navigate("/app/settings"); }}
            >
              <Settings size={18} />
              <span>Settings</span>
            </button>
            <button
              type="button"
              role="menuitem"
              className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-destructive hover:bg-destructive/10 transition-colors mx-2"
              onClick={handleSignOut}
            >
              <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}

      {/* User avatar button in bottom bar area */}
      <button
        type="button"
        onClick={() => setShowUserMenu(!showUserMenu)}
        className="fixed bottom-20 left-4 z-40 lg:hidden w-10 h-10 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-medium shadow-lg"
        aria-label="User menu"
        aria-expanded={showUserMenu}
      >
        {user?.name?.charAt(0).toUpperCase() ?? "U"}
      </button>
    </>
  );
}