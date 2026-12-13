import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  LayoutDashboard,
  LogOut,
  Radio,
  Settings2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { useAuth } from "@/lib/auth";
import { useAdminData } from "@/lib/adminData";

const NAV = [
  { to: "/admin", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/admin/members", label: "Members", icon: Users, end: false },
  { to: "/admin/rooms", label: "Rooms", icon: Radio, end: false },
  { to: "/admin/moderation", label: "Moderation", icon: ShieldCheck, end: false },
  { to: "/admin/settings", label: "Settings", icon: Settings2, end: false },
];

const TITLES: Record<string, { title: string; note: string }> = {
  "/admin": {
    title: "Overview",
    note: "Everything happening in this workspace right now.",
  },
  "/admin/members": {
    title: "Members",
    note: "Who has access, what they can do, and who is waiting on an invite.",
  },
  "/admin/rooms": {
    title: "Rooms",
    note: "Live conversations, scheduled sessions and the ones already closed.",
  },
  "/admin/moderation": {
    title: "Moderation",
    note: "Reports raised by members, triaged in the order they arrived.",
  },
  "/admin/settings": {
    title: "Settings",
    note: "Workspace defaults for access, parties and retention.",
  },
};

export default function AdminLayout() {
  const { isLoaded, isSignedIn, user, signOut } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { settings, reports } = useAdminData();

  if (!isLoaded) {
    return <div className="flex h-screen items-center justify-center">Loading...</div>;
  }

  if (!isSignedIn || user?.role !== "admin") {
    return <Navigate to="/join?next=/admin" replace />;
  }

  const openReports = reports.filter((report) => report.state !== "Resolved").length;
  const page = TITLES[pathname] ?? TITLES["/admin"];
  const initials = user?.name
    ?.split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("") ?? "U";

  function handleSignOut() {
    signOut();
    navigate("/admin/login", { replace: true });
  }

  return (
    <div className="admin">
      <aside className="ad-rail">
        <div className="ad-rail-top">
          <Link to="/admin" className="brand ad-brand">
            <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="12" fill="#5b7cf0" />
              <path
                d="M5 10.2c2.3-1.6 4.7-1.6 7 0s4.7 1.6 7 0M5 14.2c2.3-1.6 4.7-1.6 7 0s4.7 1.6 7 0"
                fill="none"
                stroke="#fff"
                strokeWidth="1.8"
                strokeLinecap="round"
              />
            </svg>
            <span>WryxHub</span>
          </Link>
          <div className="ad-ws">
            <span className="ad-ws-name">{settings.workspace}</span>
            <span className="ad-ws-kind">Admin console</span>
          </div>
        </div>

        <nav className="ad-nav" aria-label="Admin sections">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `ad-nav-item${isActive ? " on" : ""}`}
            >
              <Icon size={17} strokeWidth={1.7} aria-hidden="true" />
              <span>{label}</span>
              {to === "/admin/moderation" && openReports > 0 && (
                <span className="ad-count">{openReports}</span>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="ad-rail-foot">
          <div className="ad-user">
            <span className="ad-avatar" aria-hidden="true">
              {initials}
            </span>
            <span className="ad-user-text">
              <span className="ad-user-name">{user?.name ?? "User"}</span>
              <span className="ad-user-mail">{user?.email ?? ""}</span>
            </span>
          </div>

          <div className="ad-rail-actions">
            <ThemeToggle />
            <button type="button" className="ad-icon-btn" onClick={handleSignOut}>
              <LogOut size={15} strokeWidth={1.7} aria-hidden="true" />
              <span className="ad-icon-label">Sign out</span>
            </button>
            <Link to="/" className="ad-icon-btn" aria-label="Back to site">
              <ArrowUpRight size={15} strokeWidth={1.7} aria-hidden="true" />
              <span className="ad-icon-label">Site</span>
            </Link>
          </div>
        </div>
      </aside>

      <div className="ad-main">
        <header className="ad-bar">
          <div>
            <p className="eyebrow ad-eyebrow">Admin console</p>
            <h1 className="ad-h1">{page.title}</h1>
            <p className="ad-note">{page.note}</p>
          </div>
          <p
            className="ad-local"
            title="This console signs in locally and stores its data in this browser. No server is connected."
          >
            Local session
          </p>
        </header>

        <main className="ad-body">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
