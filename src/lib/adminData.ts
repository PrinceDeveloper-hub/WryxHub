import { useSyncExternalStore } from "react";

/**
 * Unified admin data layer that works with both Convex (production) and localStorage (local dev).
 * In local dev mode, it uses the seeded data from session.ts (Maya Okafor as admin).
 */

export type MemberRole = "Owner" | "Admin" | "Member" | "Guest";
export type MemberStatus = "Active" | "Invited" | "Suspended";
export type RoomKind = "Room" | "Party" | "Forum";
export type RoomState = "Live" | "Scheduled" | "Ended";
export type Severity = "High" | "Medium" | "Low";
export type ReportState = "Open" | "Reviewing" | "Resolved";

export interface Member {
  id: string;
  name: string;
  email: string;
  role: MemberRole;
  status: MemberStatus;
  joined: string;
  lastSeen: string;
  rooms: number;
}

export interface Room {
  id: string;
  name: string;
  kind: RoomKind;
  host: string;
  topic: string;
  people: number;
  state: RoomState;
  opened: string;
}

export interface Report {
  id: string;
  subject: string;
  reporter: string;
  reason: string;
  severity: Severity;
  state: ReportState;
  opened: string;
}

export interface Settings {
  workspace: string;
  domain: string;
  allowGuests: boolean;
  requireApproval: boolean;
  aiDigest: boolean;
  partyLimit: number;
  retentionDays: number;
}

export interface Activity {
  id: string;
  actor: string;
  action: string;
  target: string;
  at: string;
}

export interface AdminData {
  members: Member[];
  rooms: Room[];
  reports: Report[];
  settings: Settings;
  activity: Activity[];
}

// Local storage key for admin data
const ADMIN_STORAGE_KEY = "wryxhub.admin";

