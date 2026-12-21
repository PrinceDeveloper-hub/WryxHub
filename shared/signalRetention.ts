/**
 * Retention rule for `callSignals` rows.
 *
 * Unprocessed signals of a live call are never deleted: a receiver that joins
 * late (for example after a 15s delayed accept) must still get the callee's
 * answer and ICE candidates. Processed signals are deleted after a short grace
 * period, and every signal of a call is deleted when the call ends.
 */
export const SIGNAL_PROCESSED_GRACE_MS = 30_000;

export type RetainedSignal = {
  createdAt: number;
  processedAt?: number | null;
};

export function shouldDeleteSignal(
  signal: RetainedSignal,
  callStatus: string,
  now: number,
): boolean {
  if (callStatus === "ended") return true;
  if (typeof signal.processedAt === "number") {
    return now - signal.processedAt >= SIGNAL_PROCESSED_GRACE_MS;
  }
  return false;
}
