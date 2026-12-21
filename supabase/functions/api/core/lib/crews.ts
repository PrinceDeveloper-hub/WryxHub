/**
 * Shared crew backend logic. Public functions in `convex/chat.ts` expose these
 * helpers. Database rows are read through a loose context because the generated
 * Convex data model only updates when `convex codegen` runs; the schema in
 * `convex/schema.ts` is the source of truth for the new tables.
 */
import {
  CREW_DEFAULT_CAPACITY,
  CREW_INVITE_TTL_MS,
  CREW_PRESENCE_TTL_MS,
  DEFAULT_CREW_EXTERNAL_ID,
  DEFAULT_CREW_NAME,
  canChangeCrewMemberRole,
  canDeleteCrew,
  canInviteToCrew,
  canLeaveCrew,
  canManageCrew,
  canRemoveCrewMember,
  canTransferCrewOwnership,
  cleanCrewDescription,
  cleanCrewName,
  generateCrewExternalId,
  hasCrewCapacity,
  isCrewPresenceFresh,
  normalizeCrewChannelName,
  validateCrewCapacity,
  validateCrewChannelName,
  validateCrewDescription,
  validateCrewName,
  validateCrewVisibility,
  type CrewRole,
} from "../../../_shared/crewRules.ts";
import {
  displayUsername,
  ensureActorUser,
  findActorUser,
  findUserByIdentifier,
  initialsFor,
  type ActorInput,
} from "./userHelpers.ts";

type AnyCtx = { db: any; auth?: any };
type CrewAction = "create" | "invite";

const RATE_WINDOW_MS = 60 * 60 * 1000;
const CREATE_RATE_LIMIT = 10;
const INVITE_RATE_LIMIT = 60;
const CHANNEL_MESSAGE_MAX_LENGTH = 2000;

const actorFields = {
  email: undefined as string | undefined,
  name: undefined as string | undefined,
  username: undefined as string | undefined,
  avatarUrl: undefined as string | undefined,
  ownerKey: undefined as string | undefined,
};

export function actorInput(args: Record<string, unknown>): ActorInput {
  return {
    email: typeof args.email === "string" ? args.email : undefined,
    name: typeof args.name === "string" ? args.name : undefined,
    username: typeof args.username === "string" ? args.username : undefined,
    avatarUrl: typeof args.avatarUrl === "string" ? args.avatarUrl : undefined,
    ownerKey: typeof args.ownerKey === "string" ? args.ownerKey : undefined,
  };
}

void actorFields;

function sameId(a: unknown, b: unknown) {
  return Boolean(a && b && String(a) === String(b));
}

function memberRole(row: any): CrewRole {
  return row?.role === "owner" || row?.role === "admin" ? row.role : "member";
}

function isActiveMember(row: any) {
  return Boolean(row?.userId && row?.membershipStatus === "active");
}

async function findCrew(ctx: AnyCtx, externalId: string) {
  if (!externalId) return null;
  const rows = await ctx.db
    .query("crews")
    .withIndex("by_external_id", (q: any) => q.eq("externalId", externalId))
    .collect();
  return (rows as any[]).find((row) => row.managed === true) ?? null;
}

async function findCrewIncludingLegacy(ctx: AnyCtx, externalId: string) {
  const rows = await ctx.db
    .query("crews")
    .withIndex("by_external_id", (q: any) => q.eq("externalId", externalId))
    .collect();
  return (rows as any[])[0] ?? null;
}

async function listMemberRows(ctx: AnyCtx, crewExternalId: string) {
  return (await ctx.db
    .query("crewMembers")
    .withIndex("by_crew", (q: any) => q.eq("crewExternalId", crewExternalId))
    .collect()) as any[];
}

async function getActiveMembers(ctx: AnyCtx, crewExternalId: string) {
  return (await listMemberRows(ctx, crewExternalId)).filter(isActiveMember);
}

async function findMemberRow(ctx: AnyCtx, crewExternalId: string, userId: unknown) {
  const rows = (await ctx.db
    .query("crewMembers")
    .withIndex("by_crew_user", (q: any) =>
      q.eq("crewExternalId", crewExternalId).eq("userId", userId),
    )
    .collect()) as any[];
  return rows[0] ?? null;
}

function memberPatchFromUser(user: any) {
  return {
    name: user?.name ?? "Member",
    email: user?.email ?? "",
    avatar: user?.avatarUrl ?? user?.image,
    initials: initialsFor(user?.name ?? "Member"),
  };
}

async function getFreshOnlineUserIds(
  ctx: AnyCtx,
  crewExternalId: string,
  members: any[],
  now = Date.now(),
) {
  const memberIds = new Set(members.map((row) => String(row.userId)));
  const sessions = (await ctx.db
    .query("crewPresenceSessions")
    .withIndex("by_crew", (q: any) => q.eq("crewExternalId", crewExternalId))
    .collect()) as any[];
  const online = new Set<string>();
  for (const session of sessions) {
    if (!memberIds.has(String(session.userId))) continue;
    if (!isCrewPresenceFresh(session.lastHeartbeatAt, now, CREW_PRESENCE_TTL_MS)) continue;
    online.add(String(session.userId));
  }
  return online;
}

