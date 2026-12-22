import type { QueryCtx } from "../../../_shared/stub.ts";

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
  ctx: { auth: { getUserIdentity: () => Promise<{ subject?: string }> } },
  provided?: string | null,
) {
  try {
    const identity = await ctx.auth.getUserIdentity();
    const subject = identity?.subject?.trim();
    if (subject) return subject;
  } catch {
    // ignore errors from getUserIdentity
  }
  return provided?.trim() || undefined;
}

/** True when a stored row belongs to the resolved owner. */
export function isOwnedBy(
  row: { ownerKey?: string },
  ownerKey: string | undefined,
) {
  if (!ownerKey || !row.ownerKey) return false;
  return row.ownerKey === ownerKey;
}

/**
 * Inbox threads can be shared: a 1:1 DM is visible to both friends. Access is
 * granted to the owning account or any account listed in participantOwnerKeys.
 */
export function canAccessInboxThread(
  thread: { ownerKey?: string; participantOwnerKeys?: string[] } | null | undefined,
  ownerKey: string | undefined,
) {
  if (!ownerKey) return false;
  if (!thread) return false;
  if (thread.ownerKey === ownerKey) return true;
  return Boolean(
    thread.participantOwnerKeys?.includes(ownerKey)
  );
}
