import { useState, useRef, useEffect } from "react";
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Settings,
  User,
  LogOut,
  Volume2,
  VolumeX,
  MessageSquare,
  Bell,
} from "lucide-react";
import { useLocalAuth } from "@/components/LocalAuthProvider";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";

export function BottomBar() {
  const { user, logout } = useLocalAuth();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const [micMuted, setMicMuted] = useState(true);
  const [deafened, setDeafened] = useState(false);
  const [camOn, setCamOn] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setExpanded(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSignOut = () => {
    logout();
    navigate("/join", { replace: true });
  };

  const statusOptions = [
    { value: "online", label: "Online", color: "bg-green-500" },
    { value: "idle", label: "Idle", color: "bg-yellow-500" },
    { value: "dnd", label: "Do Not Disturb", color: "bg-red-500" },
    { value: "offline", label: "Invisible", color: "bg-gray-400" },
  ];

  return (
    <div
      className={cn(
        "fixed bottom-0 left-0 right-0 z-50 bg-background border-t border-border transition-all duration-300",
        expanded ? "h-64" : "h-16"
      )}
      role="region"
      aria-label="User controls"
    >
      {/* Main bar */}
      <div className="flex items-center justify-between h-16 px-4">
        {/* Left: User status & profile */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            className="relative w-9 h-9 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-medium text-sm flex-shrink-0"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
            aria-label="User menu"
          >
            {user?.name?.charAt(0).toUpperCase() ?? "U"}
            <span
              className={cn(
                "absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border-2 border-background",
                "bg-green-500"
              )}
            />
          </button>
          <div className="min-w-0 flex-1" hidden={expanded}>
            <p className="text-sm font-medium truncate">{user?.name ?? "User"}</p>
            <p className="text-xs text-muted-foreground truncate">Online</p>
          </div>
        </div>

        {/* Center: Media controls */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            className={cn(
              "p-2 rounded-lg transition-colors",
              micMuted ? "bg-destructive/10 text-destructive" : "text-muted-foreground hover:bg-accent"
            )}
            onClick={() => setMicMuted(!micMuted)}
            aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
            aria-pressed={micMuted}
          >
            {micMuted ? <MicOff size={18} /> : <Mic size={18} />}
          </button>
          <button
            type="button"
            className={cn(
              "p-2 rounded-lg transition-colors",
              deafened ? "bg-destructive/10 text-destructive" : "text-muted-foreground hover:bg-accent"
            )}
            onClick={() => setDeafened(!deafened)}
            aria-label={deafened ? "Undeafen" : "Deafen"}
            aria-pressed={deafened}
          >
            {deafened ? <VolumeX size={18} /> : <Volume2 size={18} />}
          </button>
          <button
            type="button"
            className={cn(
              "p-2 rounded-lg transition-colors",
              camOn ? "text-muted-foreground hover:bg-accent" : "bg-accent text-muted-foreground"
            )}
            onClick={() => setCamOn(!camOn)}
            aria-label={camOn ? "Turn off camera" : "Turn on camera"}
            aria-pressed={camOn}
          >
            {camOn ? <Video size={18} /> : <VideoOff size={18} />}
          </button>
        </div>

        {/* Right: Quick actions */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="p-2 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            aria-label="Direct messages"
          >
            <MessageSquare size={18} />
          </button>
          <button
            type="button"
            className="p-2 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            aria-label="Notifications"
          >
            <Bell size={18} />
          </button>
          <button
            type="button"
            className="p-2 rounded-lg text-muted-foreground hover:bg-accent hover:text-foreground transition-colors"
            aria-label="Settings"
          >
            <Settings size={18} />
          </button>
        </div>
      </div>

      {/* Expanded panel */}
      {expanded && (
        <div
          ref={dropdownRef}
          className="px-4 pb-4 border-t border-border animate-slide-down"
        >
          <div className="flex items-center gap-3 pb-3 border-b border-border">
            <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center text-primary-foreground font-medium text-lg">
              {user?.name?.charAt(0).toUpperCase() ?? "U"}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium truncate">{user?.name ?? "User"}</p>
              <p className="text-sm text-muted-foreground truncate">{user?.email}</p>
            </div>
          </div>

          <div className="py-3 space-y-2">
            <button
              type="button"
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm hover:bg-accent transition-colors"
            >
              <User size={18} />
              <span>Your Profile</span>
            </button>
            <button
              type="button"
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm hover:bg-accent transition-colors"
            >
              <Settings size={18} />
              <span>Settings</span>
            </button>
            <button
              type="button"
              className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm text-destructive hover:bg-destructive/10 transition-colors"
              onClick={handleSignOut}
            >
              <LogOut size={18} />
              <span>Sign Out</span>
            </button>
          </div>

          {/* Status picker */}
          <div className="pt-3 border-t border-border">
            <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-3 mb-2">
              Set Status
            </p>
            <div className="grid grid-cols-2 gap-2 px-3">
              {statusOptions.map((status) => (
                <button
                  key={status.value}
                  type="button"
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm hover:bg-accent transition-colors"
                >
                  <span className={cn("w-2 h-2 rounded-full", status.color)} />
                  <span>{status.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Expand/collapse indicator */}
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="absolute top-1 left-1/2 -translate-x-1/2 w-8 h-1.5 bg-muted rounded-full flex items-center justify-center"
        aria-label={expanded ? "Collapse" : "Expand"}
      >
        <div
          className={cn(
            "w-1.5 h-1.5 rounded-full bg-muted-foreground/50 transition-transform duration-200",
            expanded && "translate-y-1.5 rotate-180"
          )}
        />
      </button>
    </div>
  );
}