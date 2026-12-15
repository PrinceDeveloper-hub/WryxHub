import type { ZoneItem, ZoneMember } from '../types';

/**
 * Helpers for a brand-new account's workspace.
 *
 * A new account is not shown the demo cast's history, but it still gets the
 * default zone catalog so the app is usable. Those zones are handed over to the
 * new account (creator + sole member), otherwise every manage action would stay
 * hidden behind the seeded demo owner.
 */

export type FreshAccount = { id: string; name?: string | null; email?: string | null };

/** `TK` for "Trishit Karmakar"; used for the owner badge on fresh zones. */
export function initialsFor(name: string) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
  return initials || 'ME';
}

/** The default zone catalog, owned by the account that just signed up. */
export function ownDefaultZones(zones: ZoneItem[], account: FreshAccount): ZoneItem[] {
  const email = account.email?.trim().toLowerCase() || 'local';
  const owner: ZoneMember = {
    id: account.id,
    name: account.name?.trim() || email.split('@')[0] || 'New member',
    email,
    role: 'Owner',
    initials: initialsFor(account.name?.trim() || email.split('@')[0] || 'New member'),
  };

  return zones.map((zone) => ({
    ...zone,
    messageCount: 0,
    createdBy: email,
    members: [owner],
  }));
}
