import { GROUP_MUSCLES, isCardio, MUSCLES } from './library';
import { counts, SKIP_LABEL } from './logic';
import type { Data, Exercise, Group, SyncState, Workout } from './types';

/**
 * One-way copy of your workouts into your own Google Sheet, for analysis on a computer.
 * The app talks straight to a small script in your sheet (no company in the middle).
 * Changes queue up in data.sync and go out when there's internet; the sheet never writes back.
 */

const BATCH = 15; // workouts per request, so the script stays well under Google's time limit

export function groupOf(ex: Exercise | undefined): Group {
  if (!ex) return 'other';
  return GROUP_MUSCLES.find((g) => g.muscles.includes(ex.muscle))?.group ?? 'other';
}

/** What a workout looks like to the sheet: only sets you did, with names and groups filled in. */
export function sheetWorkout(w: Workout, exercises: Exercise[]) {
  const find = (id: string) => exercises.find((e) => e.id === id);
  // Skips (Round 22): marked on the exercise's own tab, and listed together on a "Skips" tab.
  const skipOf = (s: { reason?: keyof typeof SKIP_LABEL; note?: string; planned: number }, done: number) => ({
    reason: s.reason ? SKIP_LABEL[s.reason] : '',
    note: s.note ?? '',
    done,
    planned: s.planned,
  });
  const skips = [
    ...w.exercises.filter((we) => we.skip).map((we) => ({ id: we.exerciseId, skip: skipOf(we.skip!, we.sets.filter(counts).length) })),
    ...(w.skipped ?? []).map((sk) => ({ id: sk.exerciseId, skip: skipOf(sk, 0) })),
  ].map(({ id, skip }) => {
    const ex = find(id);
    return { exercise: ex?.name ?? 'Exercise', group: groupOf(ex), muscle: ex ? (MUSCLES[ex.muscle]?.label ?? '') : '', ...skip };
  });
  return {
    id: w.id,
    name: w.name,
    date: new Date(w.startedAt).toISOString(),
    notes: w.note ?? '',
    exercises: w.exercises
      .map((we) => {
        const ex = exercises.find((e) => e.id === we.exerciseId);
        const sets = we.sets.filter(counts);
        const cardio = isCardio(ex);
        return {
          name: ex?.name ?? 'Exercise',
          group: groupOf(ex),
          cardio,
          ...(we.skip ? { skip: skipOf(we.skip, sets.length) } : {}),
          sets: sets.map((s) =>
            cardio
              ? { seconds: s.seconds ?? 0, miles: s.miles ?? 0, level: s.level ?? 0, calories: s.calories ?? 0 }
              : { weight: s.weight, reps: s.reps },
          ),
        };
      })
      .filter((e) => e.sets.length)
      // Skipped with nothing done: a row on the exercise's tab that says so.
      .concat(
        (w.skipped ?? []).map((sk) => {
          const ex = find(sk.exerciseId);
          return { name: ex?.name ?? 'Exercise', group: groupOf(ex), cardio: isCardio(ex), skip: skipOf(sk, 0), sets: [] };
        }),
      )
      // A ride or walk goes to the sheet as one cardio row: moving time, miles, calories.
      .concat(
        w.outdoor
          ? [{ name: w.outdoor.kind === 'walk' ? 'Walk (outdoors)' : 'Ride (outdoors)', group: 'cardio' as Group, cardio: true, sets: [{ seconds: w.outdoor.movingSec, miles: w.outdoor.miles, level: 0, calories: w.outdoor.calories ?? 0 }] }]
          : [],
      ),
    skips,
  };
}

/** A short fingerprint of everything the sheet shows, so edits to a saved workout get re-sent. */
export function signature(w: Workout, exercises: Exercise[]) {
  return JSON.stringify(sheetWorkout(w, exercises));
}

