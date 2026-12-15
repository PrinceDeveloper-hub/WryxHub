/**
 * Workspace persistence is per account.
 *
 * v4 shipped one browser-wide bucket, so every account on the device loaded the
 * previous account's zones, messages, settings and profile. v5 split that into
 * one bucket per account but still seeded new accounts with the demo cast's
 * history. The current build keeps one bucket per account id (Clerk `user_…` or
 * the local account email) and drops the older buckets instead of migrating
 * them: those buckets are exactly the stale data a brand-new account must not
 * inherit.
 */

export const WORKSPACE_STORAGE_PREFIX = 'wryxhub_workspace_v6';

/** Buckets written by older builds; dropped on load, never migrated. */
export const LEGACY_WORKSPACE_KEYS = ['wryxhub_workspace_v4'];
export const LEGACY_WORKSPACE_BUCKET_PREFIX = 'wryxhub_workspace_v5:';

export type AccountSeed = {
  id: string;
  name?: string | null;
  email?: string | null;
  username?: string | null;
};

export const UNKNOWN_ACCOUNT: AccountSeed = { id: 'local' };

/** Storage key for one account's workspace; never shared between accounts. */
export function workspaceStorageKey(accountId: string) {
  return `${WORKSPACE_STORAGE_PREFIX}:${accountId}`;
}

/**
 * Drops every bucket written by an older build. Safe to call on every load:
 * removing a key that is not there is a no-op.
 */
export function dropLegacyWorkspace(
  storage?: Pick<Storage, 'removeItem' | 'key' | 'length'> | null
) {
  const target = storage ?? (typeof window === 'undefined' ? null : window.localStorage);
  if (!target) return;
  try {
    for (const key of LEGACY_WORKSPACE_KEYS) target.removeItem(key);

    const stale: string[] = [];
    for (let index = 0; index < target.length; index += 1) {
      const key = target.key(index);
      if (key?.startsWith(LEGACY_WORKSPACE_BUCKET_PREFIX)) stale.push(key);
    }
    // Remove after collecting: removing while iterating shifts the indexes.
    for (const key of stale) target.removeItem(key);
  } catch {
    // Storage can be unavailable (private mode); nothing to drop.
  }
}

/** `@handle` for a fresh profile, derived from the account email. */
export function accountHandle(email?: string | null) {
  const local = email?.split('@')[0]?.toLowerCase().replace(/[^a-z0-9_]/g, '') ?? '';
  return `@${local || 'member'}`;
}
