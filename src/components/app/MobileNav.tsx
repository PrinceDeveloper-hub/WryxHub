import { Link, useLocation, useNavigate } from "react-router-dom";
import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Calendar,
  Compass,
  Home,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  MicOff,
  Plus,
  Settings,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useLocalAuth } from "@/components/LocalAuthProvider";
import { signOut } from "@/lib/session";
import { cn } from "@/lib/utils";
import { BrandMark } from "./BrandMark";
import { InitialsAvatar } from "./InitialsAvatar";
import { ThemeSwitcher } from "./ThemeSwitcher";

const PRIMARY = [
  { to: "/app", label: "Home", icon: Home },
  { to: "/app/messages", label: "Messages", icon: MessageSquare },
  { to: "/app/workspaces", label: "Spaces", icon: Users },
  { to: "/app/meetings", label: "Meetings", icon: Video },
];

const MORE = [
  { to: "/app/discover", label: "Discover", icon: Compass },
  { to: "/app/calendar", label: "Calendar", icon: Calendar },
  { to: "/app/settings", label: "Settings", icon: Settings },
];

export function MobileNav() {
  const { user } = useLocalAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(false);
  const [micMuted, setMicMuted] = useState(true);
  const [deafened, setDeafened] = useState(false);
  const [camOn, setCamOn] = useState(false);

  const isActive = (to: string) =>
    to === "/app" ? location.pathname === "/app" : location.pathname.startsWith(to);

  const handleSignOut = () => {
    signOut();
    setOpen(false);
    navigate("/join", { replace: true });
  };

  return (
    <>
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-app-line bg-app-panel pb-[env(safe-area-inset-bottom)] lg:hidden"
        aria-label="Mobile navigation"
      >
        <div className="grid grid-cols-5 px-1 py-1.5">
          {PRIMARY.map(({ to, label, icon: Icon }) => {
            const active = isActive(to);
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-medium transition-colors",
                  active ? "text-app-text" : "text-app-muted",
                )}
              >
                <span
                  className={cn(
                    "grid h-8 w-10 place-items-center rounded-lg transition-colors",
                    active && "bg-app-accent/15 text-app-accenttext",
                  )}
                >
                  <Icon size={19} />
                </span>
                {label}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            className="flex flex-col items-center gap-1 rounded-xl py-1.5 text-[10px] font-medium text-app-muted"
          >
            <span className="grid h-8 w-10 place-items-center rounded-lg">
              <Menu size={19} />
            </span>
            More
          </button>
        </div>
      </nav>

      <AnimatePresence>
        {open && (
          <motion.div
            className="fixed inset-0 z-50 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
          >
            <button
              type="button"
              className="absolute inset-0 bg-[#08111f]/60 backdrop-blur-sm"
              aria-label="Close menu"
              onClick={() => setOpen(false)}
            />
            <motion.aside
              initial={reduce ? false : { x: "-100%" }}
              animate={{ x: 0 }}
              exit={reduce ? undefined : { x: "-100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 36 }}
              className="absolute inset-y-0 left-0 flex w-[86%] max-w-[320px] flex-col border-r border-app-line bg-app-panel"
              aria-label="Menu"
            >
              <div className="flex h-16 items-center justify-between px-4">
                <span className="flex items-center gap-2.5">
                  <BrandMark size={28} />
                  <span className="text-[15px] font-semibold text-app-text">WryxHub</span>
                </span>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="app-icon-button"
                  aria-label="Close menu"
                >
                  <X size={19} />
                </button>
              </div>

              <div className="mx-3 mb-3 flex items-center gap-3 rounded-xl border border-app-line bg-app-raised px-3 py-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-gradient-to-br from-[#2a5bd7] to-[#0f2a52] text-[12px] font-bold text-white">
                  WH
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold text-app-text">
                    WryxHub HQ
                  </span>
                  <span className="block truncate text-[11px] text-app-text2">24 members</span>
                </span>
              </div>

              <nav className="flex-1 overflow-y-auto px-2">
                {[{ to: "/app", label: "Home", icon: Home }, ...MORE].map(
                  ({ to, label, icon: Icon }) => (
                    <Link
                      key={to}
                      to={to}
                      onClick={() => setOpen(false)}
                      data-active={isActive(to)}
                      className="app-nav-item"
                    >
                      <Icon size={18} />
                      <span>{label}</span>
                    </Link>
                  ),
                )}
                <Link
                  to="/app/workspaces/create"
                  onClick={() => setOpen(false)}
                  className="app-nav-item border-dashed border-app-line text-app-text2"
                >
                  <Plus size={18} />
                  <span>Create Workspace</span>
                </Link>

                <div className="mt-4">
                  <p className="px-3 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-app-muted">
                    Appearance
                  </p>
                  <ThemeSwitcher size="sm" />
                </div>
              </nav>

              <div className="border-t border-app-line p-3">
                <div className="mb-3 flex items-center justify-between rounded-xl border border-app-line bg-app-raised px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => setMicMuted((value) => !value)}
                    aria-pressed={micMuted}
                    aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
                    className={cn(
                      "grid h-9 w-10 place-items-center rounded-lg",
                      micMuted ? "bg-app-danger/10 text-app-danger" : "text-app-text2",
                    )}
                  >
                    {micMuted ? <MicOff size={17} /> : <Mic size={17} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeafened((value) => !value)}
                    aria-pressed={deafened}
                    aria-label={deafened ? "Undeafen" : "Deafen"}
                    className={cn(
                      "grid h-9 w-10 place-items-center rounded-lg",
                      deafened ? "bg-app-danger/10 text-app-danger" : "text-app-text2",
                    )}
                  >
                    {deafened ? <VolumeX size={17} /> : <Volume2 size={17} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCamOn((value) => !value)}
                    aria-pressed={camOn}
                    aria-label={camOn ? "Turn off camera" : "Turn on camera"}
                    className={cn(
                      "grid h-9 w-10 place-items-center rounded-lg",
                      camOn ? "bg-app-accent/15 text-app-accenttext" : "text-app-text2",
                    )}
                  >
                    {camOn ? <Video size={17} /> : <VideoOff size={17} />}
                  </button>
                </div>

                <div className="flex items-center gap-3">
                  <InitialsAvatar name={user?.name ?? "User"} status="online" size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-semibold text-app-text">
                      {user?.name ?? "User"}
                    </p>
                    <p className="truncate text-[11px] text-app-text2">{user?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="app-icon-button text-app-danger"
                    aria-label="Sign out"
                  >
                    <LogOut size={17} />
                  </button>
                </div>
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
