import type { MutationCtx, QueryCtx } from "../../../_shared/stub.ts";
import type { Doc, Id } from "../../../_shared/stub.ts";

export type ActorInput = {
  email?: string;
  name?: string;
  username?: string;
  avatarUrl?: string;
  ownerKey?: string;
  status?: "online" | "idle" | "dnd" | "offline";
};

const USERNAME_RE = /^[a-z0-9_.]{3,20}$/;
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;

export function normalizeEmail(value?: string | null) {
  return (value ?? "").trim().toLowerCase();
}

export function cleanUsernameInput(value?: string | null) {
  return (value ?? "").trim().replace(/^@+/, "");
}

export function usernameLowerInput(value?: string | null) {
  return cleanUsernameInput(value).toLowerCase();
}

export function isValidUsername(value?: string | null) {
  return USERNAME_RE.test(usernameLowerInput(value));
}

/** Sanitized lowercase form used for derived/search handles. */
export function normalizeUsername(value?: string | null) {
  return cleanUsernameInput(value)
    .toLowerCase()
    .replace(/[^a-z0-9_.-]/g, "");
}

export function deriveUsername(name?: string | null, email?: string | null) {
  const fromName = normalizeUsername(name);
  if (fromName) return fromName.slice(0, USERNAME_MAX_LENGTH);
  const local = normalizeUsername(normalizeEmail(email).split("@")[0]);
  return (local || "member").slice(0, USERNAME_MAX_LENGTH);
}

