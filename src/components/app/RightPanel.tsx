import { useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Activity, MoreHorizontal, Search, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { ACTIVITY, MEMBERS, type Member } from "./memberData";
import { InitialsAvatar } from "./InitialsAvatar";

type Tab = "members" | "activity" | "search";

const TABS: { id: Tab; label: string; icon: typeof Users }[] = [
  { id: "members", label: "Members", icon: Users },
  { id: "activity", label: "Activity", icon: Activity },
  { id: "search", label: "Search", icon: Search },
];

const ROLE_STYLE: Record<Member["role"], string> = {
  Owner: "border-app-cyan/40 bg-app-cyan/10 text-app-cyantext",
  Admin: "border-app-accent/40 bg-app-accent/10 text-app-accenttext",
  Member: "border-app-line bg-app-raised text-app-text2",
  Guest: "border-app-line bg-app-raised text-app-text2",
};

export function RightPanel() {
  const [tab, setTab] = useState<Tab>("members");
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const reduce = useReducedMotion();

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return MEMBERS;
    return MEMBERS.filter((member) =>
      `${member.name} ${member.role}`.toLowerCase().includes(term),
    );
  }, [query]);

  const online = filtered.filter((member) => member.status !== "offline");
  const offline = filtered.filter((member) => member.status === "offline");

  return (
    <aside
      className="hidden w-[300px] flex-shrink-0 flex-col border-l border-app-line bg-app-panel xl:flex"
      aria-label="Workspace details"
    >
      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-app-line px-2 py-2">
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              aria-pressed={active}
              className={cn(
                "relative flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-colors",
                active ? "text-app-text" : "text-app-muted hover:text-app-text",
              )}
            >
              {active && (
                <motion.span
                  layoutId="right-panel-tab"
                  transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 400, damping: 32 }}
                  className="absolute inset-0 rounded-lg border border-app-accent/40 bg-app-accent/10"
                />
              )}
              <Icon size={13} aria-hidden="true" className="relative" />
              <span className="relative">{label}</span>
            </button>
          );
        })}
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        {tab === "members" && (
          <>
            <div className="border-b border-app-line p-3">
              <div className="relative">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-app-muted"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Filter members..."
                  aria-label="Filter members"
                  className="w-full rounded-lg border border-app-line bg-app-raised py-1.5 pl-8 pr-3 text-[13px] text-app-text placeholder:text-app-muted focus:border-app-accent/60 focus:outline-none focus:ring-2 focus:ring-app-accent/25"
                />
              </div>
              <p className="mt-2 px-1 text-[11px] text-app-muted">
                {filtered.length} of {MEMBERS.length} members · {online.length} online
              </p>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
              {filtered.length === 0 && (
                <div className="px-3 py-12 text-center">
                  <Users size={26} className="mx-auto mb-2 text-app-muted" />
                  <p className="text-[13px] font-medium text-app-text">No members match</p>
                  <p className="mt-1 text-[11px] text-app-muted">Try a different name or role.</p>
                </div>
              )}

              {online.length > 0 && (
                <MemberGroup
                  label={`Online — ${online.length}`}
                  members={online}
                  reduce={Boolean(reduce)}
                />
              )}
              {offline.length > 0 && (
                <MemberGroup
                  label={`Offline — ${offline.length}`}
                  members={offline}
                  reduce={Boolean(reduce)}
                />
              )}
            </div>
          </>
        )}

        {tab === "activity" && (
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <p className="mb-3 text-[10px] font-semibold uppercase tracking-[0.18em] text-app-muted">
              Recent activity
            </p>
            <ol className="space-y-3">
              {ACTIVITY.map((item, index) => (
                <motion.li
                  key={item.id}
                  initial={reduce ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25, delay: index * 0.03 }}
                  className="flex gap-2.5"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-app-accent" />
                  <div className="min-w-0">
                    <p className="text-[13px] leading-snug text-app-text2">
                      <span className="font-medium text-app-text">{item.actor}</span>{" "}
                      {item.action}{" "}
                      <span className="font-medium text-app-text">{item.target}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-app-muted">{item.at}</p>
                  </div>
                </motion.li>
              ))}
            </ol>
          </div>
        )}

        {tab === "search" && (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="border-b border-app-line p-3">
              <div className="relative">
                <Search
                  size={14}
                  className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-app-muted"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search messages, files, people..."
                  aria-label="Search the workspace"
                  className="w-full rounded-lg border border-app-line bg-app-raised py-1.5 pl-8 pr-3 text-[13px] text-app-text placeholder:text-app-muted focus:border-app-accent/60 focus:outline-none focus:ring-2 focus:ring-app-accent/25"
                />
              </div>
            </div>
            <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
              <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-app-line bg-app-raised">
                <Search size={20} className="text-app-muted" />
              </div>
              <p className="text-[13px] font-medium text-app-text">
                {search ? "No results yet" : "Search the workspace"}
              </p>
              <p className="mt-1 text-[11px] text-app-muted">
                {search
                  ? "Try another word."
                  : "Find messages, files and people across every channel and DM."}
              </p>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function MemberGroup({
  label,
  members,
  reduce,
}: {
  label: string;
  members: Member[];
  reduce: boolean;
}) {
  return (
    <div className="mb-3">
      <p className="px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-app-muted">
        {label}
      </p>
      <AnimatePresence initial={false}>
        {members.map((member, index) => (
          <motion.div
            key={member.id}
            layout
            initial={reduce ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -4 }}
            transition={{ duration: 0.22, delay: reduce ? 0 : index * 0.02 }}
          >
            <button
              type="button"
              className="group flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-app-hover"
            >
              <InitialsAvatar name={member.name} status={member.status} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-medium text-app-text">
                  {member.name}
                </span>
                <span className="block text-[10px] uppercase tracking-[0.12em] text-app-muted">
                  {member.role}
                </span>
              </span>
              <span
                className={cn(
                  "hidden rounded-full border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide group-hover:inline-flex",
                  ROLE_STYLE[member.role],
                )}
              >
                {member.role}
              </span>
              <span className="text-app-muted opacity-0 transition-opacity group-hover:opacity-100">
                <MoreHorizontal size={14} />
              </span>
            </button>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
