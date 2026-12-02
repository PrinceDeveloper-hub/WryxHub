import { useSyncExternalStore } from "react";

/**
 * Workspace data for the temporary admin console.
 *
 * Every mutation below writes the whole workspace to localStorage, so changes
 * survive reloads and are shared between tabs. This is local state, not a
 * server: the console says so in its own header.
 */

export type MemberRole = "Owner" | "Admin" | "Member" | "Guest";
export type MemberStatus = "Active" | "Invited" | "Suspended";
export type RoomKind = "Room" | "Party" | "Forum";
export type RoomState = "Live" | "Scheduled" | "Ended";
export type Severity = "High" | "Medium" | "Low";
export type ReportState = "Open" | "Reviewing" | "Resolved";

export type Member = {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  status: MemberStatus;
  joined: string;
  lastSeen: string;
  rooms: number;
};

export type Room = {
  id: string;
  name: string;
  kind: RoomKind;
  host: string;
  topic: string;
  people: number;
  state: RoomState;
  opened: string;
};

export type Report = {
  id: string;
  subject: string;
  reporter: string;
  reason: string;
  severity: Severity;
  state: ReportState;
  opened: string;
};

export type Settings = {
  workspace: string;
  domain: string;
  allowGuests: boolean;
  requireApproval: boolean;
  aiDigest: boolean;
  partyLimit: number;
  retentionDays: number;
};

export type Activity = {
  id: string;
  actor: string;
  action: string;
  target: string;
  at: string;
};

export type AdminData = {
  members: Member[];
  rooms: Room[];
  reports: Report[];
  settings: Settings;
  activity: Activity[];
};

const STORAGE_KEY = "wryxhub.admin.v1";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function ago(ms: number) {
  return new Date(Date.now() - ms).toISOString();
}

function later(ms: number) {
  return new Date(Date.now() + ms).toISOString();
}

