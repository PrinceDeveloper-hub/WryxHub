import { mutation, query } from "../../_shared/stub.ts";
import type { MutationCtx, QueryCtx } from "../../_shared/stub.ts";
import type { Id } from "../../_shared/stub.ts";
import { v } from "../../_shared/stub.ts";
import { resolveOwnerKey } from "./lib/ownerKey.ts";

/**
 * WryxHub music library — the user's own liked songs and personal playlists.
 *
 * Track metadata comes from Jamendo (or built-in tracks) and is stored as a
 * snapshot here; audio is never copied into WryxHub, streams stay on Jamendo's
 * host. Every row is owner-scoped via `resolveOwnerKey`, so the verified Clerk
 * identity always wins over a client-supplied `ownerKey` and one account can
 * never read or modify another account's library.
 */

const vibeValidator = v.union(
  v.literal("lofi"),
  v.literal("synthwave"),
  v.literal("raid"),
  v.literal("ambient"),
);

const trackSnapshotValidator = v.object({
  id: v.string(),
  title: v.string(),
  artist: v.string(),
  artistId: v.union(v.string(), v.null()),
  album: v.union(v.string(), v.null()),
  albumId: v.union(v.string(), v.null()),
  coverImage: v.union(v.string(), v.null()),
  durationSec: v.number(),
  vibe: vibeValidator,
  streamUrl: v.union(v.string(), v.null()),
  nonCommercial: v.boolean(),
  licenseCcurl: v.union(v.string(), v.null()),
});

async function requireOwner(
  ctx: { auth: QueryCtx["auth"] },
  provided?: string | null,
): Promise<string> {
  const ownerKey = await resolveOwnerKey(ctx, provided);
  if (!ownerKey) {
    throw new Error("Sign in required to use the WryxHub music library.");
  }
  return ownerKey;
}

function cleanPlaylistName(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Playlist name cannot be empty.");
  return trimmed.slice(0, 80);
}

function cleanDescription(description: string | undefined): string | undefined {
  const trimmed = description?.trim();
  return trimmed ? trimmed.slice(0, 240) : undefined;
}

async function getOwnedPlaylist(
  ctx: MutationCtx,
  ownerKey: string,
  playlistId: Id<"musicPlaylists">,
) {
  const playlist = await ctx.db.get(playlistId);
  if (!playlist || playlist.ownerKey !== ownerKey) {
    throw new Error("Playlist not found.");
  }
  return playlist;
}

/** Liked songs + personal playlists (with ordered tracks) for the caller. */
export const getLibrary = query({
  args: { ownerKey: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) return { likes: [], playlists: [] };

    const [likes, playlists] = await Promise.all([
      ctx.db
        .query("musicLikes")
        .withIndex("by_owner", (q) => q.eq("ownerKey", ownerKey))
        .collect(),
      ctx.db
        .query("musicPlaylists")
        .withIndex("by_owner", (q) => q.eq("ownerKey", ownerKey))
        .collect(),
    ]);

    const likesSorted = [...likes].sort((a, b) => b.createdAt - a.createdAt);
    const playlistsSorted = [...playlists].sort((a, b) => b.updatedAt - a.updatedAt);

    const hydrated = await Promise.all(
      playlistsSorted.map(async (playlist) => {
        const tracks = await ctx.db
          .query("musicPlaylistTracks")
          .withIndex("by_playlist_position", (q) => q.eq("playlistId", playlist._id))
          .order("asc")
          .collect();
        return { ...playlist, tracks };
      }),
    );

    return { likes: likesSorted, playlists: hydrated };
  },
});

/** Add or remove a track from the caller's liked songs. Idempotent. */
export const setTrackLike = mutation({
  args: {
    ownerKey: v.optional(v.string()),
    track: trackSnapshotValidator,
    liked: v.boolean(),
  },
  handler: async (ctx, args) => {
    const ownerKey = await requireOwner(ctx, args.ownerKey);
    const existing = await ctx.db
      .query("musicLikes")
      .withIndex("by_owner_track", (q) =>
        q.eq("ownerKey", ownerKey).eq("id", args.track.id),
      )
      .first();

    if (args.liked) {
      if (existing) return { liked: true };
      await ctx.db.insert("musicLikes", {
        ownerKey,
        ...args.track,
        createdAt: Date.now(),
      });
      return { liked: true };
    }

    if (existing) await ctx.db.delete(existing._id);
    return { liked: false };
  },
});

