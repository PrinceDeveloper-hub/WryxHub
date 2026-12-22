import { getSupabaseAccessToken, supabase } from '@/lib/supabase/client';
import { invokeApi } from '@/lib/supabase/api';
import { describeSignalError, isPermanentSignalError } from '@/utils/callMedia';

/**
 * Thin client wrapper around the `signaling.*` API actions.
 *
 * The server resolves the caller from their verified Clerk identity and
 * addresses signals to callParticipants row ids. Clients never choose their own
 * sender id. Unprocessed signals are fetched and refreshed through Supabase
 * Realtime (Postgres Changes on `call_signals`).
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
 * twice. `hangup` and `media-update` are fire-and-forget.
 */
async function mutateSignal(args: SendSignalArgs, retryable: boolean): Promise<void> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await invokeApi('signaling.sendSignal', { ...args });
      return;
    } catch (error) {
      const delay = retryable ? SIGNAL_RETRY_DELAYS_MS[attempt] : undefined;
      if (delay === undefined || isPermanentSignalError(error)) {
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
  await invokeApi('signaling.acknowledgeSignals', {
    clientKey,
    signalIds,
    name: caller.name,
    email: caller.email,
  });
}

let signalChannelCounter = 0;

/**
 * Imperative subscription to unprocessed signals. Works outside React trees
 * (the WebRTC hook can run in local-only mode without a backend provider).
 */
export function watchPendingSignals(
  clientKey: string,
  caller: CallerIdentity,
  onSignals: (signals: PendingSignal[]) => void,
  onError?: (error: Error) => void
): () => void {
  if (!supabase || !clientKey) return () => {};

  let active = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let channel: ReturnType<typeof supabase.channel> | null = null;
  // Poll fallback so SDP/ICE still move when Realtime is not delivering.
  let pollTimer: ReturnType<typeof setInterval> | undefined;

  const read = async () => {
    try {
      const rows = await invokeApi<PendingSignal[]>('signaling.pendingSignals', {
        clientKey,
        name: caller.name,
        email: caller.email,
      });
      if (active && Array.isArray(rows)) onSignals(rows);
    } catch (error) {
      if (active) {
        onError?.(error instanceof Error ? error : new Error('Could not load signals'));
      }
    }
  };

  const scheduleRead = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      void read();
    }, 80);
  };

  let subscribed = false;
  let graceTimer: ReturnType<typeof setTimeout> | undefined;
  const startPolling = () => {
    if (pollTimer) return;
    pollTimer = setInterval(() => {
      if (active) void read();
    }, 1500);
  };
  graceTimer = setTimeout(() => {
    if (active && !subscribed) startPolling();
  }, 4000);

  void (async () => {
    try {
      const token = await getSupabaseAccessToken();
      if (token) await supabase.realtime.setAuth(token);
    } catch {
      // best-effort
    }
    if (!active) return;
    void read();
    signalChannelCounter += 1;
    channel = supabase
      .channel(`wryxhub-signals-${clientKey}-${signalChannelCounter}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'call_signals' },
        scheduleRead,
      )
      .subscribe((status: string) => {
        if (status === 'SUBSCRIBED') {
          subscribed = true;
          if (graceTimer) clearTimeout(graceTimer);
          scheduleRead();
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          subscribed = false;
          startPolling();
        }
      });
  })();

  return () => {
    active = false;
    if (timer) clearTimeout(timer);
    if (graceTimer) clearTimeout(graceTimer);
    if (pollTimer) clearInterval(pollTimer);
    if (channel && supabase) void supabase.removeChannel(channel);
  };
}
