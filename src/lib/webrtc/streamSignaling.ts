/**
 * Stream signaling client — isolated from Party signaling.
 *
 * Wraps the `streams.sendStreamSignal` API action and the Supabase Realtime
 * Postgres Changes feed on `stream_signals`, so streamer + viewers can exchange
 * SDP/ICE without touching `call_signals`.
 */
import { getSupabaseAccessToken, supabase } from '@/lib/supabase/client';
import { invokeApi } from '@/lib/supabase/api';
import { describeSignalError, isPermanentSignalError } from '@/utils/callMedia';

export type StreamSignalType =
  | 'offer'
  | 'answer'
  | 'ice-candidate'
  | 'hangup'
  | 'media-update'
  | 'ready';

export interface StreamCallerIdentity {
  name?: string;
  email?: string;
}

export interface PendingStreamSignal {
  _id: string;
  senderId: string;
  senderName: string;
  receiverId: string | null;
  type: StreamSignalType;
  payload: unknown;
  createdAt: number;
}

const SIGNAL_RETRY_DELAYS_MS = [250, 750];

async function mutateStreamSignal(args: {
  externalId: string;
  receiverId?: string;
  type: StreamSignalType;
  payload?: string;
  name?: string;
  email?: string;
}, retryable: boolean) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      await invokeApi('streams.sendStreamSignal', { ...args });
      return;
    } catch (error) {
      const delay = retryable ? SIGNAL_RETRY_DELAYS_MS[attempt] : undefined;
      if (delay === undefined || isPermanentSignalError(error)) {
        console.warn('[stream] signal', args.type, 'failed:', describeSignalError(error) || 'unknown error');
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}

export async function sendStreamSignal(
  externalId: string,
  receiverId: string | undefined,
  type: StreamSignalType,
  payload: Record<string, unknown>,
  caller: StreamCallerIdentity,
  retryable = true,
): Promise<void> {
  const isRetryable = retryable && type !== 'hangup' && type !== 'media-update';
  await mutateStreamSignal(
    {
      externalId,
      receiverId,
      type,
      payload: JSON.stringify(payload),
      name: caller.name,
      email: caller.email,
    },
    isRetryable,
  );
}

export function sendStreamOffer(
  externalId: string,
  receiverId: string | undefined,
  offer: RTCSessionDescriptionInit,
  caller: StreamCallerIdentity,
) {
  return sendStreamSignal(externalId, receiverId, 'offer', { sdp: offer.sdp ?? '' }, caller);
}

export function sendStreamAnswer(
  externalId: string,
  receiverId: string | undefined,
  answer: RTCSessionDescriptionInit,
  caller: StreamCallerIdentity,
) {
  return sendStreamSignal(externalId, receiverId, 'answer', { sdp: answer.sdp ?? '' }, caller);
}

export function sendStreamIceCandidate(
  externalId: string,
  receiverId: string | undefined,
  candidate: RTCIceCandidateInit,
  caller: StreamCallerIdentity,
) {
  return sendStreamSignal(externalId, receiverId, 'ice-candidate', { candidate }, caller);
}

export function sendStreamHangup(
  externalId: string,
  receiverId: string | undefined,
  caller: StreamCallerIdentity,
) {
  return sendStreamSignal(externalId, receiverId, 'hangup', {}, caller, false);
}

export function sendStreamMediaUpdate(
  externalId: string,
  receiverId: string | undefined,
  media: { audioMuted?: boolean; videoMuted?: boolean },
  caller: StreamCallerIdentity,
) {
  return sendStreamSignal(externalId, receiverId, 'media-update', media, caller, false);
}

/**
 * Subscribe to incoming stream signals for a given receiver (viewer or streamer).
 * Returns an unsubscribe function.
 */
export function subscribeStreamSignals(
  externalId: string,
  receiverId: string,
  onSignal: (signal: PendingStreamSignal) => void,
): () => void {
  if (!supabase) return () => {};
  const channel = supabase
    ?.channel(`stream-signals:${externalId}:${receiverId}`)
    .on(
      'postgres_changes',
      {
        event: 'INSERT',
        schema: 'public',
        table: 'stream_signals',
        filter: `stream_id=eq.${externalId}`,
      },
      (payload) => {
        const row = payload.new as Record<string, unknown>;
        if (!row) return;
        if (row.receiver_id && String(row.receiver_id) !== receiverId) return;
        onSignal({
          _id: String(row.id),
          senderId: String(row.sender_id ?? ''),
          senderName: String(row.sender_name ?? ''),
          receiverId: row.receiver_id == null ? null : String(row.receiver_id),
          type: (row.type as StreamSignalType) ?? 'ready',
          payload: typeof row.payload === 'string' ? JSON.parse(row.payload || 'null') : row.payload,
          createdAt: Number(row.created_at ?? 0),
        });
      },
    )
    ?.subscribe();
  if (!channel) return () => {};
  return () => {
    try {
      supabase?.removeChannel(channel);
    } catch {
      /* ignore */
    }
  };
}

export { getSupabaseAccessToken };
