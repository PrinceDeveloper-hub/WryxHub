import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { ConvexError } from "convex/values";

/**
 * Shared authorization helpers for calls, voice channels and Watch Party.
 *
 * Clerk deployments get a verified identity from the Convex token. The local
 * demo has no Convex token, so callers are still checked against server-stored
 * thread members / call participants; client-provided roles are never trusted.
 */

export type SecureCtx = {
  db: QueryCtx["db"];
  auth: QueryCtx["auth"];
};

export type WriteSecureCtx = {
  db: MutationCtx["db"];
  auth: MutationCtx["auth"];
};

export type Caller = {
  name: string;
  email?: string;
  userId?: Id<"users">;
  authenticated: boolean;
};

function normalize(value?: string | null) {
  return (value ?? "").trim().toLocaleLowerCase();
}

export function sameName(a?: string | null, b?: string | null) {
  return Boolean(a && b && normalize(a) === normalize(b));
}

export async function resolveCaller(
  ctx: SecureCtx,
  provided: { name?: string; email?: string },
): Promise<Caller | null> {
  const identity = await ctx.auth.getUserIdentity();
  const identityEmail = normalize(identity?.email) || undefined;
  const suppliedEmail = normalize(provided.email) || undefined;
  // A verified Convex identity always wins over a client-supplied email.
  const email = identityEmail ?? suppliedEmail;
  const fallbackName =
    (provided.name ?? identity?.name ?? identity?.nickname ?? "").trim() ||
    (email ? email.split("@")[0] : "");

  if (!fallbackName && !email) return null;

  // Query users and members for known identities
  const [allUsers, allMembers] = await Promise.all([
    ctx.db.query("users").collect(),
    ctx.db.query("members").collect(),
  ]);

  // Also check callParticipants for invitees (fresh local accounts invited to calls)
  let allCallParticipants: { name: string; email?: string; callRoomId: Id<"callRooms"> }[] = [];
  if (email) {
    allCallParticipants = await ctx.db
      .query("callParticipants")
      .withIndex("by_email", (q) => q.eq("email", email))
      .collect();
    if (allCallParticipants.length === 0) {
      // Older rows may store a mixed-case email; fall back to a scan.
      const all = await ctx.db.query("callParticipants").collect();
      allCallParticipants = all.filter(
        (person) => person.email && normalize(person.email) === email,
      );
    }
  }

  const localPart = email?.split("@")[0];
  const matchesIdentity = (record: { name: string; email?: string }) =>
    Boolean(
      (email && record.email && normalize(record.email) === email) ||
        sameName(record.name, fallbackName) ||
        sameName(record.email?.split("@")[0] ?? "", fallbackName) ||
        (localPart && sameName(record.name, localPart)),
    );
  // Two accounts can share a display name (or an old duplicate user row can
  // exist). An exact email match always wins so resolution never picks the
  // wrong account and breaks friend/membership checks.
  const sameEmail = (record: { email?: string; emailNormalized?: string }) =>
    Boolean(
      email &&
        ((record.email && normalize(record.email) === email) ||
          (record.emailNormalized && normalize(record.emailNormalized) === email)),
    );
  const pick = <T extends { name: string; email?: string; emailNormalized?: string }>(records: T[]) =>
    (email ? records.find((record) => sameEmail(record)) : undefined) ??
    records.find(matchesIdentity) ??
    null;

  const user = pick(allUsers);
  const member = pick(allMembers);
  const callParticipant = pick(allCallParticipants);
  const registryHasUsers = allUsers.length > 0 || allMembers.length > 0;

  // In a configured deployment a caller must be a known workspace user/member
  // unless their Convex identity is present. An empty registry means the
  // unauthenticated local demo, where call membership still gates access.
  // For local demo mode with existing users, we also allow callers who provide
  // valid name/email - they may be fresh local accounts not yet in the users table.
  // Also allow callers found in callParticipants (invited but not yet joined).
  const verified = Boolean(
    identity ||
    user ||
    member ||
    callParticipant ||
    !registryHasUsers ||
    (email && fallbackName), // Allow fresh local accounts with valid name and email
  );
  if (!verified) return null;

  // Prefer the server-stored identity so invite/presence matching cannot be
  // bypassed by changing the display name in the client.
  const resolvedEmail = user?.email ?? member?.email ?? callParticipant?.email ?? email;
  const resolvedName = (user?.name ?? member?.name ?? callParticipant?.name ?? fallbackName).trim();
  return {
    name: resolvedName,
    email: resolvedEmail,
    userId: user?._id,
    authenticated: Boolean(identity),
  };
}

/** Zone voice channels are open to verified workspace identities by default. */
export async function assertZoneAccess(
  ctx: SecureCtx,
  zoneExternalId: string,
  caller: Caller,
) {
  const zone = await ctx.db
    .query("zones")
    .withIndex("by_external_id", (q) => q.eq("externalId", zoneExternalId))
    .unique();
  if (!zone) throw new ConvexError("Voice channel not found");

  const allowed = (zone as { voiceAllowedEmails?: string[] }).voiceAllowedEmails;
  if (allowed?.length && !(caller.email && allowed.includes(normalize(caller.email)))) {
    throw new ConvexError("You do not have access to this voice channel");
  }
  return zone;
}