// Default seeded data
function getDefaultAdminData(): AdminData {
  const now = Date.now();
  const MINUTE = 60_000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

  function ago(ms: number) {
    return new Date(now - ms).toISOString();
  }

  function later(ms: number) {
    return new Date(now + ms).toISOString();
  }

  return {
    members: [
      { id: "m1", name: "Maya Okafor", email: "maya@wryxhub.com", role: "Owner", status: "Active", joined: ago(310 * DAY), lastSeen: ago(2 * MINUTE), rooms: 6 },
      { id: "m2", name: "Dev Raman", email: "dev@wryxhub.com", role: "Admin", status: "Active", joined: ago(280 * DAY), lastSeen: ago(18 * MINUTE), rooms: 5 },
      { id: "m3", name: "Kenji Mori", email: "kenji@wryxhub.com", role: "Admin", status: "Active", joined: ago(190 * DAY), lastSeen: ago(52 * MINUTE), rooms: 4 },
      { id: "m4", name: "Lina Sørensen", email: "lina@wryxhub.com", role: "Member", status: "Active", joined: ago(240 * DAY), lastSeen: ago(11 * MINUTE), rooms: 4 },
      { id: "m5", name: "Tobias Krantz", email: "tobias@wryxhub.com", role: "Member", status: "Active", joined: ago(160 * DAY), lastSeen: ago(3 * HOUR), rooms: 3 },
      { id: "m6", name: "Priya Nair", email: "priya@wryxhub.com", role: "Member", status: "Active", joined: ago(145 * DAY), lastSeen: ago(5 * HOUR), rooms: 3 },
      { id: "m7", name: "Ruth Adeyemi", email: "ruth@wryxhub.com", role: "Member", status: "Active", joined: ago(120 * DAY), lastSeen: ago(9 * HOUR), rooms: 2 },
      { id: "m8", name: "Sana Qureshi", email: "sana@wryxhub.com", role: "Member", status: "Active", joined: ago(98 * DAY), lastSeen: ago(26 * HOUR), rooms: 2 },
      { id: "m9", name: "Nina Horvat", email: "nina@wryxhub.com", role: "Member", status: "Active", joined: ago(74 * DAY), lastSeen: ago(2 * DAY), rooms: 2 },
      { id: "m10", name: "Marcus Bell", email: "marcus@partner.co", role: "Guest", status: "Active", joined: ago(40 * DAY), lastSeen: ago(4 * HOUR), rooms: 1 },
      { id: "m11", name: "Ana Ferreira", email: "ana@wryxhub.com", role: "Member", status: "Invited", joined: ago(2 * DAY), lastSeen: "", rooms: 0 },
      { id: "m12", name: "Ollie Grant", email: "ollie@studio.dev", role: "Guest", status: "Invited", joined: ago(20 * HOUR), lastSeen: "", rooms: 0 },
      { id: "m13", name: "Jon Park", email: "jon@wryxhub.com", role: "Member", status: "Suspended", joined: ago(210 * DAY), lastSeen: ago(12 * DAY), rooms: 0 },
      { id: "m14", name: "Wes Cole", email: "wes@wryxhub.com", role: "Member", status: "Suspended", joined: ago(64 * DAY), lastSeen: ago(31 * DAY), rooms: 0 },
    ],
    rooms: [
      { id: "r1", name: "Weekly sync", kind: "Room", host: "Maya Okafor", topic: "Q4 launch scope and open decisions", people: 8, state: "Live", opened: ago(34 * MINUTE) },
      { id: "r2", name: "Design critique", kind: "Room", host: "Lina Sørensen", topic: "Console navigation, second pass", people: 5, state: "Live", opened: ago(12 * MINUTE) },
      { id: "r3", name: "Launch room", kind: "Party", host: "Dev Raman", topic: "Release day war room", people: 14, state: "Live", opened: ago(2 * HOUR) },
      { id: "r4", name: "Release notes", kind: "Forum", host: "Sana Qureshi", topic: "Drafting the 0.9 changelog", people: 11, state: "Live", opened: ago(5 * HOUR) },
      { id: "r5", name: "Incident review", kind: "Room", host: "Kenji Mori", topic: "Queue delay on Tuesday", people: 9, state: "Scheduled", opened: later(3 * HOUR) },
      { id: "r6", name: "Swag brainstorm", kind: "Party", host: "Priya Nair", topic: "What we send to early teams", people: 6, state: "Scheduled", opened: later(26 * HOUR) },
      { id: "r7", name: "Board prep", kind: "Room", host: "Maya Okafor", topic: "Numbers walkthrough", people: 4, state: "Ended", opened: ago(2 * DAY) },
    ],
    reports: [
      { id: "rp1", subject: "Harassment in Design critique", reporter: "Ana Ferreira", reason: "Two messages targeted a member's work after they left the room.", severity: "High", state: "Open", opened: ago(48 * MINUTE) },
      { id: "rp2", subject: "Recording shared outside workspace", reporter: "Tobias Krantz", reason: "A party recording link was posted in a public channel.", severity: "High", state: "Reviewing", opened: ago(6 * HOUR) },
      { id: "rp3", subject: "Impersonation in Launch room", reporter: "Marcus Bell", reason: "Display name matches a staff member, email domain does not.", severity: "High", state: "Open", opened: ago(20 * HOUR) },
      { id: "rp4", subject: "Spam invites from external account", reporter: "Ruth Adeyemi", reason: "Six guest invites sent within a minute from one account.", severity: "Medium", state: "Open", opened: ago(29 * HOUR) },
      { id: "rp5", subject: "Repeated off-topic posts", reporter: "Lina Sørensen", reason: "Forum thread drifted across several unrelated topics.", severity: "Low", state: "Resolved", opened: ago(4 * DAY) },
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
      { id: "a1", actor: "Dev Raman", action: "Opened party", target: "Launch room", at: ago(2 * HOUR) },
      { id: "a2", actor: "Kenji Mori", action: "Scheduled room", target: "Incident review", at: ago(4 * HOUR) },
      { id: "a3", actor: "Maya Okafor", action: "Invited member", target: "ana@wryxhub.com", at: ago(2 * DAY) },
      { id: "a4", actor: "Maya Okafor", action: "Suspended member", target: "Jon Park", at: ago(12 * DAY) },
      { id: "a5", actor: "Kenji Mori", action: "Resolved report", target: "Repeated off-topic posts", at: ago(4 * DAY) },
      { id: "a6", actor: "Dev Raman", action: "Updated settings", target: "Guest access", at: ago(9 * DAY) },
    ],
  };
}

// Reactive store for local mode
let currentAdminData: AdminData | null = null;
let adminLoaded = false;
const adminListeners = new Set<() => void>();

function emitAdminChange() {
  for (const listener of adminListeners) listener();
}

