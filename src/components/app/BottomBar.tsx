import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  Moon,
  Settings,
  Sun,
  User,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useLocalAuth } from "@/components/LocalAuthProvider";
import { toggleTheme, useTheme } from "@/lib/theme";
import { cn } from "@/lib/utils";
import { InitialsAvatar } from "./InitialsAvatar";
import { ThemeSwitcher } from "./ThemeSwitcher";

const STATUS_OPTIONS = [
  { value: "online", label: "Online", color: "bg-emerald-500" },
  { value: "idle", label: "Idle", color: "bg-amber-500" },
  { value: "dnd", label: "Do Not Disturb", color: "bg-rose-500" },
  { value: "offline", label: "Invisible", color: "bg-slate-400" },
];

type Menu = "user" | "notifications" | null;

export function BottomBar() {
  const { user, logout } = useLocalAuth();
  const navigate = useNavigate();
  const reduce = useReducedMotion();
  const theme = useTheme();
  const [menu, setMenu] = useState<Menu>(null);
  const [micMuted, setMicMuted] = useState(true);
  const [deafened, setDeafened] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const [status, setStatus] = useState(STATUS_OPTIONS[0]);
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (barRef.current && !barRef.current.contains(event.target as Node)) setMenu(null);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const handleSignOut = () => {
    logout();
    navigate("/join", { replace: true });
  };

  const panelMotion = {
    initial: reduce ? false : { opacity: 0, y: 10, scale: 0.98 },
    animate: { opacity: 1, y: 0, scale: 1 },
    exit: reduce ? undefined : { opacity: 0, y: 8, scale: 0.98 },
    transition: { duration: 0.18, ease: [0.22, 0.7, 0.2, 1] as const },
  };

  return (
    <footer
      ref={barRef}
      className="relative z-30 hidden flex-shrink-0 border-t border-app-line bg-app-panel lg:block"
      role="region"
      aria-label="User controls"
    >
      <div className="flex h-16 items-center justify-between gap-3 px-3 xl:px-4">
        {/* Identity */}
        <button
          type="button"
          onClick={() => setMenu(menu === "user" ? null : "user")}
          aria-expanded={menu === "user"}
          aria-label="Open your profile menu"
          className="flex min-w-0 items-center gap-2.5 rounded-xl border border-transparent px-1.5 py-1.5 text-left transition-colors hover:border-app-line hover:bg-app-hover"
        >
          <InitialsAvatar
            name={user?.name ?? "User"}
            status={status.value as "online" | "idle" | "dnd" | "offline"}
            size="md"
          />
          <span className="hidden min-w-0 xl:block">
            <span className="block truncate text-[13px] font-semibold text-app-text">
              {user?.name ?? "User"}
            </span>
            <span className="block truncate text-[11px] text-app-text2">{status.label}</span>
          </span>
        </button>

        {/* Media controls */}
        <div className="flex items-center gap-1 rounded-2xl border border-app-line bg-app-raised p-1">
          <button
            type="button"
            onClick={() => setMicMuted((value) => !value)}
            aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
            aria-pressed={micMuted}
            title={micMuted ? "Unmute microphone" : "Mute microphone"}
            className={cn(
              "grid h-9 w-10 place-items-center rounded-xl transition-colors",
              micMuted
                ? "bg-app-danger/10 text-app-danger hover:bg-app-danger/20"
                : "text-app-text2 hover:bg-app-hover hover:text-app-text",
            )}
          >
            {micMuted ? <MicOff size={17} /> : <Mic size={17} />}
          </button>
          <button
            type="button"
            onClick={() => setDeafened((value) => !value)}
            aria-label={deafened ? "Undeafen" : "Deafen"}
            aria-pressed={deafened}
            title={deafened ? "Undeafen" : "Deafen"}
            className={cn(
              "grid h-9 w-10 place-items-center rounded-xl transition-colors",
              deafened
                ? "bg-app-danger/10 text-app-danger hover:bg-app-danger/20"
                : "text-app-text2 hover:bg-app-hover hover:text-app-text",
            )}
          >
            {deafened ? <VolumeX size={17} /> : <Volume2 size={17} />}
          </button>
          <button
            type="button"
            onClick={() => setCamOn((value) => !value)}
            aria-label={camOn ? "Turn off camera" : "Turn on camera"}
            aria-pressed={camOn}
            title={camOn ? "Turn off camera" : "Turn on camera"}
            className={cn(
              "grid h-9 w-10 place-items-center rounded-xl transition-colors",
              camOn
                ? "bg-app-accent/15 text-app-accenttext hover:bg-app-accent/25"
                : "text-app-text2 hover:bg-app-hover hover:text-app-text",
            )}
          >
            {camOn ? <Video size={17} /> : <VideoOff size={17} />}
          </button>
        </div>

        {/* Shortcuts */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            className="app-icon-button"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Light mode" : "Dark mode"}
            onClick={toggleTheme}
          >
            {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <button
            type="button"
            className="app-icon-button"
            aria-label="Direct messages"
            title="Direct messages"
            onClick={() => navigate("/app/messages")}
          >
            <MessageSquare size={18} />
          </button>
          <button
            type="button"
            className={cn(
              "app-icon-button",
              menu === "notifications" && "bg-app-hover text-app-text",
            )}
            aria-label="Notifications"
            title="Notifications"
            aria-expanded={menu === "notifications"}
            onClick={() => setMenu(menu === "notifications" ? null : "notifications")}
          >
            <Bell size={18} />
          </button>
          <button
            type="button"
            className="app-icon-button"
            aria-label="Settings"
            title="Settings"
            onClick={() => navigate("/app/settings")}
          >
            <Settings size={18} />
          </button>
        </div>
      </div>

      {/* User menu */}
      <AnimatePresence>
        {menu === "user" && (
          <motion.div
            {...panelMotion}
            className="absolute bottom-full left-3 mb-2 w-80 origin-bottom-left overflow-hidden rounded-2xl border border-app-line bg-app-panel p-3 shadow-[0_30px_70px_-30px_rgba(0,0,0,0.45)]"
            role="menu"
            aria-label="Profile"
          >
            <div className="flex items-center gap-3 rounded-xl border border-app-line bg-app-raised p-3">
              <InitialsAvatar
                name={user?.name ?? "User"}
                status={status.value as "online" | "idle" | "dnd" | "offline"}
                size="lg"
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-app-text">
                  {user?.name ?? "User"}
                </p>
                <p className="truncate text-xs text-app-text2">{user?.email}</p>
              </div>
            </div>

            <div className="mt-2 space-y-0.5">
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-app-text2 transition-colors hover:bg-app-hover hover:text-app-text"
                onClick={() => {
                  setMenu(null);
                  navigate("/app/profile");
                }}
              >
                <User size={16} /> Your Profile
              </button>
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-app-text2 transition-colors hover:bg-app-hover hover:text-app-text"
                onClick={() => {
                  setMenu(null);
                  navigate("/app/settings");
                }}
              >
                <Settings size={16} /> Settings
              </button>
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-app-danger transition-colors hover:bg-app-danger/10"
                onClick={handleSignOut}
              >
                <LogOut size={16} /> Sign Out
              </button>
            </div>

            <div className="mt-2 border-t border-app-line pt-2">
              <p className="px-1 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-app-muted">
                Appearance
              </p>
              <ThemeSwitcher size="sm" />
            </div>

            <div className="mt-2 border-t border-app-line pt-2">
              <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-app-muted">
                Set status
              </p>
              <div className="grid grid-cols-2 gap-1">
                {STATUS_OPTIONS.map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    role="menuitem"
                    onClick={() => setStatus(option)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] transition-colors",
                      status.value === option.value
                        ? "bg-app-hover text-app-text"
                        : "text-app-text2 hover:bg-app-hover hover:text-app-text",
                    )}
                  >
                    <span className={cn("h-2 w-2 rounded-full", option.color)} />
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Notifications */}
      <AnimatePresence>
        {menu === "notifications" && (
          <motion.div
            {...panelMotion}
            className="absolute bottom-full right-3 mb-2 w-72 origin-bottom-right rounded-2xl border border-app-line bg-app-panel p-3 shadow-[0_30px_70px_-30px_rgba(0,0,0,0.45)]"
            role="dialog"
            aria-label="Notifications"
          >
            <div className="flex items-center justify-between pb-2">
              <p className="text-sm font-semibold text-app-text">Notifications</p>
              <button
                type="button"
                className="app-icon-button"
                aria-label="Close notifications"
                onClick={() => setMenu(null)}
              >
                <X size={15} />
              </button>
            </div>
            <div className="rounded-xl border border-app-line bg-app-raised px-4 py-8 text-center">
              <Bell size={20} className="mx-auto mb-2 text-app-muted" />
              <p className="text-[13px] font-medium text-app-text">You are all caught up</p>
              <p className="mt-1 text-[11px] text-app-muted">
                New mentions and invites will show here.
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </footer>
  );
}