async function findPendingInvitation(
  ctx: AnyCtx,
  crewExternalId: string,
  inviteeId: unknown,
  now = Date.now(),
) {
  const rows = (await ctx.db
    .query("crewInvitations")
    .withIndex("by_crew_invitee", (q: any) =>
      q.eq("crewExternalId", crewExternalId).eq("inviteeId", inviteeId),
    )
    .collect()) as any[];
  return (
    rows.find(
      (row) => row.status === "pending" && row.expiresAt > now && sameId(row.inviteeId, inviteeId),
    ) ?? null
  );
}

async function assertRateLimit(
  ctx: AnyCtx,
  userId: unknown,
  action: CrewAction,
  limit: number,
) {
  const now = Date.now();
  const cutoff = now - RATE_WINDOW_MS;
  const rows = (await ctx.db
    .query("crewRateLimits")
    .withIndex("by_user_action_created", (q: any) =>
      q.eq("userId", userId).eq("action", action).gte("createdAt", cutoff),
    )
    .collect()) as any[];
  if (rows.length >= limit) {
    throw new Error("Too many crew requests. Try again later.");
  }
  await ctx.db.insert("crewRateLimits", { userId, action, createdAt: now });
}

function makeInviteCode() {
  return `crew-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

async function baseCrewView(
  ctx: AnyCtx,
  crew: any,
  members: any[],
  onlineIds: Set<string>,
  actorRole: CrewRole | null,
  invited: boolean,
) {
  const ownerUser = crew.ownerId ? await ctx.db.get(crew.ownerId) : null;
  const ownerMember = members.find((row) => memberRole(row) === "owner");
  const ownerName = ownerUser?.name ?? ownerMember?.name ?? "Crew owner";
  const createdAt = crew.createdAt ?? crew._creationTime ?? 0;
  return {
    id: crew.externalId as string,
    name: crew.name as string,
    description: (crew.description ?? "") as string,
    category: (crew.category ?? "esports") as "esports" | "rpg" | "indie",
    visibility: (crew.visibility ?? "public") as "public" | "private",
    maxMembers: (crew.maxMembers ?? CREW_DEFAULT_CAPACITY) as number,
    allowMemberInvites: crew.allowMemberInvites !== false,
    isDefault: Boolean(crew.isDefault),
    ownerId: crew.ownerId ? String(crew.ownerId) : undefined,
    ownerName: ownerName as string,
    image: (crew.image ?? "") as string,
    featured: Boolean(crew.featured),
    members: members.length,
    online: onlineIds.size,
    joined: Boolean(actorRole),
    role: actorRole,
    invited,
    createdAt,
    updatedAt: (crew.updatedAt ?? createdAt) as number,
  };
}

async function requireCrewActor(ctx: AnyCtx, args: Record<string, unknown>) {
  return await ensureActorUser(ctx as any, actorInput(args));
}

async function requireReadActor(ctx: AnyCtx, args: Record<string, unknown>) {
  return await findActorUser(ctx as any, actorInput(args));
}

async function deletePresenceForUser(ctx: AnyCtx, crewExternalId: string, userId: unknown) {
  const rows = (await ctx.db
    .query("crewPresenceSessions")
    .withIndex("by_crew", (q: any) => q.eq("crewExternalId", crewExternalId))
    .collect()) as any[];
  for (const row of rows) {
    if (sameId(row.userId, userId)) await ctx.db.delete(row._id);
  }
}

/** Creates the single default crew if needed and keeps its membership row. */
export async function ensureDefaultCrewForUser(ctx: AnyCtx, user: any) {
  const now = Date.now();
  let crew = await findCrewIncludingLegacy(ctx, DEFAULT_CREW_EXTERNAL_ID);
  if (!crew) {
    const id = await ctx.db.insert("crews", {
      externalId: DEFAULT_CREW_EXTERNAL_ID,
      name: DEFAULT_CREW_NAME,
      category: "esports",
      members: 0,
      online: 0,
      image: "",
      joined: false,
      description: "The default WryxHub crew for every member.",
      featured: false,
      managed: true,
      ownerId: user._id,
      visibility: "public",
      maxMembers: 100000,
      allowMemberInvites: true,
      isDefault: true,
      createdAt: now,
      updatedAt: now,
    });
    crew = await ctx.db.get(id);
  } else if (!crew.managed) {
    // Convert a legacy row with the same id instead of creating a duplicate.
    await ctx.db.patch(crew._id, {
      managed: true,
      isDefault: true,
      ownerKey: undefined,
      ownerId: crew.ownerId ?? user._id,
      visibility: "public",
      maxMembers: crew.maxMembers ?? 100000,
      allowMemberInvites: true,
      createdAt: crew.createdAt ?? crew._creationTime ?? now,
      updatedAt: now,
    });
    crew = await ctx.db.get(crew._id);
  } else if (!crew.ownerId) {
    await ctx.db.patch(crew._id, { ownerId: user._id, updatedAt: now });
    crew = await ctx.db.get(crew._id);
  }
  if (!crew) throw new Error("Could not create the default crew.");

  const members = await listMemberRows(ctx, DEFAULT_CREW_EXTERNAL_ID);
  let mine = members.find((row) => sameId(row.userId, user._id));
  const role: CrewRole = sameId(crew.ownerId, user._id) ? "owner" : "member";
  if (!mine) {
    await ctx.db.insert("crewMembers", {
      crewExternalId: DEFAULT_CREW_EXTERNAL_ID,
      userId: user._id,
      ...memberPatchFromUser(user),
      role,
      membershipStatus: "active",
      joinedAt: now,
    });
  } else if (!isActiveMember(mine)) {
    await ctx.db.patch(mine._id, {
      ...memberPatchFromUser(user),
      role: memberRole(mine) === "owner" || role === "owner" ? role : memberRole(mine),
      membershipStatus: "active",
      joinedAt: now,
      leftAt: undefined,
    });
  }
  const active = await getActiveMembers(ctx, DEFAULT_CREW_EXTERNAL_ID);
  await ctx.db.patch(crew._id, { members: active.length, updatedAt: now });
  return crew;
}

export async function listCrews(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireReadActor(ctx, args);
  if (!actor) return [];
  const now = Date.now();
  const crews = ((await ctx.db.query("crews").collect()) as any[]).filter(
    (crew) => crew.managed === true,
  );
  const views: any[] = [];
  for (const crew of crews) {
    const members = await getActiveMembers(ctx, crew.externalId);
    const mine = members.find((row) => sameId(row.userId, actor._id));
    const role = mine ? memberRole(mine) : null;
    const isPublic = (crew.visibility ?? "public") === "public";
    if (!isPublic && !role) continue;
    const onlineIds = await getFreshOnlineUserIds(ctx, crew.externalId, members, now);
    const pending = !role ? await findPendingInvitation(ctx, crew.externalId, actor._id, now) : null;
    views.push(
      await baseCrewView(ctx, crew, members, onlineIds, role, Boolean(pending)),
    );
  }
  return views.sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    return b.createdAt - a.createdAt;
  });
}

export async function getCrewDetails(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireReadActor(ctx, args);
  if (!actor) return null;
  const externalId = typeof args.crewExternalId === "string" ? args.crewExternalId : "";
  const crew = await findCrew(ctx, externalId);
  if (!crew) return null;
  const now = Date.now();
  const members = await getActiveMembers(ctx, externalId);
  const mine = members.find((row) => sameId(row.userId, actor._id));
  const role = mine ? memberRole(mine) : null;
  const isPublic = (crew.visibility ?? "public") === "public";
  if (!isPublic && !role) return null;

  const onlineIds = await getFreshOnlineUserIds(ctx, externalId, members, now);
  const memberViews: any[] = [];
  for (const row of members) {
    const user = row.userId ? await ctx.db.get(row.userId) : null;
    memberViews.push({
      userId: String(row.userId),
      name: user?.name ?? row.name ?? "Member",
      username: user ? displayUsername(user) : undefined,
      avatarUrl: user?.avatarUrl ?? user?.image ?? row.avatar,
      avatarUpdatedAt: user?.avatarUpdatedAt,
      role: memberRole(row),
      joinedAt: row.joinedAt ?? 0,
      online: onlineIds.has(String(row.userId)),
      isSelf: sameId(row.userId, actor._id),
    });
  }
  const roleRank: Record<string, number> = { owner: 0, admin: 1, member: 2 };
  memberViews.sort(
    (a, b) =>
      roleRank[a.role] - roleRank[b.role] ||
      Number(b.online) - Number(a.online) ||
      a.name.localeCompare(b.name),
  );

  const channels = ((await ctx.db
    .query("crewChannels")
    .withIndex("by_crew", (q: any) => q.eq("crewExternalId", externalId))
    .collect()) as any[])
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((channel) => ({
      id: String(channel._id),
      name: channel.name as string,
      type: channel.type as "text" | "voice",
      createdById: String(channel.createdBy),
      createdByName: channel.createdByName as string,
      createdAt: channel.createdAt as number,
    }));

  const pendingInvitations: any[] = [];
  if (canManageCrew(role)) {
    const rows = (await ctx.db
      .query("crewInvitations")
      .withIndex("by_crew", (q: any) => q.eq("crewExternalId", externalId))
      .collect()) as any[];
    for (const row of rows) {
      if (row.status !== "pending" || row.expiresAt <= now) continue;
      const invitee = row.inviteeId ? await ctx.db.get(row.inviteeId) : null;
      pendingInvitations.push({
        id: String(row._id),
        invitee: {
          userId: row.inviteeId ? String(row.inviteeId) : "",
          name: invitee?.name ?? "Member",
          username: invitee ? displayUsername(invitee) : undefined,
        },
        status: row.status as string,
        expiresAt: row.expiresAt as number,
      });
    }
  }

  const isDefault = Boolean(crew.isDefault);
  return {
    crew: await baseCrewView(ctx, crew, members, onlineIds, role, false),
    members: memberViews,
    channels,
    pendingInvitations,
    canManage: canManageCrew(role),
    canInvite: canInviteToCrew(role, crew.allowMemberInvites !== false),
    canLeave: canLeaveCrew({ role, isDefault, isOwner: role === "owner" }),
    canDelete: canDeleteCrew(role, isDefault),
    canTransfer: canTransferCrewOwnership(role, isDefault),
    isOwner: role === "owner",
  };
}

export async function listInvitations(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireReadActor(ctx, args);
  if (!actor) return [];
  const now = Date.now();
  const rows = (await ctx.db
    .query("crewInvitations")
    .withIndex("by_invitee", (q: any) => q.eq("inviteeId", actor._id))
    .collect()) as any[];
  const invitations: any[] = [];
  for (const row of rows) {
    if (row.status !== "pending" || row.expiresAt <= now) continue;
    const crew = await findCrew(ctx, row.crewExternalId);
    if (!crew) continue;
    const inviter = await ctx.db.get(row.inviterId);
    invitations.push({
      id: String(row._id),
      crewId: crew.externalId as string,
      crewName: crew.name as string,
      crewDescription: crew.description as string | undefined,
      visibility: (crew.visibility ?? "public") as "public" | "private",
      inviterName: inviter?.name ?? "Crew member",
      expiresAt: row.expiresAt as number,
      createdAt: row.createdAt as number,
    });
  }
  return invitations.sort((a, b) => b.createdAt - a.createdAt);
}

export async function listChannelMessages(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireReadActor(ctx, args);
  if (!actor) return [];
  const crewExternalId = typeof args.crewExternalId === "string" ? args.crewExternalId : "";
  const channelId = typeof args.channelId === "string" ? args.channelId : "";
  const crew = await findCrew(ctx, crewExternalId);
  if (!crew) return [];
  const members = await getActiveMembers(ctx, crewExternalId);
  if (!members.some((row) => sameId(row.userId, actor._id))) return [];
  const channels = (await ctx.db
    .query("crewChannels")
    .withIndex("by_crew", (q: any) => q.eq("crewExternalId", crewExternalId))
    .collect()) as any[];
  if (!channels.some((channel) => String(channel._id) === channelId)) return [];
  return ((await ctx.db
    .query("crewChannelMessages")
    .withIndex("by_channel_created", (q: any) => q.eq("channelId", channelId))
    .collect()) as any[])
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(-200)
    .map((row) => ({
      id: String(row._id),
      channelId: row.channelId as string,
      authorId: String(row.authorId),
      authorName: row.authorName as string,
      authorAvatar: row.authorAvatar as string | undefined,
      text: row.text as string,
      createdAt: row.createdAt as number,
    }));
}

export async function createCrew(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireCrewActor(ctx, args);
  const nameError = validateCrewName(args.name as string);
  if (nameError) throw new Error(nameError);
  const description = cleanCrewDescription(args.description as string);
  const descError = validateCrewDescription(description);
  if (descError) throw new Error(descError);
  const visibility = args.visibility as string;
  const visibilityError = validateCrewVisibility(visibility);
  if (visibilityError) throw new Error(visibilityError);
  const maxMembers = Number(args.maxMembers);
  const capacityError = validateCrewCapacity(maxMembers);
  if (capacityError) throw new Error(capacityError);

  await assertRateLimit(ctx, actor._id, "create", CREATE_RATE_LIMIT);
  const name = cleanCrewName(args.name as string);
  const now = Date.now();
  let externalId = generateCrewExternalId(now, Math.random());
  while (await findCrewIncludingLegacy(ctx, externalId)) {
    externalId = generateCrewExternalId(Date.now(), Math.random());
  }
  const crewId = await ctx.db.insert("crews", {
    externalId,
    name,
    category: "esports",
    members: 1,
    online: 0,
    image: "",
    joined: false,
    description,
    featured: false,
    managed: true,
    ownerId: actor._id,
    visibility,
    maxMembers,
    allowMemberInvites: true,
    isDefault: false,
    createdAt: now,
    updatedAt: now,
  });
  await ctx.db.insert("crewMembers", {
    crewExternalId: externalId,
    userId: actor._id,
    ...memberPatchFromUser(actor),
    role: "owner",
    membershipStatus: "active",
    joinedAt: now,
  });
  return {
    ok: true,
    message: `Created crew ${name}.`,
    crewId: String(crewId),
    externalId,
  };
}

export async function updateCrewSettings(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireCrewActor(ctx, args);
  const externalId = typeof args.crewExternalId === "string" ? args.crewExternalId : "";
  const crew = await findCrew(ctx, externalId);
  if (!crew) throw new Error("Crew not found.");
  const members = await getActiveMembers(ctx, externalId);
  const mine = members.find((row) => sameId(row.userId, actor._id));
  const role = mine ? memberRole(mine) : null;
  if (!canManageCrew(role)) {
    throw new Error("Only the crew owner or an admin can change settings.");
  }

  const nextName = args.name !== undefined ? cleanCrewName(args.name as string) : crew.name;
  const nextDescription =
    args.description !== undefined
      ? cleanCrewDescription(args.description as string)
      : (crew.description ?? "");
  const nextVisibility =
    args.visibility !== undefined ? (args.visibility as string) : (crew.visibility ?? "public");
  const currentMax = crew.maxMembers ?? CREW_DEFAULT_CAPACITY;
  const nextMax = args.maxMembers !== undefined ? Number(args.maxMembers) : currentMax;
  const nextAllowInvites =
    args.allowMemberInvites !== undefined
      ? Boolean(args.allowMemberInvites)
      : crew.allowMemberInvites !== false;

  for (const error of [
    validateCrewName(nextName),
    validateCrewDescription(nextDescription),
    validateCrewVisibility(nextVisibility),
    validateCrewCapacity(nextMax),
  ]) {
    if (error) throw new Error(error);
  }
  if (nextMax < members.length) {
    throw new Error(
      `Cannot set maximum members below the current member count (${members.length}).`,
    );
  }
  if (crew.isDefault) {
    if (nextVisibility !== "public") {
      throw new Error("The default crew must remain public.");
    }
    if (nextMax < 100000) {
      throw new Error("The default crew must keep room for every member.");
    }
  }
  const now = Date.now();
  await ctx.db.patch(crew._id, {
    name: nextName,
    description: nextDescription,
    visibility: nextVisibility,
    maxMembers: nextMax,
    allowMemberInvites: nextAllowInvites,
    updatedAt: now,
  });
  return { ok: true, message: "Crew settings updated.", crewId: externalId };
}

export async function joinCrew(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireCrewActor(ctx, args);
  const externalId = typeof args.crewExternalId === "string" ? args.crewExternalId : "";
  const crew = await findCrew(ctx, externalId);
  if (!crew) throw new Error("Crew not found.");
  const members = await getActiveMembers(ctx, externalId);
  const mine = await findMemberRow(ctx, externalId, actor._id);
  if (mine && isActiveMember(mine)) {
    return { ok: true, message: "You are already a member.", crewId: externalId };
  }
  const isPrivate = (crew.visibility ?? "public") === "private";
  const now = Date.now();
  let invitation = null;
  if (isPrivate) {
    invitation = await findPendingInvitation(ctx, externalId, actor._id, now);
    if (!invitation) {
      throw new Error("This crew is private. You need an invitation to join.");
    }
  }
  const maxMembers = crew.maxMembers ?? CREW_DEFAULT_CAPACITY;
  if (!hasCrewCapacity(members.length, maxMembers)) {
    throw new Error("This crew is full.");
  }
  const role: CrewRole = sameId(crew.ownerId, actor._id) ? "owner" : "member";
  if (mine) {
    await ctx.db.patch(mine._id, {
      ...memberPatchFromUser(actor),
      role,
      membershipStatus: "active",
      joinedAt: now,
      leftAt: undefined,
    });
  } else {
    await ctx.db.insert("crewMembers", {
      crewExternalId: externalId,
      userId: actor._id,
      ...memberPatchFromUser(actor),
      role,
      membershipStatus: "active",
      joinedAt: now,
    });
  }
  if (invitation) {
    await ctx.db.patch(invitation._id, { status: "accepted", updatedAt: now });
  }
  await ctx.db.patch(crew._id, {
    members: members.length + 1,
    updatedAt: now,
  });
  return { ok: true, message: `Joined ${crew.name}.`, crewId: externalId };
}

export async function leaveCrew(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireCrewActor(ctx, args);
  const externalId = typeof args.crewExternalId === "string" ? args.crewExternalId : "";
  const crew = await findCrew(ctx, externalId);
  if (!crew) throw new Error("Crew not found.");
  if (crew.isDefault) throw new Error("You cannot leave the default crew.");
  const members = await getActiveMembers(ctx, externalId);
  const mine = members.find((row) => sameId(row.userId, actor._id));
  if (!mine) return { ok: true, message: "You are not a member of this crew." };
  if (memberRole(mine) === "owner" || sameId(crew.ownerId, actor._id)) {
    throw new Error("Transfer ownership before leaving this crew.");
  }
  const now = Date.now();
  await ctx.db.patch(mine._id, {
    membershipStatus: "left",
    leftAt: now,
  });
  await deletePresenceForUser(ctx, externalId, actor._id);
  await ctx.db.patch(crew._id, {
    members: Math.max(members.length - 1, 0),
    updatedAt: now,
  });
  return { ok: true, message: `Left ${crew.name}.`, crewId: externalId };
}

export async function inviteCrewMember(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireCrewActor(ctx, args);
  const externalId = typeof args.crewExternalId === "string" ? args.crewExternalId : "";
  const crew = await findCrew(ctx, externalId);
  if (!crew) throw new Error("Crew not found.");
  const members = await getActiveMembers(ctx, externalId);
  const mine = members.find((row) => sameId(row.userId, actor._id));
  const role = mine ? memberRole(mine) : null;
  if (!canInviteToCrew(role, crew.allowMemberInvites !== false)) {
    throw new Error("You do not have permission to invite members to this crew.");
  }

  let invitee: any = null;
  const inviteeUserId =
    typeof args.inviteeUserId === "string" ? args.inviteeUserId.trim() : "";
  const identifier = typeof args.identifier === "string" ? args.identifier.trim() : "";
  if (inviteeUserId) {
    const normalized = ctx.db.normalizeId("users", inviteeUserId);
    if (normalized) invitee = await ctx.db.get(normalized);
  } else if (identifier) {
    invitee = await findUserByIdentifier(ctx as any, identifier);
  }
  if (!invitee) throw new Error("User not found.");
  if (sameId(invitee._id, actor._id)) throw new Error("You cannot invite yourself.");
  if (members.some((row) => sameId(row.userId, invitee._id))) {
    throw new Error("This user is already a member of this crew.");
  }
  const now = Date.now();
  const existing = await findPendingInvitation(ctx, externalId, invitee._id, now);
  if (existing) {
    return {
      ok: true,
      message: `Invitation to ${invitee.name} is already pending.`,
      crewId: externalId,
      invitationId: String(existing._id),
    };
  }
  await assertRateLimit(ctx, actor._id, "invite", INVITE_RATE_LIMIT);
  const invitationId = await ctx.db.insert("crewInvitations", {
    crewExternalId: externalId,
    inviterId: actor._id,
    inviteeId: invitee._id,
    inviteCode: makeInviteCode(),
    status: "pending",
    expiresAt: now + CREW_INVITE_TTL_MS,
    createdAt: now,
    updatedAt: now,
  });
  return {
    ok: true,
    message: `Invited ${invitee.name} to ${crew.name}.`,
    crewId: externalId,
    invitationId: String(invitationId),
  };
}

export async function respondCrewInvitation(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireCrewActor(ctx, args);
  const invitationId = typeof args.invitationId === "string" ? args.invitationId : "";
  const normalized = ctx.db.normalizeId("crewInvitations", invitationId);
  const invitation = normalized ? await ctx.db.get(normalized) : null;
  if (!invitation) throw new Error("Invitation not found.");
  if (!sameId(invitation.inviteeId, actor._id)) {
    throw new Error("This invitation belongs to another user.");
  }
  if (invitation.status !== "pending") {
    throw new Error("This invitation is no longer pending.");
  }
  const now = Date.now();
  if (invitation.expiresAt <= now) {
    await ctx.db.patch(invitation._id, { status: "expired", updatedAt: now });
    throw new Error("This invitation has expired.");
  }
  if (args.action === "decline") {
    await ctx.db.patch(invitation._id, { status: "declined", updatedAt: now });
    return { ok: true, message: "Invitation declined.", crewId: invitation.crewExternalId };
  }
  if (args.action !== "accept") throw new Error("Invalid invitation action.");

  const externalId = invitation.crewExternalId as string;
  const crew = await findCrew(ctx, externalId);
  if (!crew) throw new Error("Crew not found.");
  const members = await getActiveMembers(ctx, externalId);
  if (members.some((row) => sameId(row.userId, actor._id))) {
    await ctx.db.patch(invitation._id, { status: "accepted", updatedAt: now });
    return { ok: true, message: "You are already a member.", crewId: externalId };
  }
  const maxMembers = crew.maxMembers ?? CREW_DEFAULT_CAPACITY;
  if (!hasCrewCapacity(members.length, maxMembers)) {
    throw new Error("This crew is full.");
  }
  const role: CrewRole = sameId(crew.ownerId, actor._id) ? "owner" : "member";
  const mine = await findMemberRow(ctx, externalId, actor._id);
  if (mine) {
    await ctx.db.patch(mine._id, {
      ...memberPatchFromUser(actor),
      role,
      membershipStatus: "active",
      joinedAt: now,
      leftAt: undefined,
    });
  } else {
    await ctx.db.insert("crewMembers", {
      crewExternalId: externalId,
      userId: actor._id,
      ...memberPatchFromUser(actor),
      role,
      membershipStatus: "active",
      joinedAt: now,
    });
  }
  await ctx.db.patch(invitation._id, { status: "accepted", updatedAt: now });
  await ctx.db.patch(crew._id, { members: members.length + 1, updatedAt: now });
  return { ok: true, message: `Joined ${crew.name}.`, crewId: externalId };
}

export async function removeCrewMember(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireCrewActor(ctx, args);
  const externalId = typeof args.crewExternalId === "string" ? args.crewExternalId : "";
  const targetUserId = typeof args.userId === "string" ? args.userId : "";
  const crew = await findCrew(ctx, externalId);
  if (!crew) throw new Error("Crew not found.");
  const members = await getActiveMembers(ctx, externalId);
  const mine = members.find((row) => sameId(row.userId, actor._id));
  const actorRole = mine ? memberRole(mine) : null;
  const target = members.find((row) => sameId(row.userId, targetUserId));
  if (!target) throw new Error("Member not found.");
  if (crew.isDefault) throw new Error("Members cannot be removed from the default crew.");
  if (!actorRole) throw new Error("You are not a member of this crew.");
  if (sameId(target.userId, actor._id)) throw new Error("Use Leave crew to remove yourself.");
  if (memberRole(target) === "owner") throw new Error("The crew owner cannot be removed.");
  if (
    !canRemoveCrewMember({
      actorRole,
      targetRole: memberRole(target),
      actorId: String(actor._id),
      targetId: String(target.userId),
      isDefault: Boolean(crew.isDefault),
    })
  ) {
    throw new Error("You do not have permission to remove this member.");
  }
  const now = Date.now();
  await ctx.db.patch(target._id, { membershipStatus: "removed", leftAt: now });
  await deletePresenceForUser(ctx, externalId, target.userId);
  await ctx.db.patch(crew._id, {
    members: Math.max(members.length - 1, 0),
    updatedAt: now,
  });
  return { ok: true, message: "Member removed.", crewId: externalId };
}

export async function setCrewMemberRole(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireCrewActor(ctx, args);
  const externalId = typeof args.crewExternalId === "string" ? args.crewExternalId : "";
  const targetUserId = typeof args.userId === "string" ? args.userId : "";
  const roleArg = args.role;
  if (roleArg !== "admin" && roleArg !== "member") {
    throw new Error("Role must be admin or member.");
  }
  const crew = await findCrew(ctx, externalId);
  if (!crew) throw new Error("Crew not found.");
  const members = await getActiveMembers(ctx, externalId);
  const mine = members.find((row) => sameId(row.userId, actor._id));
  const actorRole = mine ? memberRole(mine) : null;
  if (!canChangeCrewMemberRole(actorRole)) {
    throw new Error("Only the crew owner can change member roles.");
  }
  const target = members.find((row) => sameId(row.userId, targetUserId));
  if (!target) throw new Error("Member not found.");
  if (memberRole(target) === "owner") throw new Error("Transfer ownership to change the owner.");
  await ctx.db.patch(target._id, { role: roleArg });
  await ctx.db.patch(crew._id, { updatedAt: Date.now() });
  return { ok: true, message: "Member role updated.", crewId: externalId };
}

export async function transferCrewOwnership(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireCrewActor(ctx, args);
  const externalId = typeof args.crewExternalId === "string" ? args.crewExternalId : "";
  const newOwnerId = typeof args.newOwnerUserId === "string" ? args.newOwnerUserId : "";
  const crew = await findCrew(ctx, externalId);
  if (!crew) throw new Error("Crew not found.");
  const members = await getActiveMembers(ctx, externalId);
  const mine = members.find((row) => sameId(row.userId, actor._id));
  const actorRole = mine ? memberRole(mine) : null;
  if (crew.isDefault) throw new Error("The default crew's ownership cannot be changed.");
  if (!canTransferCrewOwnership(actorRole, Boolean(crew.isDefault))) {
    throw new Error("Only the crew owner can transfer ownership.");
  }
  const target = members.find((row) => sameId(row.userId, newOwnerId));
  if (!target) throw new Error("The new owner must be an active member of this crew.");
  if (sameId(target.userId, actor._id)) throw new Error("You already own this crew.");
  const now = Date.now();
  await ctx.db.patch(crew._id, { ownerId: target.userId, updatedAt: now });
  if (mine) await ctx.db.patch(mine._id, { role: "admin" });
  await ctx.db.patch(target._id, { role: "owner" });
  return { ok: true, message: "Crew ownership transferred.", crewId: externalId };
}

export async function deleteCrew(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireCrewActor(ctx, args);
  const externalId = typeof args.crewExternalId === "string" ? args.crewExternalId : "";
  const crew = await findCrew(ctx, externalId);
  if (!crew) throw new Error("Crew not found.");
  const members = await getActiveMembers(ctx, externalId);
  const mine = members.find((row) => sameId(row.userId, actor._id));
  const actorRole = mine ? memberRole(mine) : null;
  if (crew.isDefault) throw new Error("The default crew cannot be deleted.");
  if (!canDeleteCrew(actorRole, Boolean(crew.isDefault))) {
    throw new Error("Only the crew owner can delete this crew.");
  }
  for (const table of [
    "crewMembers",
    "crewInvitations",
    "crewChannels",
    "crewChannelMessages",
    "crewPresenceSessions",
  ]) {
    const rows = (await ctx.db
      .query(table)
      .withIndex("by_crew", (q: any) => q.eq("crewExternalId", externalId))
      .collect()) as any[];
    for (const row of rows) await ctx.db.delete(row._id);
  }
  await ctx.db.delete(crew._id);
  return { ok: true, message: `Deleted ${crew.name}.`, crewId: externalId };
}

export async function createCrewChannel(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireCrewActor(ctx, args);
  const externalId = typeof args.crewExternalId === "string" ? args.crewExternalId : "";
  const crew = await findCrew(ctx, externalId);
  if (!crew) throw new Error("Crew not found.");
  const members = await getActiveMembers(ctx, externalId);
  const mine = members.find((row) => sameId(row.userId, actor._id));
  const role = mine ? memberRole(mine) : null;
  if (!canManageCrew(role)) {
    throw new Error("Only the crew owner or an admin can create channels.");
  }
  const nameError = validateCrewChannelName(args.name as string);
  if (nameError) throw new Error(nameError);
  const type = args.type === "voice" ? "voice" : args.type === "text" ? "text" : null;
  if (!type) throw new Error("Choose a text or voice channel.");
  const name = cleanCrewName(args.name as string);
  const normalized = normalizeCrewChannelName(name);
  const channels = (await ctx.db
    .query("crewChannels")
    .withIndex("by_crew", (q: any) => q.eq("crewExternalId", externalId))
    .collect()) as any[];
  if (channels.some((channel) => normalizeCrewChannelName(channel.name) === normalized)) {
    throw new Error(`Channel #${normalized} already exists in this crew.`);
  }
  const now = Date.now();
  const channelId = await ctx.db.insert("crewChannels", {
    crewExternalId: externalId,
    name,
    type,
    createdBy: actor._id,
    createdByName: actor.name,
    createdAt: now,
  });
  return {
    ok: true,
    message: `Created ${type} channel #${normalized}.`,
    crewId: externalId,
    channelId: String(channelId),
  };
}