export function newId(prefix: string) {
  const suffix =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}_${suffix}`;
}

function seed(): AdminData {
  return {
    members: [
      {
        id: "mem_maya",
        name: "Maya Okafor",
        email: "maya@wryxhub.com",
        role: "Owner",
        status: "Active",
        joined: ago(310 * DAY),
        lastSeen: ago(2 * MINUTE),
        rooms: 6,
      },
      {
        id: "mem_dev",
        name: "Dev Raman",
        email: "dev@wryxhub.com",
        role: "Admin",
        status: "Active",
        joined: ago(280 * DAY),
        lastSeen: ago(18 * MINUTE),
        rooms: 5,
      },
      {
        id: "mem_kenji",
        name: "Kenji Mori",
        email: "kenji@wryxhub.com",
        role: "Admin",
        status: "Active",
        joined: ago(190 * DAY),
        lastSeen: ago(52 * MINUTE),
        rooms: 4,
      },
      {
        id: "mem_lina",
        name: "Lina Sørensen",
        email: "lina@wryxhub.com",
        role: "Member",
        status: "Active",
        joined: ago(240 * DAY),
        lastSeen: ago(11 * MINUTE),
        rooms: 4,
      },
      {
        id: "mem_tobias",
        name: "Tobias Krantz",
        email: "tobias@wryxhub.com",
        role: "Member",
        status: "Active",
        joined: ago(160 * DAY),
        lastSeen: ago(3 * HOUR),
        rooms: 3,
      },
      {
        id: "mem_priya",
        name: "Priya Nair",
        email: "priya@wryxhub.com",
        role: "Member",
        status: "Active",
        joined: ago(145 * DAY),
        lastSeen: ago(5 * HOUR),
        rooms: 3,
      },
      {
        id: "mem_ruth",
        name: "Ruth Adeyemi",
        email: "ruth@wryxhub.com",
        role: "Member",
        status: "Active",
        joined: ago(120 * DAY),
        lastSeen: ago(9 * HOUR),
        rooms: 2,
      },
      {
        id: "mem_sana",
        name: "Sana Qureshi",
        email: "sana@wryxhub.com",
        role: "Member",
        status: "Active",
        joined: ago(98 * DAY),
        lastSeen: ago(26 * HOUR),
        rooms: 2,
      },
      {
        id: "mem_nina",
        name: "Nina Horvat",
        email: "nina@wryxhub.com",
        role: "Member",
        status: "Active",
        joined: ago(74 * DAY),
        lastSeen: ago(2 * DAY),
        rooms: 2,
      },
      {
        id: "mem_marcus",
        name: "Marcus Bell",
        email: "marcus@partner.co",
        role: "Guest",
        status: "Active",
        joined: ago(40 * DAY),
        lastSeen: ago(4 * HOUR),
        rooms: 1,
      },
      {
        id: "mem_ana",
        name: "Ana Ferreira",
        email: "ana@wryxhub.com",
        role: "Member",
        status: "Invited",
        joined: ago(2 * DAY),
        lastSeen: "",
        rooms: 0,
      },
      {
        id: "mem_ollie",
        name: "Ollie Grant",
        email: "ollie@studio.dev",
        role: "Guest",
        status: "Invited",
        joined: ago(20 * HOUR),
        lastSeen: "",
        rooms: 0,
      },
      {
        id: "mem_jon",
        name: "Jon Park",
        email: "jon@wryxhub.com",
        role: "Member",
        status: "Suspended",
        joined: ago(210 * DAY),
        lastSeen: ago(12 * DAY),
        rooms: 0,
      },
      {
        id: "mem_wes",
        name: "Wes Cole",
        email: "wes@wryxhub.com",
        role: "Member",
        status: "Suspended",
        joined: ago(64 * DAY),
        lastSeen: ago(31 * DAY),
        rooms: 0,
      },
    ],
    rooms: [
      {
        id: "room_sync",
        name: "Weekly sync",
        kind: "Room",
        host: "Maya Okafor",
        topic: "Q4 launch scope and open decisions",
        people: 8,
        state: "Live",
        opened: ago(34 * MINUTE),
      },
      {
        id: "room_critique",
        name: "Design critique",
        kind: "Room",
        host: "Lina Sørensen",
        topic: "Console navigation, second pass",
        people: 5,
        state: "Live",
        opened: ago(12 * MINUTE),
      },
      {
        id: "party_launch",
        name: "Launch room",
        kind: "Party",
        host: "Dev Raman",
        topic: "Release day war room",
        people: 14,
        state: "Live",
        opened: ago(2 * HOUR),
      },
      {
        id: "forum_notes",
        name: "Release notes",
        kind: "Forum",
        host: "Sana Qureshi",
        topic: "Drafting the 0.9 changelog",
        people: 11,
        state: "Live",
        opened: ago(5 * HOUR),
      },
      {
        id: "room_incident",
        name: "Incident review",
        kind: "Room",
        host: "Kenji Mori",
        topic: "Queue delay on Tuesday",
        people: 9,
        state: "Scheduled",
        opened: later(3 * HOUR),
      },
      {
        id: "party_swag",
        name: "Swag brainstorm",
        kind: "Party",
        host: "Priya Nair",
        topic: "What we send to early teams",
        people: 6,
        state: "Scheduled",
        opened: later(26 * HOUR),
      },
      {
        id: "room_board",
        name: "Board prep",
        kind: "Room",
        host: "Maya Okafor",
        topic: "Numbers walkthrough",
        people: 4,
        state: "Ended",
        opened: ago(2 * DAY),
      },
    ],
    reports: [
      {
        id: "rep_harass",
        subject: "Harassment in Design critique",
        reporter: "Ana Ferreira",
        reason: "Two messages targeted a member's work after they left the room.",
        severity: "High",
        state: "Open",
        opened: ago(48 * MINUTE),
      },
      {
        id: "rep_recording",
        subject: "Recording shared outside workspace",
        reporter: "Tobias Krantz",
        reason: "A party recording link was posted in a public channel.",
        severity: "High",
        state: "Reviewing",
        opened: ago(6 * HOUR),
      },
      {
        id: "rep_impersonation",
        subject: "Impersonation in Launch room",
        reporter: "Marcus Bell",
        reason: "Display name matches a staff member, email domain does not.",
        severity: "High",
        state: "Open",
        opened: ago(20 * HOUR),
      },
      {
        id: "rep_spam",
        subject: "Spam invites from external account",
        reporter: "Ruth Adeyemi",
        reason: "Six guest invites sent within a minute from one account.",
        severity: "Medium",
        state: "Open",
        opened: ago(29 * HOUR),
      },
      {
        id: "rep_offtopic",
        subject: "Repeated off-topic posts",
        reporter: "Lina Sørensen",
        reason: "Forum thread drifted across several unrelated topics.",
        severity: "Low",
        state: "Resolved",
        opened: ago(4 * DAY),
      },
    ],
    settings: {
      workspace: "WryxHub HQ",
      domain: "wryxhub.com",
      allowGuests: true,
      requireApproval: false,
      aiDigest: true,
      partyLimit: 50,
      retentionDays: 30,
    },
    activity: [
      {
        id: "act_1",
        actor: "Dev Raman",
        action: "Opened party",
        target: "Launch room",
        at: ago(2 * HOUR),
      },
      {
        id: "act_2",
        actor: "Kenji Mori",
        action: "Scheduled room",
        target: "Incident review",
        at: ago(4 * HOUR),
      },
      {
        id: "act_3",
        actor: "Maya Okafor",
        action: "Invited member",
        target: "ana@wryxhub.com",
        at: ago(2 * DAY),
      },
      {
        id: "act_4",
        actor: "Maya Okafor",
        action: "Suspended member",
        target: "Jon Park",
        at: ago(12 * DAY),
      },
      {
        id: "act_5",
        actor: "Kenji Mori",
        action: "Resolved report",
        target: "Repeated off-topic posts",
        at: ago(4 * DAY),
      },
      {
        id: "act_6",
        actor: "Dev Raman",
        action: "Updated settings",
        target: "Guest access",
        at: ago(9 * DAY),
      },
    ],
  };
}

let data: AdminData | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function read(): AdminData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AdminData>;
      if (
        Array.isArray(parsed.members) &&
        Array.isArray(parsed.rooms) &&
        Array.isArray(parsed.reports) &&
        Array.isArray(parsed.activity) &&
        parsed.settings
      ) {
        return parsed as AdminData;
      }
    }
  } catch {
    /* fall through to a fresh workspace */
  }
  return seed();
}

function getSnapshot(): AdminData {
  if (!data) data = read();
  return data;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function write(next: AdminData) {
  data = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* keep the in-memory workspace usable when storage is blocked */
  }
  emit();
}

function log(actor: string, action: string, target: string): Activity[] {
  const entry: Activity = {
    id: newId("act"),
    actor,
    action,
    target,
    at: new Date().toISOString(),
  };
  return [entry, ...getSnapshot().activity].slice(0, 40);
}

export function useAdminData(): AdminData {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/* ------------------------------- members -------------------------------- */

export function inviteMember(input: {
  name: string;
  email: string;
  role: MemberRole;
}) {
  const current = getSnapshot();
  const member: Member = {
    id: newId("mem"),
    name: input.name.trim(),
    email: input.email.trim().toLowerCase(),
    role: input.role,
    status: "Invited",
    joined: new Date().toISOString(),
    lastSeen: "",
    rooms: 0,
  };

  write({
    ...current,
    members: [member, ...current.members],
    activity: log("Maya Okafor", "Invited member", member.email),
  });
}

export function setMemberRole(id: string, role: MemberRole) {
  const current = getSnapshot();
  const member = current.members.find((item) => item.id === id);
  if (!member) return;

  write({
    ...current,
    members: current.members.map((item) =>
      item.id === id ? { ...item, role } : item,
    ),
    activity: log("Maya Okafor", "Changed role", `${member.name} → ${role}`),
  });
}

export function setMemberStatus(id: string, status: MemberStatus) {
  const current = getSnapshot();
  const member = current.members.find((item) => item.id === id);
  if (!member) return;

  write({
    ...current,
    members: current.members.map((item) =>
      item.id === id ? { ...item, status } : item,
    ),
    activity: log(
      "Maya Okafor",
      status === "Suspended" ? "Suspended member" : "Restored member",
      member.name,
    ),
  });
}

export function removeMember(id: string) {
  const current = getSnapshot();
  const member = current.members.find((item) => item.id === id);
  if (!member || member.role === "Owner") return;

  write({
    ...current,
    members: current.members.filter((item) => item.id !== id),
    activity: log("Maya Okafor", "Removed member", member.name),
  });
}

/* -------------------------------- rooms --------------------------------- */

export function createRoom(input: {
  name: string;
  kind: RoomKind;
  topic: string;
}) {
  const current = getSnapshot();
  const room: Room = {
    id: newId("room"),
    name: input.name.trim(),
    kind: input.kind,
    host: "Maya Okafor",
    topic: input.topic.trim() || "No topic set yet",
    people: 1,
    state: "Live",
    opened: new Date().toISOString(),
  };

  write({
    ...current,
    rooms: [room, ...current.rooms],
    activity: log("Maya Okafor", `Opened ${room.kind.toLowerCase()}`, room.name),
  });
}

export function endRoom(id: string) {
  const current = getSnapshot();
  const room = current.rooms.find((item) => item.id === id);
  if (!room || room.state === "Ended") return;

  write({
    ...current,
    rooms: current.rooms.map((item) =>
      item.id === id ? { ...item, state: "Ended", people: 0 } : item,
    ),
    activity: log("Maya Okafor", "Ended room", room.name),
  });
}

/* ------------------------------- reports -------------------------------- */

export function setReportState(id: string, state: ReportState) {
  const current = getSnapshot();
  const report = current.reports.find((item) => item.id === id);
  if (!report) return;

  write({
    ...current,
    reports: current.reports.map((item) =>
      item.id === id ? { ...item, state } : item,
    ),
    activity: log(
      "Maya Okafor",
      state === "Resolved" ? "Resolved report" : "Reopened report",
      report.subject,
    ),
  });
}

/* ------------------------------- settings -------------------------------- */

export function updateSettings(patch: Partial<Settings>) {
  const current = getSnapshot();
  write({
    ...current,
    settings: { ...current.settings, ...patch },
    activity: log("Maya Okafor", "Updated settings", "Workspace"),
  });
}

export function resetWorkspace() {
  data = seed();
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
  emit();
}

/* -------------------------------- display -------------------------------- */

export function timeAgo(iso: string): string {
  if (!iso) return "Never";
  const delta = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(delta)) return "Unknown";

  if (delta < 0) {
    const ahead = -delta;
    if (ahead < HOUR) return `in ${Math.round(ahead / MINUTE)}m`;
    if (ahead < DAY) return `in ${Math.round(ahead / HOUR)}h`;
    return `in ${Math.round(ahead / DAY)}d`;
  }

  if (delta < MINUTE) return "Just now";
  if (delta < HOUR) return `${Math.round(delta / MINUTE)}m ago`;
  if (delta < DAY) return `${Math.round(delta / HOUR)}h ago`;
  if (delta < 7 * DAY) return `${Math.round(delta / DAY)}d ago`;
  return new Date(iso).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
  });
}