/** Compare workouts before and after a change and queue what the sheet needs. */
export function queueChanges(sync: SyncState, before: Map<string, string>, workouts: Workout[], exercises: Exercise[]): { sync: SyncState; after: Map<string, string> } {
  const after = new Map<string, string>();
  const pending = new Set(sync.pending);
  const removed = new Set(sync.removed);
  for (const w of workouts) {
    if (w.finishedAt == null) continue;
    const sig = signature(w, exercises);
    after.set(w.id, sig);
    if (before.get(w.id) !== sig) {
      pending.add(w.id);
      removed.delete(w.id);
    }
  }
  for (const id of before.keys()) {
    if (!after.has(id)) {
      pending.delete(id);
      removed.add(id);
    }
  }
  const same = pending.size === sync.pending.length && removed.size === sync.removed.length && sync.pending.every((id) => pending.has(id)) && sync.removed.every((id) => removed.has(id));
  return { sync: same ? sync : { ...sync, pending: [...pending], removed: [...removed] }, after };
}

export function signatures(workouts: Workout[], exercises: Exercise[]) {
  const m = new Map<string, string>();
  for (const w of workouts) if (w.finishedAt != null) m.set(w.id, signature(w, exercises));
  return m;
}

/** Queue every saved workout (Setup → Send all workouts). */
export function queueAll(data: Data): SyncState {
  return { ...data.sync, pending: data.workouts.filter((w) => w.finishedAt != null).map((w) => w.id), lastError: null };
}

/** A random secret for this phone. The sheet only accepts updates that carry it. */
export function makeKey() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let k = '';
  for (let i = 0; i < 32; i++) k += abc[Math.floor(Math.random() * abc.length)];
  return k + Date.now().toString(36);
}

export function looksLikeScriptUrl(url: string) {
  return /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(url.trim());
}

type SendResult = { sent: string[]; removed: string[]; error: string | null };

/** Send the next batch. Returns which ids the sheet confirmed, so only those leave the queue. */
export async function sendBatch(data: Data, timeoutMs = 25000): Promise<SendResult> {
  const { url, pending, removed } = data.sync;
  if (!url || (!pending.length && !removed.length)) return { sent: [], removed: [], error: null };
  const ids = pending.slice(0, BATCH);
  const workouts = ids
    .map((id) => data.workouts.find((w) => w.id === id))
    .filter((w): w is Workout => !!w && w.finishedAt != null)
    .map((w) => sheetWorkout(w, data.exercises));
  const gone = removed.slice(0, 50);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    // text/plain keeps it a "simple" request; the script reads the JSON from the body.
    const res = await fetch(url.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ app: 'lift', v: 1, key: data.sync.key ?? '', workouts, removed: gone }),
      signal: ctrl.signal,
    });
    const text = await res.text();
    let body: { ok?: boolean; error?: string } = {};
    try {
      body = JSON.parse(text);
    } catch {
      return { sent: [], removed: [], error: text.includes('<html') ? 'The link opened a web page, not the script. Check it ends in /exec and access is "Anyone".' : 'The sheet sent back something unexpected.' };
    }
    if (!body.ok)
      return {
        sent: [],
        removed: [],
        error: body.error === 'wrong key' ? 'This sheet is locked to another phone. To reset it, run resetLiftKey in the sheet\'s Apps Script.' : body.error ?? 'The sheet said no.',
      };
    // Ids that no longer exist in the app also leave the queue.
    return { sent: ids, removed: gone, error: null };
  } catch (e) {
    return { sent: [], removed: [], error: (e as Error)?.name === 'AbortError' ? 'The sheet took too long. Will try again.' : 'No internet. Will try again.' };
  } finally {
    clearTimeout(timer);
  }
}

/** Take confirmed ids off the queue. */
export function applyResult(sync: SyncState, r: SendResult): SyncState {
  if (r.error) return { ...sync, lastError: r.error };
  return {
    ...sync,
    pending: sync.pending.filter((id) => !r.sent.includes(id)),
    removed: sync.removed.filter((id) => !r.removed.includes(id)),
    lastSentAt: r.sent.length || r.removed.length ? Date.now() : sync.lastSentAt,
    lastError: null,
  };
}
