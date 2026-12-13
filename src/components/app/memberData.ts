/**
 * Mock workspace members and activity used by the app shell panels and the
 * dashboard. One source so the members panel and the dashboard never disagree.
 */

export type MemberStatus = "online" | "idle" | "dnd" | "offline";
export type MemberRole = "Owner" | "Admin" | "Member" | "Guest";

export type Member = {
  id: string;
  name: string;
  role: MemberRole;
  status: MemberStatus;
};

export type ActivityEntry = {
  id: string;
  actor: string;
  action: string;
  target: string;
  at: string;
};

export const MEMBERS: Member[] = [
  { id: "1", name: "Maya Okafor", role: "Owner", status: "online" },
  { id: "2", name: "Dev Raman", role: "Admin", status: "online" },
  { id: "3", name: "Kenji Mori", role: "Admin", status: "idle" },
  { id: "4", name: "Lina Sørensen", role: "Member", status: "online" },
  { id: "5", name: "Tobias Krantz", role: "Member", status: "dnd" },
  { id: "6", name: "Priya Nair", role: "Member", status: "offline" },
  { id: "7", name: "Ruth Adeyemi", role: "Member", status: "offline" },
  { id: "8", name: "Sana Qureshi", role: "Member", status: "online" },
  { id: "9", name: "Nina Horvat", role: "Member", status: "idle" },
  { id: "10", name: "Marcus Bell", role: "Guest", status: "online" },
];

export const ACTIVITY: ActivityEntry[] = [
  { id: "1", actor: "Dev Raman", action: "opened party", target: "Launch room", at: "2h ago" },
  { id: "2", actor: "Kenji Mori", action: "scheduled room", target: "Incident review", at: "4h ago" },
  { id: "3", actor: "Maya Okafor", action: "invited member", target: "ana@wryxhub.com", at: "2d ago" },
  { id: "4", actor: "Maya Okafor", action: "suspended member", target: "Jon Park", at: "12d ago" },
  { id: "5", actor: "Kenji Mori", action: "resolved report", target: "Repeated off-topic posts", at: "4d ago" },
];
