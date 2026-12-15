import type { QueryCtx } from "../_generated/server";

/**
 * Owner key for private workspace rows (chat, inbox, crews, zones).
 *
 * Every account gets its own workspace, so reads and writes must agree on who
 * the caller is. A verified Convex identity always wins: a client cannot read or
 * write another account's rows by sending a different key. Only the local demo
 * (no Convex token) falls back to the client-supplied account id.
 *
 * `undefined` means "nobody": rows without an owner predate this scheme and are
 * not shown to any account.
 */
export async function resolveOwnerKey(
  ctx: { auth: QueryCtx["auth"] },
  provided?: string | null,
) {
  const identity = await ctx.auth.getUserIdentity();
  const subject = identity?.subject?.trim();
  if (subject) return subject;
  return provided?.trim() || undefined;
}

/** True when a stored row belongs to the resolved owner. */
export function isOwnedBy(
  row: { ownerKey?: string },
  ownerKey: string | undefined,
) {
  return Boolean(ownerKey) && row.ownerKey === ownerKey;
}
