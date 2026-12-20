import { convexClient } from '@/lib/convexClient';
import { describeSignalError, isPermanentSignalError } from '@/utils/callMedia';
import { api } from '../../../convex/_generated/api';

/**
 * Thin client wrapper around `convex/signaling.ts`.
 *
 * The server resolves the caller from their Clerk identity (or, in the local
 * demo, the account name/email) and addresses signals to callParticipants row
 * ids. Clients never choose their own sender id.
 */

export type SignalType =
  | 'offer'
  | 'answer'
  | 'ice-candidate'
  | 'hangup'
  | 'media-update'
  | 'ready';

export interface CallerIdentity {
  name?: string;
  email?: string;
}

export interface PendingSignal {
  _id: string;
  senderId: string;
  senderName: string;
  type: SignalType;
  payload: unknown;
  createdAt: number;
}

type SignalPayload = Record<string, unknown>;

function requireClient() {
  if (!convexClient) {
    throw new Error('Live calls need a Convex deployment (VITE_CONVEX_URL).');
  }
  return convexClient;
}

interface SendSignalArgs {
  clientKey: string;
  receiverId: string;
  type: SignalType;
  payload: SignalPayload;
  name?: string;
  email?: string;
}

/** Short backoff for transient signaling failures (network blip, cold start). */
const SIGNAL_RETRY_DELAYS_MS = [250, 750];

/**
 * Sends one signal. Handshake signals (offer/answer/ready/ICE) are retried
 * briefly on transient errors because the same payload is safe to deliver
 * twice. `hangup` and `media-update` are fire-and-forget: retrying a stale
 * hangup or media patch has no value.
 */
async function mutateSignal(args: SendSignalArgs, retryable: boolean): Promise<void> {
  const client = requireClient();
  for (let attempt = 0; ; attempt += 1) {
    try {
      await client.mutation(api.signaling.sendSignal, args);
      return;
    } catch (error) {
      const delay = retryable ? SIGNAL_RETRY_DELAYS_MS[attempt] : undefined;
      if (delay === undefined || isPermanentSignalError(error)) {
        // Convex prints only "Server Error" in production; log the readable
        // application reason so a rejected signal can be diagnosed.
        console.warn(
          '[webrtc] signal',
          args.type,
          'failed:',
          describeSignalError(error) || 'unknown error'
        );
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

export async function sendSignal(
  clientKey: string,
  receiverId: string,
  type: SignalType,
  payload: SignalPayload,
  caller: CallerIdentity
): Promise<void> {
  const retryable = type !== 'hangup' && type !== 'media-update';
  await mutateSignal(
    {
      clientKey,
      receiverId,
      type,
      payload,
      name: caller.name,
      email: caller.email,
    },
    retryable
  );
}

export function sendOffer(
  clientKey: string,
  receiverId: string,
  offer: RTCSessionDescriptionInit,
  caller: CallerIdentity
): Promise<void> {
  return sendSignal(clientKey, receiverId, 'offer', { sdp: offer.sdp ?? '' }, caller);
}

export function sendAnswer(
  clientKey: string,
  receiverId: string,
  answer: RTCSessionDescriptionInit,
  caller: CallerIdentity
): Promise<void> {
  return sendSignal(clientKey, receiverId, 'answer', { sdp: answer.sdp ?? '' }, caller);
}

export function sendIceCandidate(
  clientKey: string,
  receiverId: string,
  candidate: RTCIceCandidateInit,
  caller: CallerIdentity
): Promise<void> {
  // A null/empty candidate is the end-of-gathering sentinel: there is nothing
  // to relay, and an empty string would fail server-side validation.
  if (!candidate?.candidate?.trim()) return Promise.resolve();
  return sendSignal(
    clientKey,
    receiverId,
    'ice-candidate',
    {
      candidate: candidate.candidate,
      sdpMid: candidate.sdpMid ?? null,
      sdpMLineIndex: candidate.sdpMLineIndex ?? null,
      usernameFragment: candidate.usernameFragment ?? null,
    },
    caller
  );
}

export function sendHangup(
  clientKey: string,
  receiverId: string,
  caller: CallerIdentity
): Promise<void> {
  return sendSignal(clientKey, receiverId, 'hangup', {}, caller);
}

export function sendReady(
  clientKey: string,
  receiverId: string,
  caller: CallerIdentity
): Promise<void> {
  return sendSignal(clientKey, receiverId, 'ready', {}, caller);
}

export function sendMediaUpdate(
  clientKey: string,
  receiverId: string,
  patch: { isMuted?: boolean; isCameraOn?: boolean; isScreenSharing?: boolean },
  caller: CallerIdentity
): Promise<void> {
  return sendSignal(clientKey, receiverId, 'media-update', patch, caller);
}

export async function acknowledgeSignals(
  clientKey: string,
  signalIds: string[],
  caller: CallerIdentity
): Promise<void> {
  if (signalIds.length === 0) return;
  const client = requireClient();
  await client.mutation(api.signaling.acknowledgeSignals, {
    clientKey,
    signalIds,
    name: caller.name,
    email: caller.email,
  });
}

/**
 * Imperative subscription to unprocessed signals. `watchQuery` is used instead
 * of `useQuery` because the WebRTC hook must also work in trees that are not
 * wrapped by a Convex provider (the demo falls back to local-only mode).
 */
export function watchPendingSignals(
  clientKey: string,
  caller: CallerIdentity,
  onSignals: (signals: PendingSignal[]) => void,
  onError?: (error: Error) => void
): () => void {
  if (!convexClient) return () => {};

  let watch: {
    onUpdate: (callback: () => void) => () => void;
    localQueryResult: () => unknown;
  } | null = null;
  try {
    watch = convexClient.watchQuery(api.signaling.pendingSignals, {
      clientKey,
      name: caller.name,
      email: caller.email,
    });
  } catch (error) {
    onError?.(error instanceof Error ? error : new Error('Could not subscribe to signals'));
    return () => {};
  }
  if (!watch) return () => {};

  const read = () => {
    try {
      const rows = watch.localQueryResult();
      if (Array.isArray(rows)) onSignals(rows as PendingSignal[]);
    } catch {
      // The first localQueryResult() throws until the subscription has loaded.
      // onUpdate fires once, so there is nothing to report here.
    }
  };

  const unsubscribe = watch.onUpdate(read);
  read();
  return unsubscribe;
}
