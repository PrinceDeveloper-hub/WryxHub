import { useEffect, useRef, useState } from 'react';
import { getSupabaseAccessToken, supabase } from './client';
import { invokeApi } from './api';

let channelCounter = 0;

/** Fallback poll cadence while Realtime is not confirmed subscribed. */
const REALTIME_FALLBACK_POLL_MS = 2500;
/** Slow safety-net poll even when Realtime is connected. */
const SAFETY_POLL_MS = 15000;
/** If Realtime has not confirmed SUBSCRIBED by then, start polling. */
const REALTIME_SUBSCRIBE_GRACE_MS = 4000;

/** Ask every live query to refetch now (used after a successful mutation). */
export const REFRESH_EVENT = 'wryxhub:refresh';
export function requestLiveRefresh() {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(REFRESH_EVENT));
}

/**
 * Fetches an API query and keeps it fresh. Primary path is Supabase Realtime
 * Postgres Changes; a timer fallback refetches while Realtime is not confirmed
 * subscribed (for example when the project has no Realtime RLS/token), so
 * messages, calls and parties still arrive. Also refetches on focus/online and
 * on the global refresh event after local mutations.
 */
export function useApiQuery<T>(
  fn: string | null,
  args: Record<string, unknown>,
  tables: string[],
): T | undefined {
  const [data, setData] = useState<T | undefined>(undefined);
  const argsRef = useRef(args);
  argsRef.current = args;
  const argsKey = JSON.stringify(args);
  const tablesKey = tables.join(',');

  useEffect(() => {
    const client = supabase;
    if (!fn || !client) {
      setData(undefined);
      return;
    }
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    let subscribed = false;
    let graceTimer: ReturnType<typeof setTimeout> | undefined;
    let pollTimer: ReturnType<typeof setInterval> | undefined;

    const load = async () => {
      try {
        const result = await invokeApi<T>(fn, argsRef.current);
        if (active) setData(result);
      } catch (error) {
        console.warn(`[wryxhub live] ${fn} failed`, error);
      }
    };

    const scheduleLoad = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        void load();
      }, 120);
    };

    const startPolling = (ms: number) => {
      if (pollTimer) return;
      pollTimer = setInterval(() => {
        if (document.visibilityState === 'hidden') return;
        void load();
      }, ms);
    };

    void load();

    const onFocus = () => {
      if (document.visibilityState !== 'hidden') void load();
    };
    const onRefresh = () => scheduleLoad();
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);
    window.addEventListener(REFRESH_EVENT, onRefresh);
    document.addEventListener('visibilitychange', onFocus);

    // Safety-net poll so data still converges if Realtime silently stalls.
    startPolling(SAFETY_POLL_MS);

    const tableList = tablesKey ? tablesKey.split(',') : [];
    if (tableList.length > 0) {
      graceTimer = setTimeout(() => {
        if (!subscribed) startPolling(REALTIME_FALLBACK_POLL_MS);
      }, REALTIME_SUBSCRIBE_GRACE_MS);

      void (async () => {
        try {
          const token = await getSupabaseAccessToken();
          if (token) await client.realtime.setAuth(token);
        } catch {
          // Realtime auth is best-effort; direct reads still work.
        }
        if (!active) return;
        channelCounter += 1;
        let next = client.channel(`wryxhub-live-${fn}-${channelCounter}`);
        for (const table of tableList) {
          next = next.on(
            'postgres_changes',
            { event: '*', schema: 'public', table },
            scheduleLoad,
          );
        }
        channel = next.subscribe((status: string) => {
          if (status === 'SUBSCRIBED') {
            subscribed = true;
            if (graceTimer) clearTimeout(graceTimer);
            // One refresh after (re)connect closes any gap while offline.
            scheduleLoad();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            subscribed = false;
            startPolling(REALTIME_FALLBACK_POLL_MS);
          }
        });
      })();
    }

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      if (graceTimer) clearTimeout(graceTimer);
      if (pollTimer) clearInterval(pollTimer);
      if (channel) void client.removeChannel(channel);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onFocus);
      window.removeEventListener(REFRESH_EVENT, onRefresh);
      document.removeEventListener('visibilitychange', onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fn, argsKey, tablesKey]);

  return data;
}