/** Create a personal playlist owned by the caller. */
export const createPlaylist = mutation({
  args: {
    ownerKey: v.optional(v.string()),
    name: v.string(),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const ownerKey = await requireOwner(ctx, args.ownerKey);
    const now = Date.now();
    const id = await ctx.db.insert("musicPlaylists", {
      ownerKey,
      name: cleanPlaylistName(args.name),
      description: cleanDescription(args.description),
      createdAt: now,
      updatedAt: now,
    });
    return { id };
  },
});

/** Rename / edit a personal playlist. */
export const updatePlaylist = mutation({
  args: {
    ownerKey: v.optional(v.string()),
    playlistId: v.id("musicPlaylists"),
    name: v.optional(v.string()),
    description: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const ownerKey = await requireOwner(ctx, args.ownerKey);
    const playlist = await getOwnedPlaylist(ctx, ownerKey, args.playlistId);
    const patch: {
      name?: string;
      description?: string;
      updatedAt: number;
    } = { updatedAt: Date.now() };
    if (args.name !== undefined) patch.name = cleanPlaylistName(args.name);
    if (args.description !== undefined) {
      patch.description = cleanDescription(args.description);
    }
    await ctx.db.patch(playlist._id, patch);
    return { ok: true };
  },
});

/** Delete a personal playlist and its track list. */
export const deletePlaylist = mutation({
  args: {
    ownerKey: v.optional(v.string()),
    playlistId: v.id("musicPlaylists"),
  },
  handler: async (ctx, args) => {
    const ownerKey = await requireOwner(ctx, args.ownerKey);
    const playlist = await getOwnedPlaylist(ctx, ownerKey, args.playlistId);
    const tracks = await ctx.db
      .query("musicPlaylistTracks")
      .withIndex("by_playlist", (q) => q.eq("playlistId", playlist._id))
      .collect();
    await Promise.all(tracks.map((track) => ctx.db.delete(track._id)));
    await ctx.db.delete(playlist._id);
    return { ok: true };
  },
});

/** Append a track snapshot to a personal playlist (ignores duplicates). */
export const addPlaylistTrack = mutation({
  args: {
    ownerKey: v.optional(v.string()),
    playlistId: v.id("musicPlaylists"),
    track: trackSnapshotValidator,
  },
  handler: async (ctx, args) => {
    const ownerKey = await requireOwner(ctx, args.ownerKey);
    const playlist = await getOwnedPlaylist(ctx, ownerKey, args.playlistId);
    const existing = await ctx.db
      .query("musicPlaylistTracks")
      .withIndex("by_playlist", (q) => q.eq("playlistId", playlist._id))
      .collect();
    if (existing.some((row) => row.id === args.track.id)) {
      return { added: false };
    }
    const nextPosition =
      existing.reduce((max, row) => Math.max(max, row.position), -1) + 1;
    await ctx.db.insert("musicPlaylistTracks", {
      ownerKey,
      playlistId: playlist._id,
      ...args.track,
      position: nextPosition,
      addedAt: Date.now(),
    });
    await ctx.db.patch(playlist._id, { updatedAt: Date.now() });
    return { added: true };
  },
});

/** Remove a track from a personal playlist and keep positions contiguous. */
export const removePlaylistTrack = mutation({
  args: {
    ownerKey: v.optional(v.string()),
    playlistId: v.id("musicPlaylists"),
    trackId: v.string(),
  },
  handler: async (ctx, args) => {
    const ownerKey = await requireOwner(ctx, args.ownerKey);
    const playlist = await getOwnedPlaylist(ctx, ownerKey, args.playlistId);
    const rows = await ctx.db
      .query("musicPlaylistTracks")
      .withIndex("by_playlist_position", (q) => q.eq("playlistId", playlist._id))
      .order("asc")
      .collect();
    const matches = rows.filter((row) => row.id === args.trackId);
    if (matches.length === 0) return { removed: false };
    await Promise.all(matches.map((row) => ctx.db.delete(row._id)));
    const remaining = rows.filter((row) => row.id !== args.trackId);
    await Promise.all(
      remaining.map((row, index) =>
        row.position === index ? Promise.resolve() : ctx.db.patch(row._id, { position: index }),
      ),
    );
    await ctx.db.patch(playlist._id, { updatedAt: Date.now() });
    return { removed: true };
  },
});

