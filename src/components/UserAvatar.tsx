import React, { createContext, useContext } from 'react';
import type { UserAvatarProfile } from '../types';
import { initialsForName, withAvatarCacheBust } from '../utils/avatar';
import { SafeImage } from './SafeImage';

const AvatarDirectoryContext = createContext<Record<string, UserAvatarProfile>>({});

/**
 * Supplies the latest live user profiles keyed by primary user id. Backed by
 * Convex queries in live mode so avatar changes reach every avatar at once.
 */
export const AvatarDirectoryProvider: React.FC<{
  profiles: Record<string, UserAvatarProfile>;
  children: React.ReactNode;
}> = ({ profiles, children }) => (
  <AvatarDirectoryContext.Provider value={profiles}>
    {children}
  </AvatarDirectoryContext.Provider>
);

interface UserAvatarProps {
  /** Primary `users` document id; preferred lookup key. */
  userId?: string;
  name?: string;
  /** Needed while the live directory is unavailable or during optimistic updates. */
  avatarUrl?: string;
  avatarUpdatedAt?: number;
  initials?: string;
  className?: string;
  fallbackClassName?: string;
  alt?: string;
}

/**
 * One avatar renderer for the whole app. Resolves the live image from the
 * primary user profile by `userId`, cache-busts replaced URLs, and falls back
 * to initials.
 */
export const UserAvatar: React.FC<UserAvatarProps> = ({
  userId,
  name,
  avatarUrl,
  avatarUpdatedAt,
  initials,
  className = 'w-9 h-9 rounded-full object-cover',
  fallbackClassName,
  alt,
}) => {
  const directory = useContext(AvatarDirectoryContext);
  const profile = userId ? directory[userId] : undefined;
  const resolvedName = name?.trim() || profile?.name || 'Member';
  // When the primary profile is known, never fall back to a stale snapshot.
  const rawAvatar = profile ? profile.avatarUrl : avatarUrl;
  const timestamp = profile ? profile.avatarUpdatedAt : avatarUpdatedAt;
  const src = withAvatarCacheBust(rawAvatar, timestamp);

  return (
    <SafeImage
      src={src}
      alt={alt ?? resolvedName}
      fallbackText={initials || initialsForName(resolvedName)}
      fallbackIcon="person"
      fallbackClassName={fallbackClassName}
      className={className}
    />
  );
};