export function initialsFor(name?: string | null) {
  const initials = (name ?? "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
  return initials || "ME";
}

type ReadCtx = { db: QueryCtx["db"]; auth: QueryCtx["auth"] };
type WriteCtx = { db: MutationCtx["db"]; auth: MutationCtx["auth"] };

export async function findUserByIdentifier(
  ctx: { db: QueryCtx["db"] },
  identifier?: string | null,
): Promise<Doc<"users"> | null> {
  const raw = (identifier ?? "").trim().toLowerCase();
  if (!raw) return null;
  const clean = raw.replace(/^@+/, "");
  if (!clean) return null;

  if (clean.includes("@")) {
    const byNormalized = await ctx.db
      .query("users")
      .withIndex("by_email_normalized", (q) => q.eq("emailNormalized", clean))
      .unique();
    if (byNormalized) return byNormalized;
    const byEmail = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", clean))
      .unique();
    if (byEmail) return byEmail;
  } else {
    const byUsername = await ctx.db
      .query("users")
      .withIndex("by_username_lower", (q) => q.eq("usernameLower", clean))
      .unique();
    if (byUsername) return byUsername;
  }

  const users = await ctx.db.query("users").collect();
  return (
    users.find(
      (user) =>
        normalizeEmail(user.email) === clean ||
        normalizeEmail(user.emailNormalized) === clean ||
        normalizeUsername(user.username) === clean ||
        normalizeUsername(user.usernameLower) === clean,
    ) ?? null
  );
}

async function findActor(
  ctx: ReadCtx,
  input: ActorInput,
): Promise<{
  user: Doc<"users"> | null;
  email: string;
  name: string;
  ownerKey: string;
  authId?: string;
}> {
  const identity = await ctx.auth.getUserIdentity();
  const authId = identity?.subject?.trim() || undefined;
  const email = normalizeEmail(identity?.email ?? input.email);
  const name = (identity?.name ?? input.name ?? "").trim();
  const ownerKey = authId || input.ownerKey?.trim() || email;

  if (authId) {
    const byAuth = await ctx.db
      .query("users")
      .withIndex("by_auth_id", (q) => q.eq("authId", authId))
      .unique();
    if (byAuth) return { user: byAuth, email, name, ownerKey, authId };

    const byClerk = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", authId))
      .unique();
    if (byClerk) return { user: byClerk, email, name, ownerKey, authId };
  }

  if (email) {
    const byNormalized = await ctx.db
      .query("users")
      .withIndex("by_email_normalized", (q) => q.eq("emailNormalized", email))
      .unique();
    if (byNormalized) return { user: byNormalized, email, name, ownerKey, authId };
    const byEmail = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();
    if (byEmail) return { user: byEmail, email, name, ownerKey, authId };
  }

  const usernameLower = normalizeUsername(input.username);
  if (usernameLower) {
    const byUsername = await ctx.db
      .query("users")
      .withIndex("by_username_lower", (q) => q.eq("usernameLower", usernameLower))
      .unique();
    if (byUsername) return { user: byUsername, email, name, ownerKey, authId };
  }

  if (input.ownerKey?.trim()) {
    const byOwner = await ctx.db
      .query("users")
      .withIndex("by_clerk_id", (q) => q.eq("clerkId", input.ownerKey!.trim()))
      .unique();
    if (byOwner) return { user: byOwner, email, name, ownerKey, authId };
  }

  const users = await ctx.db.query("users").collect();
  const user =
    users.find(
      (candidate) =>
        (email && normalizeEmail(candidate.email) === email) ||
        (input.ownerKey &&
          (candidate.ownerKey === input.ownerKey ||
            candidate.clerkId === input.ownerKey ||
            candidate.emailNormalized === normalizeEmail(input.ownerKey))) ||
        (usernameLower && normalizeUsername(candidate.usernameLower) === usernameLower),
    ) ?? null;
  return { user, email, name, ownerKey, authId };
}

export async function findActorUser(ctx: ReadCtx, input: ActorInput) {
  return (await findActor(ctx, input)).user;
}

export async function findUserByUsernameLower(
  ctx: { db: QueryCtx["db"] },
  usernameLower: string,
): Promise<Doc<"users"> | null> {
  return await ctx.db
    .query("users")
    .withIndex("by_username_lower", (q) => q.eq("usernameLower", usernameLower))
    .unique();
}

export async function assertUsernameAvailable(
  ctx: { db: QueryCtx["db"] },
  username: string,
  excludeUserId?: Id<"users"> | null,
) {
  const usernameLower = usernameLowerInput(username);
  if (!isValidUsername(usernameLower)) {
    throw new Error(
      `Username must be ${USERNAME_MIN_LENGTH}-${USERNAME_MAX_LENGTH} characters and may use letters, numbers, _ or . only`,
    );
  }
  const existing = await findUserByUsernameLower(ctx, usernameLower);
  if (existing && String(existing._id) !== String(excludeUserId ?? "")) {
    throw new Error("Username is already taken");
  }
  return usernameLower;
}

export async function ensureActorUser(
  ctx: WriteCtx,
  input: ActorInput,
): Promise<Doc<"users">> {
  const resolved = await findActor(ctx, input);
  const now = Date.now();
  const email = resolved.email || normalizeEmail(resolved.user?.email) || "";
  const fallbackName =
    resolved.name ||
    resolved.user?.name ||
    (email ? email.split("@")[0] : "") ||
    "Member";
  const status = input.status ?? resolved.user?.status ?? "online";
  const emailNormalized = email || resolved.user?.emailNormalized;

  const rawClaim = input.username ? cleanUsernameInput(input.username) : "";
  const claimValid = rawClaim ? isValidUsername(rawClaim) : false;
  const claimLower = claimValid ? usernameLowerInput(rawClaim) : "";

  if (resolved.user) {
    const previousAvatar = resolved.user.avatarUrl ?? resolved.user.image;
    const incomingAvatar = input.avatarUrl?.trim() || undefined;
    const avatarChanged = Boolean(incomingAvatar && incomingAvatar !== previousAvatar);
    const patch: Partial<Doc<"users">> = {
      email: email || resolved.user.email,
      name: resolved.user.name || fallbackName,
      emailNormalized: emailNormalized || resolved.user.emailNormalized,
      avatarUrl: incomingAvatar ?? previousAvatar,
      ...(avatarChanged
        ? { image: incomingAvatar, avatarUpdatedAt: now }
        : {}),
      status,
      lastSeenAt: now,
      ownerKey: resolved.ownerKey || resolved.user.ownerKey,
      authId: resolved.authId ?? resolved.user.authId,
      clerkId: resolved.authId ?? resolved.user.clerkId,
      updatedAt: now,
    };
    if (claimValid && claimLower !== resolved.user.usernameLower) {
      try {
        await assertUsernameAvailable(ctx, rawClaim, resolved.user._id);
        patch.username = rawClaim;
        patch.usernameLower = claimLower;
      } catch {
        // Keep the existing username; explicit claim/register calls still reject duplicates.
      }
    }
    await ctx.db.patch(resolved.user._id, patch);
    return (await ctx.db.get(resolved.user._id)) as Doc<"users">;
  }

  let username: string | undefined;
  let usernameLower: string | undefined;
  if (claimValid) {
    try {
      await assertUsernameAvailable(ctx, rawClaim, null);
      username = rawClaim;
      usernameLower = claimLower;
    } catch {
      // Explicit claim/register calls reject duplicates; auto-upsert stays usable.
    }
  }

  const userId = await ctx.db.insert("users", {
    email: email || `${usernameLower || deriveUsername(fallbackName, email)}@local`,
    name: fallbackName,
    image: input.avatarUrl,
    avatarUrl: input.avatarUrl,
    avatarUpdatedAt: input.avatarUrl ? now : undefined,
    username,
    usernameLower,
    emailNormalized: emailNormalized || email || `${usernameLower || "member"}@local`,
    status,
    lastSeenAt: now,
    ownerKey: resolved.ownerKey || undefined,
    authId: resolved.authId,
    clerkId: resolved.authId,
    createdAt: now,
    updatedAt: now,
  });
  return (await ctx.db.get(userId)) as Doc<"users">;
}

export async function areUsersFriends(
  ctx: { db: QueryCtx["db"] },
  a: Id<"users">,
  b: Id<"users">,
) {
  const forward = await ctx.db
    .query("friendships")
    .withIndex("by_pair", (q) => q.eq("userId", a).eq("friendId", b))
    .first();
  if (forward) return true;
  const reverse = await ctx.db
    .query("friendships")
    .withIndex("by_pair", (q) => q.eq("userId", b).eq("friendId", a))
    .first();
  return Boolean(reverse);
}

export function displayUsername(user: Doc<"users">) {
  return (
    cleanUsernameInput(user.username) ||
    normalizeUsername(user.usernameLower) ||
    deriveUsername(user.name, user.email)
  );
}

export function presenceOf(user: Doc<"users">, now = Date.now()) {
  const fresh = Boolean(user.lastSeenAt && now - user.lastSeenAt < 45_000);
  if (!fresh) return "offline" as const;
  if (user.status === "offline") return "offline" as const;
  return user.status ?? ("online" as const);
}

export type PublicUserProfile = {
  id: Id<"users">;
  name: string;
  username: string;
  email: string;
  avatarUrl?: string;
  avatarUpdatedAt?: number;
  status: "online" | "idle" | "dnd" | "offline";
  lastSeenAt?: number;
  bio?: string;
  tag?: string;
  mutualZones: number;
  mutualCrews: number;
};

export async function buildMutualContext(ctx: { db: QueryCtx["db"] }, actor: Doc<"users">) {
  const [zoneMembers, crewMembers] = await Promise.all([
    ctx.db.query("zoneMembers").collect(),
    ctx.db.query("crewMembers").collect(),
  ]);
  const actorKeys = new Set(
    [actor._id, actor.ownerKey, actor.emailNormalized, actor.email]
      .filter(Boolean)
      .map(String),
  );
  const actorLowerEmail = normalizeEmail(actor.email);
  const actorZones = new Set(
    zoneMembers.filter((row) => actorKeys.has(row.userId)).map((row) => String(row.zoneId)),
  );
  const actorCrews = new Set(
    crewMembers
      .filter((row) => normalizeEmail(row.email) === actorLowerEmail)
      .map((row) => row.crewExternalId),
  );

  return (target: Doc<"users">) => {
    const targetKeys = new Set(
      [target._id, target.ownerKey, target.emailNormalized, target.email]
        .filter(Boolean)
        .map(String),
    );
    const targetLowerEmail = normalizeEmail(target.email);
    const targetZones = new Set(
      zoneMembers.filter((row) => targetKeys.has(row.userId)).map((row) => String(row.zoneId)),
    );
    const targetCrews = new Set(
      crewMembers
        .filter((row) => normalizeEmail(row.email) === targetLowerEmail)
        .map((row) => row.crewExternalId),
    );
    let mutualZones = 0;
    for (const zoneId of actorZones) if (targetZones.has(zoneId)) mutualZones += 1;
    let mutualCrews = 0;
    for (const crewId of actorCrews) if (targetCrews.has(crewId)) mutualCrews += 1;
    return { mutualZones, mutualCrews };
  };
}

export async function toPublicProfile(
  user: Doc<"users">,
  mutual: (target: Doc<"users">) => { mutualZones: number; mutualCrews: number },
): Promise<PublicUserProfile> {
  const { mutualZones, mutualCrews } = mutual(user);
  return {
    id: user._id,
    name: user.name,
    username: displayUsername(user),
    email: user.email,
    avatarUrl: user.avatarUrl ?? user.image,
    avatarUpdatedAt: user.avatarUpdatedAt,
    status: presenceOf(user),
    lastSeenAt: user.lastSeenAt,
    bio: user.bio,
    tag: user.tag,
    mutualZones,
    mutualCrews,
  };
}