function readAdminStorage(): AdminData | null {
  try {
    const raw = localStorage.getItem(ADMIN_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function writeAdminStorage(data: AdminData) {
  try {
    localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore
  }
}

function getAdminSnapshot(): AdminData {
  if (!adminLoaded) {
    currentAdminData = readAdminStorage() ?? getDefaultAdminData();
    writeAdminStorage(currentAdminData);
    adminLoaded = true;
  }
  return currentAdminData!;
}

function subscribeAdmin(listener: () => void) {
  adminListeners.add(listener);
  return () => adminListeners.delete(listener);
}

if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key !== ADMIN_STORAGE_KEY) return;
    currentAdminData = readAdminStorage() ?? getDefaultAdminData();
    adminLoaded = true;
    emitAdminChange();
  });
}

// Mutations that work on local storage
function mutateAdminData(updater: (data: AdminData) => AdminData) {
  const current = getAdminSnapshot();
  const updated = updater(current);
  currentAdminData = updated;
  writeAdminStorage(updated);
  emitAdminChange();
}

export function useAdminData(): AdminData {
  // Check if we're in Convex mode (has ConvexProvider)
  const isConvexMode = typeof window !== "undefined" && 
    (import.meta.env.VITE_CONVEX_URL || import.meta.env.VITE_CLERK_PUBLISHABLE_KEY);
  
  if (isConvexMode) {
    // In Convex mode, we'd use useQuery - but for now fall back to local
    // The Convex integration would be added when credentials are configured
  }
  
  return useSyncExternalStore(subscribeAdmin, getAdminSnapshot, () => getDefaultAdminData());
}

// Action creators for local mode
export const adminActions = {
  inviteMember: (input: { name: string; email: string; role: MemberRole }) => {
    mutateAdminData((data) => {
      const newMember: Member = {
        id: `m${Date.now()}`,
        name: input.name.trim(),
        email: input.email.trim().toLowerCase(),
        role: input.role,
        status: "Invited",
        joined: new Date().toISOString(),
        lastSeen: "",
        rooms: 0,
      };
      return { ...data, members: [...data.members, newMember] };
    });
  },

  setMemberRole: (id: string, role: MemberRole) => {
    mutateAdminData((data) => ({
      ...data,
      members: data.members.map((m) => (m.id === id ? { ...m, role } : m)),
    }));
  },

  setMemberStatus: (id: string, status: MemberStatus) => {
    mutateAdminData((data) => ({
      ...data,
      members: data.members.map((m) => (m.id === id ? { ...m, status } : m)),
    }));
  },

  removeMember: (id: string) => {
    mutateAdminData((data) => ({
      ...data,
      members: data.members.filter((m) => m.id !== id),
    }));
  },

  createRoom: (input: { name: string; kind: RoomKind; topic: string }) => {
    mutateAdminData((data) => {
      const newRoom: Room = {
        id: `r${Date.now()}`,
        name: input.name.trim(),
        kind: input.kind,
        host: "Maya Okafor",
        topic: input.topic.trim() || "No topic set yet",
        people: 1,
        state: "Live",
        opened: new Date().toISOString(),
      };
      return { ...data, rooms: [...data.rooms, newRoom] };
    });
  },

  endRoom: (id: string) => {
    mutateAdminData((data) => ({
      ...data,
      rooms: data.rooms.map((r) => (r.id === id ? { ...r, state: "Ended" as RoomState, people: 0 } : r)),
    }));
  },

  setReportState: (id: string, state: ReportState) => {
    mutateAdminData((data) => ({
      ...data,
      reports: data.reports.map((r) => (r.id === id ? { ...r, state } : r)),
    }));
  },

  updateSettings: (patch: Partial<Settings>) => {
    mutateAdminData((data) => ({
      ...data,
      settings: { ...data.settings, ...patch },
    }));
  },

  resetWorkspace: () => {
    currentAdminData = getDefaultAdminData();
    writeAdminStorage(currentAdminData);
    emitAdminChange();
  },
};

// Export individual action functions for backward compatibility
export const inviteMember = adminActions.inviteMember;
export const setMemberRole = adminActions.setMemberRole;
export const setMemberStatus = adminActions.setMemberStatus;
export const removeMember = adminActions.removeMember;
export const createRoom = adminActions.createRoom;
export const endRoom = adminActions.endRoom;
export const setReportState = adminActions.setReportState;
export const updateSettings = adminActions.updateSettings;
export const resetWorkspace = adminActions.resetWorkspace;

export function timeAgo(iso: string): string {
  if (!iso) return "Never";
  const delta = Date.now() - new Date(iso).getTime();
  if (Number.isNaN(delta)) return "Unknown";

  const MINUTE = 60_000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;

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