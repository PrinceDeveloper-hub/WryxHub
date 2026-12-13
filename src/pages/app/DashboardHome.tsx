import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  CheckCircle,
  Clock,
  Compass,
  MessageSquare,
  Mic,
  Plus,
  Users,
  Video,
} from "lucide-react";
import { useLocalAuth } from "@/components/LocalAuthProvider";
import { ACTIVITY, MEMBERS } from "@/components/app/memberData";
import { InitialsAvatar } from "@/components/app/InitialsAvatar";
import { cn } from "@/lib/utils";

const recentConversations = [
  { id: "1", name: "Dev Raman", lastMessage: "Hey, ready for the sync?", time: "2m ago", unread: 2 },
  { id: "2", name: "Lina Sørensen", lastMessage: "Design review at 3pm", time: "15m ago", unread: 0 },
  { id: "3", name: "Kenji Mori", lastMessage: "Incident review scheduled", time: "1h ago", unread: 1 },
];

const activeRooms = [
  { id: "r1", name: "Weekly sync", people: 8, topic: "Q4 launch scope", state: "Live" },
  { id: "r2", name: "Design critique", people: 5, topic: "Console navigation", state: "Live" },
  { id: "r3", name: "Launch room", people: 14, topic: "Release day war room", state: "Live" },
];

const upcomingMeetings = [
  { id: "1", title: "Incident review", time: "Today 3:00 PM", duration: "30 min", ended: false },
  { id: "2", title: "Swag brainstorm", time: "Tomorrow 10:00 AM", duration: "45 min", ended: false },
  { id: "3", title: "Board prep", time: "Yesterday 2:00 PM", duration: "60 min", ended: true },
];

