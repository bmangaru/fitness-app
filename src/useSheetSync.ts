import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { useData } from './store';
import { applyResult, queueChanges, sendBatch, signatures } from './sync';

/**
 * Keeps the Google Sheet up to date: saved, edited, added or deleted workouts are queued,
 * then sent a few seconds later, again when the app comes back, and retried with a growing wait.
 */
let current: (() => void) | null = null;
/** Send now (Setup's "Send all" and "Try again"). */
export function syncNow() {
  current?.();
}

export function useSheetSync() {
  const { ready, data, update } = useData();
  const known = useRef<Map<string, string> | null>(null);
  const busy = useRef(false);
  const retryIn = useRef(15000);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(data);
  latest.current = data;

  // Queue changes. The first look just learns what's already there (it was sent or queued before).
  useEffect(() => {
    if (!ready) return;
    if (!known.current) {
      known.current = signatures(data.workouts, data.exercises);
      return;
    }
    const { sync, after } = queueChanges(data.sync, known.current, data.workouts, data.exercises);
    known.current = after;
    if (sync !== data.sync && data.sync.url) update((d) => ({ ...d, sync: { ...d.sync, pending: sync.pending, removed: sync.removed } }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, data.workouts, data.exercises]);

  const flush = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      for (let i = 0; i < 20; i++) {
        const d = latest.current;
        if (!d.sync.url || (!d.sync.pending.length && !d.sync.removed.length)) break;
        const r = await sendBatch(d);
        update((x) => ({ ...x, sync: applyResult(x.sync, r) }));
        if (r.error) {
          clearTimeout(retryTimer.current);
          retryTimer.current = setTimeout(flush, retryIn.current);
          retryIn.current = Math.min(retryIn.current * 2, 10 * 60 * 1000);
          return;
        }
        retryIn.current = 15000;
        await new Promise((res) => setTimeout(res, 50)); // let the queue update land
      }
    } finally {
      busy.current = false;
    }
  };

  // Send a moment after anything is queued (typing in a past workout won't send every key).
  const waiting = data.sync.url ? data.sync.pending.length + data.sync.removed.length : 0;
  useEffect(() => {
    if (!ready || !waiting) return;
    const id = setTimeout(flush, 3000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, waiting, data.sync.url]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'active') {
        retryIn.current = 15000;
        flush();
      }
    });
    return () => {
      sub.remove();
      clearTimeout(retryTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  current = flush;
  return flush;
}