export async function sendCrewChannelMessage(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireCrewActor(ctx, args);
  const externalId = typeof args.crewExternalId === "string" ? args.crewExternalId : "";
  const channelId = typeof args.channelId === "string" ? args.channelId : "";
  const text = (typeof args.text === "string" ? args.text : "").trim();
  if (!text) throw new Error("Message cannot be empty.");
  if (text.length > CHANNEL_MESSAGE_MAX_LENGTH) throw new Error("Message is too long.");
  const crew = await findCrew(ctx, externalId);
  if (!crew) throw new Error("Crew not found.");
  const members = await getActiveMembers(ctx, externalId);
  if (!members.some((row) => sameId(row.userId, actor._id))) {
    throw new Error("Join this crew to send channel messages.");
  }
  const channels = (await ctx.db
    .query("crewChannels")
    .withIndex("by_crew", (q: any) => q.eq("crewExternalId", externalId))
    .collect()) as any[];
  const channel = channels.find((row) => String(row._id) === channelId);
  if (!channel) throw new Error("Channel not found.");
  if (channel.type !== "text") throw new Error("Voice channels do not accept text messages.");
  const now = Date.now();
  const id = await ctx.db.insert("crewChannelMessages", {
    crewExternalId: externalId,
    channelId,
    authorId: actor._id,
    authorName: actor.name,
    authorAvatar: actor.avatarUrl ?? actor.image,
    text,
    createdAt: now,
  });
  return { ok: true, message: "Message sent.", crewId: externalId, channelId, messageId: String(id) };
}