export default function DashboardHome() {
  const { user } = useLocalAuth();
  const reduce = useReducedMotion();

  const firstName = user?.name?.split(" ")[0] ?? "there";
  const onlineMembers = MEMBERS.filter((member) => member.status !== "offline");
  const unread = recentConversations.reduce((sum, item) => sum + item.unread, 0);
  const scheduled = upcomingMeetings.filter((meeting) => !meeting.ended);
  const today = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
      <div className="mx-auto w-full max-w-[1180px] space-y-5">
        {/* Header */}
        <Rise reduce={reduce}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-app-muted">
                {today}
              </p>
              <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-tight text-app-text sm:text-[30px]">
                Welcome back, {firstName}
              </h1>
              <p className="mt-1 text-sm text-app-text2">
                Here is what is happening in WryxHub HQ today.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/app/meetings/new"
                className="inline-flex items-center gap-2 rounded-xl border border-app-line bg-app-panel px-3.5 py-2 text-[13px] font-medium text-app-text2 transition-colors hover:bg-app-hover hover:text-app-text"
              >
                <Video size={15} /> New meeting
              </Link>
              <Link
                to="/app/workspaces/create"
                className="inline-flex items-center gap-2 rounded-xl bg-app-accent px-3.5 py-2 text-[13px] font-semibold text-white shadow-[0_14px_30px_-18px_rgba(65,105,245,0.95)] transition-colors hover:bg-app-accent/90"
              >
                <Plus size={15} /> Create workspace
              </Link>
            </div>
          </div>
        </Rise>

        {/* Workspace hero */}
        <Rise reduce={reduce} delay={0.04}>
          <section className="app-panel relative overflow-hidden p-5 sm:p-6">
            <div
              className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-app-accent/20 blur-3xl"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-24 left-10 h-48 w-48 rounded-full bg-app-cyan/15 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-4">
                <span className="grid h-14 w-14 flex-shrink-0 place-items-center rounded-2xl border border-app-accent/35 bg-gradient-to-br from-[#2a5bd7] to-[#0f2a52] text-lg font-bold text-white shadow-[0_18px_40px_-24px_rgba(42,91,215,0.9)]">
                  WH
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-app-text">WryxHub HQ</h2>
                    <span className="rounded-full border border-app-cyan/40 bg-app-cyan/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-app-cyantext">
                      Private
                    </span>
                  </div>
                  <p className="mt-1 max-w-md text-[13px] text-app-text2">
                    Your main workspace for the team. {onlineMembers.length} members are online right
                    now.
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-lg border border-app-line bg-app-raised px-2.5 py-1 text-[11px] text-app-text2">
                      24 members
                    </span>
                    <span className="rounded-lg border border-app-line bg-app-raised px-2.5 py-1 text-[11px] text-app-text2">
                      3 live rooms
                    </span>
                    <span className="rounded-lg border border-app-line bg-app-raised px-2.5 py-1 text-[11px] text-app-text2">
                      Owner: Maya Okafor
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2.5 rounded-xl border border-app-line bg-app-raised px-3 py-2">
                  <InitialsAvatar name={user?.name ?? "User"} status="online" size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium text-app-text">
                      {user?.name ?? "User"}
                    </p>
                    <p className="truncate text-[11px] text-app-text2">Signed in · User</p>
                  </div>
                </div>
                <Link
                  to="/app/workspaces/1"
                  className="inline-flex items-center gap-2 rounded-xl border border-app-line px-3 py-2 text-[13px] font-medium text-app-text2 transition-colors hover:border-app-accent/50 hover:text-app-text"
                >
                  Open <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          </section>
        </Rise>

        {/* Stats */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <StatCard
            reduce={reduce}
            delay={0.06}
            title="Active rooms"
            value={activeRooms.length}
            hint="Live now"
            icon={<Mic size={17} />}
            tone="cyan"
          />
          <StatCard
            reduce={reduce}
            delay={0.09}
            title="Unread messages"
            value={unread}
            hint="Across 2 chats"
            icon={<MessageSquare size={17} />}
            tone="blue"
          />
          <StatCard
            reduce={reduce}
            delay={0.12}
            title="Upcoming meetings"
            value={scheduled.length}
            hint="Next at 3:00 PM"
            icon={<Calendar size={17} />}
            tone="violet"
          />
          <StatCard
            reduce={reduce}
            delay={0.15}
            title="Online members"
            value={onlineMembers.length}
            hint={`of ${MEMBERS.length} total`}
            icon={<Users size={17} />}
            tone="emerald"
          />
        </div>

        {/* Hal */}
        <Rise reduce={reduce} delay={0.16}>
          <section className="app-panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-xl border border-app-accent/35 bg-app-accent/10">
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    d="M4 10c2.7-1.8 5.3-1.8 8 0s5.3 1.8 8 0M4 15c2.7-1.8 5.3-1.8 8 0s5.3 1.8 8 0"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    className="text-app-accenttext"
                  />
                </svg>
              </span>
              <div className="min-w-0">
                <p className="text-[12.5px] font-semibold text-app-text">Hal</p>
                <p className="text-[12.5px] text-app-text2">
                  {activeRooms.length} rooms are live, {scheduled.length} meetings are still ahead
                  today, and you have {unread} unread messages.
                </p>
              </div>
            </div>
            <Link
              to="/app/messages"
              className="inline-flex flex-shrink-0 items-center gap-1.5 self-start rounded-lg border border-app-line px-2.5 py-1.5 text-[12px] font-medium text-app-text2 transition-colors hover:border-app-accent/50 hover:text-app-text sm:self-auto"
            >
              Catch up <ArrowRight size={13} />
            </Link>
          </section>
        </Rise>

        {/* Content grid */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="space-y-4 xl:col-span-2">
            <Panel
              title="Recent conversations"
              icon={<MessageSquare size={15} />}
              action={{ to: "/app/messages", label: "View all" }}
            >
              <ul className="divide-y divide-app-line">
                {recentConversations.map((conversation) => (
                  <li key={conversation.id}>
                    <Link
                      to={`/app/messages/${conversation.id}`}
                      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-app-hover"
                    >
                      <InitialsAvatar name={conversation.name} status="online" size="md" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-3">
                          <p className="truncate text-[13.5px] font-medium text-app-text">
                            {conversation.name}
                          </p>
                          <span className="flex-shrink-0 text-[11px] text-app-muted">
                            {conversation.time}
                          </span>
                        </div>
                        <p className="truncate text-[12.5px] text-app-text2">
                          {conversation.lastMessage}
                        </p>
                      </div>
                      {conversation.unread > 0 && (
                        <span className="grid h-5 min-w-5 flex-shrink-0 place-items-center rounded-full bg-app-accent px-1.5 text-[10px] font-semibold text-white">
                          {conversation.unread}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>

            <Panel
              title="Active rooms"
              icon={<Mic size={15} />}
              action={{ to: "/app/workspaces", label: "View all" }}
            >
              <ul className="divide-y divide-app-line">
                {activeRooms.map((room) => (
                  <li key={room.id}>
                    <Link
                      to="/app/workspaces"
                      className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-app-hover"
                    >
                      <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-lg border border-app-cyan/35 bg-app-cyan/10 text-app-cyantext">
                        <Mic size={16} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate text-[13.5px] font-medium text-app-text">
                            {room.name}
                          </p>
                          <span className="flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-app-emeraldtext">
                            <span className="h-1 w-1 rounded-full bg-emerald-500" />
                            {room.state}
                          </span>
                        </div>
                        <p className="truncate text-[12.5px] text-app-text2">
                          {room.people} people · {room.topic}
                        </p>
                      </div>
                      <ArrowRight size={15} className="flex-shrink-0 text-app-muted" />
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>

            <Panel title="Quick actions" icon={<Compass size={15} />}>
              <div className="grid grid-cols-2 gap-2 p-3 sm:grid-cols-4">
                <QuickAction to="/app/meetings/instant" label="Start a room" icon={<Video size={16} />} />
                <QuickAction to="/app/messages" label="New message" icon={<MessageSquare size={16} />} />
                <QuickAction to="/app/discover" label="Discover" icon={<Compass size={16} />} />
                <QuickAction to="/app/workspaces/create" label="New space" icon={<Plus size={16} />} />
              </div>
            </Panel>
          </div>

          <div className="space-y-4">
            <Panel
              title="Upcoming meetings"
              icon={<Calendar size={15} />}
              action={{ to: "/app/meetings", label: "View all" }}
            >
              <ul className="divide-y divide-app-line">
                {upcomingMeetings.map((meeting) => (
                  <li key={meeting.id}>
                    <Link
                      to={`/app/meetings/${meeting.id}`}
                      className="flex items-start gap-3 px-4 py-3 transition-colors hover:bg-app-hover"
                    >
                      <span
                        className={cn(
                          "grid h-9 w-9 flex-shrink-0 place-items-center rounded-lg border",
                          meeting.ended
                            ? "border-app-line bg-app-raised text-app-muted"
                            : "border-app-accent/35 bg-app-accent/10 text-app-accenttext",
                        )}
                      >
                        {meeting.ended ? <CheckCircle size={16} /> : <Calendar size={16} />}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-medium text-app-text">
                          {meeting.title}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-app-text2">
                          <Clock size={11} /> {meeting.time} · {meeting.duration}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>

            <Panel title="Online now" icon={<Users size={15} />}>
              <div className="space-y-1 p-2">
                {onlineMembers.slice(0, 5).map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-app-hover"
                  >
                    <InitialsAvatar name={member.name} status={member.status} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-app-text">{member.name}</p>
                      <p className="text-[10px] uppercase tracking-[0.12em] text-app-muted">
                        {member.role}
                      </p>
                    </div>
                  </div>
                ))}
                <Link
                  to="/app/workspaces"
                  className="block rounded-lg px-2 py-2 text-center text-[12px] font-medium text-app-accenttext transition-colors hover:bg-app-accent/10"
                >
                  View all {MEMBERS.length} members
                </Link>
              </div>
            </Panel>

            <Panel title="Recent activity" icon={<Clock size={15} />}>
              <ul className="space-y-3 p-3">
                {ACTIVITY.slice(0, 4).map((item) => (
                  <li key={item.id} className="flex gap-2.5">
                    <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-app-accent" />
                    <div className="min-w-0">
                      <p className="text-[12.5px] leading-snug text-app-text2">
                        <span className="font-medium text-app-text">{item.actor}</span> {item.action}{" "}
                        <span className="font-medium text-app-text">{item.target}</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-app-muted">{item.at}</p>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>
        </div>
      </div>
    </div>
  );
}

function Rise({
  children,
  reduce,
  delay = 0,
}: {
  children: ReactNode;
  reduce: boolean | null;
  delay?: number;
}) {
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: [0.22, 0.7, 0.2, 1], delay }}
    >
      {children}
    </motion.div>
  );
}

const TONES = {
  cyan: "border-app-cyan/35 bg-app-cyan/10 text-app-cyantext",
  blue: "border-app-accent/35 bg-app-accent/10 text-app-accenttext",
  violet: "border-[#8b7cff]/35 bg-[#8b7cff]/10 text-app-violettext",
  emerald: "border-emerald-500/30 bg-emerald-500/10 text-app-emeraldtext",
} as const;

function StatCard({
  title,
  value,
  hint,
  icon,
  tone,
  reduce,
  delay,
}: {
  title: string;
  value: number;
  hint: string;
  icon: ReactNode;
  tone: keyof typeof TONES;
  reduce: boolean | null;
  delay: number;
}) {
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={reduce ? undefined : { y: -2 }}
      transition={{ duration: 0.35, ease: [0.22, 0.7, 0.2, 1], delay }}
      className="app-panel flex items-center justify-between gap-3 p-4"
    >
      <div className="min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-app-muted">{title}</p>
        <p className="mt-1 text-[24px] font-semibold leading-none text-app-text">{value}</p>
        <p className="mt-1 text-[11px] leading-snug text-app-muted">{hint}</p>
      </div>
      <span
        className={cn(
          "grid h-10 w-10 flex-shrink-0 place-items-center rounded-xl border",
          TONES[tone],
        )}
      >
        {icon}
      </span>
    </motion.div>
  );
}

function Panel({
  title,
  icon,
  action,
  children,
}: {
  title: string;
  icon: ReactNode;
  action?: { to: string; label: string };
  children: ReactNode;
}) {
  return (
    <section className="app-panel overflow-hidden">
      <header className="flex items-center justify-between gap-2 border-b border-app-line px-4 py-3">
        <h2 className="flex items-center gap-2 text-[13px] font-semibold text-app-text">
          <span className="text-app-muted">{icon}</span>
          {title}
        </h2>
        {action && (
          <Link
            to={action.to}
            className="text-[12px] font-medium text-app-accenttext transition-colors hover:text-app-text"
          >
            {action.label}
          </Link>
        )}
      </header>
      {children}
    </section>
  );
}

function QuickAction({ to, label, icon }: { to: string; label: string; icon: ReactNode }) {
  return (
    <Link
      to={to}
      className="flex items-center gap-2 rounded-xl border border-app-line bg-app-raised px-3 py-2.5 text-[12.5px] font-medium text-app-text2 transition-colors hover:border-app-accent/40 hover:bg-app-accent/10 hover:text-app-text"
    >
      <span className="text-app-accenttext">{icon}</span>
      <span className="truncate">{label}</span>
    </Link>
  );
}