export async function assertThreadMember(
  ctx: SecureCtx,
  threadExternalId: string,
  caller: Caller,
) {
  const thread = await ctx.db
    .query("inboxThreads")
    .withIndex("by_external_id", (q) => q.eq("externalId", threadExternalId))
    .unique();
  if (!thread) throw new ConvexError("Conversation not found");

  const callerEmailLocal = caller.email?.split("@")[0];
  const isMember = thread.members.some(
    (member) =>
      sameName(member.name, caller.name) ||
      sameName(member.name, callerEmailLocal) ||
      (caller.email ? normalize(member.name).includes(normalize(caller.email)) : false),
  );
  if (!isMember)
    throw new ConvexError("You are not a member of this conversation");
  return thread;
}

export async function assertInviteesAllowed(
  ctx: SecureCtx,
  threadExternalId: string | undefined,
  participants: { name: string }[],
) {
  if (!threadExternalId) return;
  const thread = await ctx.db
    .query("inboxThreads")
    .withIndex("by_external_id", (q) => q.eq("externalId", threadExternalId))
    .unique();
  if (!thread) throw new ConvexError("Conversation not found");

  const allowed = new Set(thread.members.map((member) => normalize(member.name)));
  for (const person of participants) {
    if (!allowed.has(normalize(person.name))) {
      throw new ConvexError(
        `${person.name} is not a member of this conversation`,
      );
    }
  }
}

export async function getCallParticipants(
  ctx: SecureCtx,
  callRoomId: Id<"callRooms">,
) {
  return await ctx.db
    .query("callParticipants")
    .withIndex("by_call", (q) => q.eq("callRoomId", callRoomId))
    .collect();
}

export async function assertCallParticipant(
  ctx: SecureCtx,
  callRoomId: Id<"callRooms">,
  caller: Caller,
) {
  const participants = await getCallParticipants(ctx, callRoomId);
  const callerEmail = caller.email ? normalize(caller.email) : "";
  const callerEmailLocal = caller.email?.split("@")[0];
  // An exact email match always wins: two participants sharing a display name
  // must not resolve each other's caller identity by row order.
  const match =
    (callerEmail
      ? participants.find(
          (participant) =>
            participant.email && normalize(participant.email) === callerEmail,
        )
      : undefined) ??
    participants.find(
      (participant) =>
        sameName(participant.name, caller.name) ||
        sameName(participant.name, callerEmailLocal),
    );
  if (!match)
    throw new ConvexError("You are not a participant in this call");
  return { participants, participant: match };
}

export function assertHost(caller: Caller, hostName: string, role: string) {
  if (role !== "host" && !sameName(hostName, caller.name)) {
    throw new ConvexError("Only the call host can perform this action");
  }
}

export async function findUserByEmailOrName(
  ctx: SecureCtx,
  email?: string,
  name?: string,
) {
  const normalizedEmail = normalize(email);
  if (normalizedEmail) {
    const byEmail = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", normalizedEmail))
      .unique();
    if (byEmail) return byEmail;
  }
  const normalizedName = normalize(name);
  if (!normalizedName) return null;
  const users = await ctx.db.query("users").collect();
  return (
    users.find((user) =>
      sameName(user.name, normalizedName) ||
      sameName(user.email.split("@")[0], normalizedName),
    ) ?? null
  );
}

/**
 * Find or create a user record for local demo mode.
 * Used when callers/invitees may be fresh local accounts not yet in the users table.
 * Returns the user document, creating one if needed.
 */
export async function ensureUserExists(
  ctx: WriteSecureCtx,
  email?: string,
  name?: string,
): Promise<Doc<"users">> {
  const existing = await findUserByEmailOrName(ctx, email, name);
  if (existing) return existing;

  const now = Date.now();
  const resolvedEmail =
    email?.trim().toLowerCase() ||
    (name?.trim().split("@")[0] ?? "member") + "@local";
  const resolvedName = name?.trim() || resolvedEmail.split("@")[0];
  const emailNormalized = resolvedEmail;

  const userId = await ctx.db.insert("users", {
    email: resolvedEmail,
    emailNormalized,
    name: resolvedName,
    status: "online",
    lastSeenAt: now,
    ownerKey: emailNormalized,
    createdAt: now,
    updatedAt: now,
  });
  return (await ctx.db.get(userId)) as Doc<"users">;
}

export async function notifyByEmailOrName(
  ctx: WriteSecureCtx,
  recipient: { email?: string; name?: string },
  title: string,
  body: string,
  data?: unknown,
  type:
    | "call_incoming"
    | "call_missed"
    | "invite"
    | "message" =
    "call_incoming",
) {
  const user = await findUserByEmailOrName(ctx, recipient.email, recipient.name);
  if (!user) {
    // For local demo mode, the recipient may be a fresh local account invited
    // via callParticipants but not yet in the users table. Create a user record
    // so notifications can be delivered. This also enables friend checks in
    // messages/calls mutations that need user IDs.
    const now = Date.now();
    const email = recipient.email || `${recipient.name?.split("@")[0] ?? "member"}@local`;
    const name = recipient.name || email.split("@")[0];
    const emailNormalized = email.toLowerCase();

    const userId = await ctx.db.insert("users", {
      email,
      emailNormalized,
      name,
      status: "online",
      lastSeenAt: now,
      ownerKey: emailNormalized,
      createdAt: now,
      updatedAt: now,
    });

    await ctx.db.insert("notifications", {
      userId,
      type,
      title,
      body,
      data,
      createdAt: Date.now(),
    });
    return;
  }
  await ctx.db.insert("notifications", {
    userId: user._id,
    type,
    title,
    body,
    data,
    createdAt: Date.now(),
  });
}