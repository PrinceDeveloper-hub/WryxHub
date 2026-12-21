import { useEffect, useRef, useState } from 'react';
import { getSupabaseAccessToken, supabase } from './client';
import { invokeApi } from './api';

let channelCounter = 0;

/**
 * Fetches an API query and refreshes it when any listed table changes through
 * Supabase Realtime. Subscriptions are removed when the component unmounts.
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

    void load();

    const tableList = tablesKey ? tablesKey.split(',') : [];
    if (tableList.length > 0) {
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
        channel = next.subscribe();
      })();
    }

    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      if (channel) void client.removeChannel(channel);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fn, argsKey, tablesKey]);

  return data;
}