export async function heartbeatCrewPresence(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireReadActor(ctx, args);
  if (!actor) throw new Error("Sign in to update crew presence.");
  const sessionId = typeof args.sessionId === "string" ? args.sessionId.trim() : "";
  if (!sessionId || sessionId.length > 128) throw new Error("Invalid presence session.");
  const crewIds = Array.isArray(args.crewExternalIds)
    ? Array.from(new Set(args.crewExternalIds.filter((id): id is string => typeof id === "string")))
    : [];
  const now = Date.now();
  const updatedCrewIds: string[] = [];
  for (const crewExternalId of crewIds.slice(0, 100)) {
    const crew = await findCrew(ctx, crewExternalId);
    if (!crew) continue;
    const members = await getActiveMembers(ctx, crewExternalId);
    if (!members.some((row) => sameId(row.userId, actor._id))) continue;
    const existing = (await ctx.db
      .query("crewPresenceSessions")
      .withIndex("by_crew_user_session", (q: any) =>
        q
          .eq("crewExternalId", crewExternalId)
          .eq("userId", actor._id)
          .eq("sessionId", sessionId),
      )
      .collect()) as any[];
    if (existing[0]) {
      await ctx.db.patch(existing[0]._id, { lastHeartbeatAt: now });
    } else {
      await ctx.db.insert("crewPresenceSessions", {
        crewExternalId,
        userId: actor._id,
        sessionId,
        lastHeartbeatAt: now,
        connectedAt: now,
      });
    }
    // Server-managed stale-session cleanup.
    const sessions = (await ctx.db
      .query("crewPresenceSessions")
      .withIndex("by_crew", (q: any) => q.eq("crewExternalId", crewExternalId))
      .collect()) as any[];
    for (const session of sessions) {
      if (!isCrewPresenceFresh(session.lastHeartbeatAt, now, CREW_PRESENCE_TTL_MS)) {
        await ctx.db.delete(session._id);
      }
    }
    updatedCrewIds.push(crewExternalId);
  }
  return { ok: true, message: "Presence updated.", updatedCrewIds, now };
}

export async function leaveCrewPresence(ctx: AnyCtx, args: Record<string, unknown>) {
  const actor = await requireReadActor(ctx, args);
  if (!actor) return { ok: true, message: "Signed out.", removed: 0 };
  const sessionId = typeof args.sessionId === "string" ? args.sessionId.trim() : "";
  if (!sessionId) return { ok: true, message: "No session.", removed: 0 };
  const crewIds = Array.isArray(args.crewExternalIds)
    ? args.crewExternalIds.filter((id: unknown): id is string => typeof id === "string")
    : [];
  let removed = 0;
  for (const crewExternalId of crewIds.slice(0, 100)) {
    const rows = (await ctx.db
      .query("crewPresenceSessions")
      .withIndex("by_crew_user_session", (q: any) =>
        q
          .eq("crewExternalId", crewExternalId)
          .eq("userId", actor._id)
          .eq("sessionId", sessionId),
      )
      .collect()) as any[];
    for (const row of rows) {
      await ctx.db.delete(row._id);
      removed += 1;
    }
  }
  return { ok: true, message: "Presence left.", removed };
}
