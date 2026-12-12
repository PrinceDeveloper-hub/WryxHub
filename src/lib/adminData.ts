import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";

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

export function useAdminData(): AdminData {
  const data = useQuery(api.workspace.getWorkspaceData);
  
  if (!data) {
    return {
      members: [],
      rooms: [],
      reports: [],
      settings: {
        workspace: "",
        domain: "",
        allowGuests: true,
        requireApproval: false,
        aiDigest: true,
        partyLimit: 0,
        retentionDays: 0,
      },
      activity: [],
    };
  }

  return {
    members: data.members.map(m => ({ ...m, id: m._id })),
    rooms: data.rooms.map(r => ({ ...r, id: r._id })),
    reports: data.reports.map(rep => ({ ...rep, id: rep._id })),
    settings: {
      workspace: data.settings.workspace,
      domain: data.settings.domain,
      allowGuests: data.settings.allowGuests,
      requireApproval: data.settings.requireApproval,
      aiDigest: data.settings.aiDigest,
      partyLimit: data.settings.partyLimit,
      retentionDays: data.settings.retentionDays,
    },
    activity: data.activity.map(a => ({ ...a, id: a._id })),
  };
}

export function inviteMember(_input: { name: string; email: string; role: MemberRole }) {}
export function setMemberRole(_id: string, _role: MemberRole) {}
export function setMemberStatus(_id: string, _status: MemberStatus) {}
export function removeMember(_id: string) {}
export function createRoom(_input: { name: string; kind: RoomKind; topic: string }) {}
export function endRoom(_id: string) {}
export function setReportState(_id: string, _state: ReportState) {}
export function updateSettings(_patch: Partial<Settings>) {}
export function resetWorkspace() {}

export function useAdminActions() {
  const invite = useMutation(api.workspace.inviteMember);
  const setRole = useMutation(api.workspace.setMemberRole);
  const setStatus = useMutation(api.workspace.setMemberStatus);
  const remove = useMutation(api.workspace.removeMember);
  const createRoomMutation = useMutation(api.workspace.createRoom);
  const endRoomMutation = useMutation(api.workspace.endRoom);
  const setReportStateMutation = useMutation(api.workspace.setReportState);
  const updateSettingsMutation = useMutation(api.workspace.updateSettings);
  const seedWorkspaceMutation = useMutation(api.workspace.seedWorkspace);

  return {
    inviteMember: (args: { name: string; email: string; role: MemberRole }) => invite(args),
    setMemberRole: (id: string, role: MemberRole) => setRole({ id: id as Id<"members">, role }),
    setMemberStatus: (id: string, status: MemberStatus) => setStatus({ id: id as Id<"members">, status }),
    removeMember: (id: string) => remove({ id: id as Id<"members"> }),
    createRoom: (args: { name: string; kind: RoomKind; topic: string }) => createRoomMutation(args),
    endRoom: (id: string) => endRoomMutation({ id: id as Id<"rooms"> }),
    setReportState: (id: string, state: ReportState) => setReportStateMutation({ id: id as Id<"reports">, state }),
    updateSettings: (patch: Partial<Settings>) => updateSettingsMutation(patch),
    resetWorkspace: () => seedWorkspaceMutation({}),
  };
}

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