/** Track a track as recently played (insert or update timestamp). */
export const setRecentlyPlayed = mutation({
  args: {
    ownerKey: v.optional(v.string()),
    trackId: v.string(),
  },
  handler: async (ctx, args) => {
    const ownerKey = await requireOwner(ctx, args.ownerKey);
    const now = Date.now();
    // Insert or update the playedAt timestamp
    const existing = await ctx.db
      .query("musicRecentlyPlayed")
      .withIndex("by_owner", (q) => q.eq("ownerKey", ownerKey))
      .first();
    // Check if the existing record is for this trackId; if not, delete and re-insert
    if (existing && existing.trackId === args.trackId) {
      await ctx.db.patch(existing._id, { playedAt: now });
    } else if (existing) {
      await ctx.db.delete(existing._id);
      await ctx.db.insert("musicRecentlyPlayed", {
        ownerKey,
        trackId: args.trackId,
        playedAt: now,
      });
    } else {
      await ctx.db.insert("musicRecentlyPlayed", {
        ownerKey,
        trackId: args.trackId,
        playedAt: now,
      });
    }
    return { ok: true };
  },
});

/** Get recently played tracks for the owner, ordered by most recent. */
export const getRecentlyPlayed = query({
  args: {
    ownerKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) return { tracks: [] };
    const tracks = await ctx.db
      .query("musicRecentlyPlayed")
      .withIndex("by_owner", (q) => q.eq("ownerKey", ownerKey))
      .order("desc")
      .collect();
    // Return up to 50 most recent
    const limited = tracks.slice(0, 50);
    return { tracks: limited };
  },
});

/** Toggle an artist as followed (insert if not followed, remove if already followed). */
export const toggleFollowedArtist = mutation({
  args: {
    ownerKey: v.optional(v.string()),
    artistId: v.string(),
  },
  handler: async (ctx, args) => {
    const ownerKey = await requireOwner(ctx, args.ownerKey);
    const now = Date.now();
    const existing = await ctx.db
      .query("musicFollowedArtists")
      .withIndex("by_artist", (q) => q.eq("artistId", args.artistId))
      .first();
    if (existing) {
      // Check it's owned by this user
      if (existing.ownerKey === ownerKey) {
        await ctx.db.delete(existing._id);
      }
      return { followed: false };
    }
    await ctx.db.insert("musicFollowedArtists", {
      ownerKey,
      artistId: args.artistId,
      artistName: "", // will be filled in by caller if needed
      updatedAt: now,
    });
    return { followed: true };
  },
});

/** Get followed artists for the owner. */
export const getFollowedArtists = query({
  args: {
    ownerKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) return { artists: [] };
    const artists = await ctx.db
      .query("musicFollowedArtists")
      .withIndex("by_owner", (q) => q.eq("ownerKey", ownerKey))
      .collect();
    return { artists };
  },
});

/** Save an album (insert if not saved, remove if already saved). */
export const toggleSavedAlbum = mutation({
  args: {
    ownerKey: v.optional(v.string()),
    albumId: v.string(),
  },
  handler: async (ctx, args) => {
    const ownerKey = await requireOwner(ctx, args.ownerKey);
    const now = Date.now();
    const existing = await ctx.db
      .query("musicSavedAlbums")
      .withIndex("by_album", (q) => q.eq("albumId", args.albumId))
      .first();
    if (existing) {
      if (existing.ownerKey === ownerKey) {
        await ctx.db.delete(existing._id);
      }
      return { saved: false };
    }
    await ctx.db.insert("musicSavedAlbums", {
      ownerKey,
      albumId: args.albumId,
      albumName: "",
      artistName: "",
      updatedAt: now,
    });
    return { saved: true };
  },
});

/** Get saved albums for the owner. */
export const getSavedAlbums = query({
  args: {
    ownerKey: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const ownerKey = await resolveOwnerKey(ctx, args.ownerKey);
    if (!ownerKey) return { albums: [] };
    const albums = await ctx.db
      .query("musicSavedAlbums")
      .withIndex("by_owner", (q) => q.eq("ownerKey", ownerKey))
      .collect();
    return { albums };
  },
});
