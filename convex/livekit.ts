"use node";

import { action } from "./_generated/server";
import { v } from "convex/values";
import { AccessToken } from "livekit-server-sdk";

const LIVEKIT_API_KEY = process.env.LIVEKIT_API_KEY!;
const LIVEKIT_API_SECRET = process.env.LIVEKIT_API_SECRET!;
const LIVEKIT_URL = process.env.LIVEKIT_URL!;

export const createLiveKitToken = action({
  args: {
    roomName: v.string(),
    participantName: v.string(),
    participantIdentity: v.string(),
    permissions: v.object({
      canPublish: v.boolean(),
      canSubscribe: v.boolean(),
      canPublishData: v.boolean(),
      canUpdateOwnMetadata: v.boolean(),
      hidden: v.boolean(),
      recorder: v.boolean(),
    }),
  },
  handler: async (_ctx, args) => {
    const at = new AccessToken(LIVEKIT_API_KEY, LIVEKIT_API_SECRET, {
      identity: args.participantIdentity,
      name: args.participantName,
      ttl: "6h",
    });

    at.addGrant({
      room: args.roomName,
      roomJoin: true,
      canPublish: args.permissions.canPublish,
      canSubscribe: args.permissions.canSubscribe,
      canPublishData: args.permissions.canPublishData,
      canUpdateOwnMetadata: args.permissions.canUpdateOwnMetadata,
      hidden: args.permissions.hidden,
      recorder: args.permissions.recorder,
    });

    return {
      token: await at.toJwt(),
      url: LIVEKIT_URL,
    };
  },
});

export const createLiveKitRoom = action({
  args: {
    roomName: v.string(),
    emptyTimeout: v.optional(v.number()),
    maxParticipants: v.optional(v.number()),
  },
  handler: async (_ctx, args) => {
    return { roomName: args.roomName };
  },
});

export const deleteLiveKitRoom = action({
  args: { roomName: v.string() },
  handler: async (_ctx, args) => {
    const response = await fetch(`${LIVEKIT_URL}/twirp/livekit.RoomService/DeleteRoom`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${LIVEKIT_API_KEY}:${LIVEKIT_API_SECRET}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ room: args.roomName }),
    });
    if (!response.ok) throw new Error("Failed to delete LiveKit room");
    return true;
  },
});

export const listLiveKitParticipants = action({
  args: { roomName: v.string() },
  handler: async (_ctx, args) => {
    const response = await fetch(`${LIVEKIT_URL}/twirp/livekit.RoomService/ListParticipants`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${LIVEKIT_API_KEY}:${LIVEKIT_API_SECRET}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ room: args.roomName }),
    });
    if (!response.ok) throw new Error("Failed to list participants");
    return await response.json();
  },
});

export const removeLiveKitParticipant = action({
  args: { roomName: v.string(), identity: v.string() },
  handler: async (_ctx, args) => {
    const response = await fetch(`${LIVEKIT_URL}/twirp/livekit.RoomService/RemoveParticipant`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${LIVEKIT_API_KEY}:${LIVEKIT_API_SECRET}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ room: args.roomName, identity: args.identity }),
    });
    if (!response.ok) throw new Error("Failed to remove participant");
    return true;
  },
});

export const muteLiveKitParticipant = action({
  args: { roomName: v.string(), identity: v.string(), muted: v.boolean() },
  handler: async (_ctx, args) => {
    const response = await fetch(`${LIVEKIT_URL}/twirp/livekit.RoomService/MutePublishedTrack`, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${LIVEKIT_API_KEY}:${LIVEKIT_API_SECRET}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ 
        room: args.roomName, 
        identity: args.identity,
        trackSid: "",
        muted: args.muted,
      }),
    });
    if (!response.ok) throw new Error("Failed to mute participant");
    return true;
  },
});