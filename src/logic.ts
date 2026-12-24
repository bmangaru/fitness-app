// Plain workout logic, with no React Native imports, so it can be tested in Node.
import type { Data, SetEntry, SkippedExercise, SkipReason, Workout, WorkoutExercise } from './types';

export const round1 = (n: number) => Math.round(n * 10) / 10;

/** Weight × reps, as in your sheets' "Set Vol". */
/** Weight × reps. Bodyweight (0) and assisted (negative: the machine's help) add nothing. */
export const setVolume = (s: Pick<SetEntry, 'weight' | 'reps'>) => Math.max(0, s.weight) * s.reps;

/** Estimated one-rep max, your sheets' formula: ROUND(weight × (1 + reps/30), 1). */
/** Estimated one-rep max. For assisted sets (negative weight) it's just the weight: less help is better. */
export const est1RM = (s: Pick<SetEntry, 'weight' | 'reps'>) => (s.reps <= 0 ? 0 : s.weight < 0 ? s.weight : round1(s.weight * (1 + s.reps / 30)));

/** Filled in: reps for a lift, time for cardio. */
export const filled = (s: SetEntry) => s.reps > 0 || (s.seconds ?? 0) > 0;

/** A set that counts: ticked and filled in. */
export const counts = (s: SetEntry) => s.done && filled(s);

/** A set as a fresh, unticked copy (for "last time's numbers"). */
const fresh = (p: SetEntry): SetEntry => {
  const { done, doneAt, ...rest } = p;
  return { ...rest, done: false };
};

// ---------------- Cardio ----------------

/** 1200 → "20:00", 3725 → "1:02:05". */
export function hms(seconds: number) {
  return clock(seconds);
}

/** Seconds per mile, or null without a distance. */
export const paceOf = (s: Pick<SetEntry, 'seconds' | 'miles'>) => ((s.miles ?? 0) >= 0.05 && (s.seconds ?? 0) > 0 ? (s.seconds as number) / (s.miles as number) : null);

/** "12:30 /mi" */
export const paceText = (secPerMile: number | null) => (secPerMile ? `${clock(Math.round(secPerMile))} /mi` : '');

/** "20:00 · 1.6 mi · level 8" */
export function cardioText(s: SetEntry, levelName = 'level') {
  const parts = [clock(s.seconds ?? 0)];
  if (s.miles) parts.push(`${fmt(s.miles)} mi`);
  if (s.level) parts.push(`${levelName} ${fmt(s.level)}`);
  if (s.calories) parts.push(`${Math.round(s.calories)} cal`);
  return parts.join(' · ');
}

/** One sentence for a cardio exercise's rounds: "20:00 · 1.6 mi" or "2 rounds · 35:00 · 3.1 mi". */
export function cardioSummary(sets: SetEntry[]) {
  const done = sets.filter(counts);
  const secs = done.reduce((n, s) => n + (s.seconds ?? 0), 0);
  const miles = done.reduce((n, s) => n + (s.miles ?? 0), 0);
  const parts = [clock(secs)];
  if (miles) parts.push(`${fmt(miles)} mi`);
  return (done.length > 1 ? `${done.length} rounds · ` : '') + parts.join(' · ');
}

export function workoutStats(w: Workout) {
  let sets = 0;
  let volume = 0;
  for (const ex of w.exercises)
    for (const s of ex.sets)
      if (counts(s)) {
        sets += 1;
        volume += setVolume(s);
      }
  const end = w.finishedAt ?? Date.now();
  return { sets, volume, exercises: w.exercises.length, seconds: Math.max(0, Math.round((end - w.startedAt) / 1000)) };
}

/** The sets from the last finished workout that had this exercise ("Previous"). */
export function previousFor(workouts: Workout[], exerciseId: string, beforeId?: string): SetEntry[] {
  for (const w of workouts) {
    if (w.id === beforeId || w.finishedAt == null) continue;
    const ex = w.exercises.find((e) => e.exerciseId === exerciseId);
    const sets = ex?.sets.filter(counts) ?? [];
    if (sets.length) return sets;
  }
  return [];
}

/** When an exercise was last done, or null. */
export function lastDone(workouts: Workout[], exerciseId: string): number | null {
  const w = workouts.find((x) => x.finishedAt != null && x.exercises.some((e) => e.exerciseId === exerciseId && e.sets.some(counts)));
  return w ? w.startedAt : null;
}

/** Blank sets an exercise with no history starts with (delete extras or add more). */
export const NEW_SETS = 3;

/** New sets, filled in with last time's numbers so a normal set is just a tap on ✓. */
export function startingSets(previous: SetEntry[], cardio = false): SetEntry[] {
  if (!previous.length) return cardio ? [{ weight: 0, reps: 0, seconds: 0, done: false }] : Array.from({ length: NEW_SETS }, () => ({ weight: 0, reps: 0, done: false }));
  return previous.map(fresh);
}

/** One more set: last time's matching set if there was one, otherwise a copy of the set above. */
export function nextSet(sets: SetEntry[], previous: SetEntry[]): SetEntry {
  const p = previous[sets.length];
  if (p) return fresh(p);
  const last = sets[sets.length - 1];
  return last ? fresh(last) : { weight: 0, reps: 0, done: false };
}

/** `first` gives each exercise's opening sets (today's targets); without it, last time's numbers. */
export function startWorkout(data: Data, name: string, routineId: string | null, exerciseIds: string[], now = Date.now(), first?: (exerciseId: string) => SetEntry[]): Workout {
  return {
    id: newId(),
    name,
    routineId,
    startedAt: now,
    finishedAt: null,
    note: '',
    exercises: exerciseIds.map((id) => ({ exerciseId: id, sets: first ? first(id) : startingSets(previousFor(data.workouts, id), data.exercises.find((e) => e.id === id)?.muscle === 'cardio') })),
  };
}

/** Sets that were filled in but never ticked. */
export function unfinishedSets(w: Workout) {
  return w.exercises.reduce((n, ex) => n + ex.sets.filter((s) => !s.done && filled(s)).length, 0);
}

/**
 * Cleans a workout for saving. 'complete' ticks filled-in sets that weren't ticked,
 * 'discard' drops them. Empty sets and exercises with nothing done are removed.
 */
export function finishWorkout(w: Workout, unfinished: 'complete' | 'discard', now = Date.now()): Workout {
  const skipped: SkippedExercise[] = [...(w.skipped ?? [])];
  const exercises: WorkoutExercise[] = [];
  for (const ex of w.exercises) {
    const sets = ex.sets.map((s) => (!s.done && unfinished === 'complete' && filled(s) ? { ...s, done: true, doneAt: now } : s)).filter(counts);
    if (ex.skip) {
      const { blank: _blank, ...skip } = ex.skip;
      const note = skip.note?.trim() || undefined;
      // Skipped with nothing done: kept apart, so it never looks like a session of the exercise.
      if (!sets.length) skipped.push({ exerciseId: ex.exerciseId, reason: skip.reason, note, planned: skip.planned });
      else exercises.push({ ...ex, sets, skip: { ...skip, note } });
      continue;
    }
    if (sets.length) exercises.push({ ...ex, sets });
  }
  const out: Workout = { ...w, exercises, finishedAt: now, note: w.note.trim() };
  if (skipped.length) out.skipped = skipped;
  else delete out.skipped;
  return out;
}

/**
 * "Skip today": sets you've done stay (a short session); the rest come off and are kept for Undo.
 * The exercise stays in the routine.
 */
export function skipExercise(w: Workout, ei: number, reason?: SkipReason, note?: string): Workout {
  return {
    ...w,
    exercises: w.exercises.map((ex, i) => {
      if (i !== ei || ex.skip) return ex;
      const done = ex.sets.filter((s) => s.done);
      const blank = ex.sets.filter((s) => !s.done);
      return { ...ex, sets: done, skip: { reason, note: note?.trim() || undefined, planned: ex.sets.length, blank } };
    }),
  };
}

/** Undo a skip: the sets that came off go back on, after the ones you did. */
export function unskipExercise(w: Workout, ei: number): Workout {
  return {
    ...w,
    exercises: w.exercises.map((ex, i) => {
      if (i !== ei || !ex.skip) return ex;
      const { skip, ...rest } = ex;
      return { ...rest, sets: [...ex.sets, ...(skip.blank ?? [])] };
    }),
  };
}

/** "Sore", "No time": the reason's label. */
export const SKIP_LABEL: Record<SkipReason, string> = { sore: 'Sore', injury: 'Injury', equipment: 'No equipment', time: 'No time' };

/** Best set ever for an exercise, by estimated 1RM, plus the heaviest weight. */
export function bestFor(workouts: Workout[], exerciseId: string, excludeId?: string) {
  let best: SetEntry | null = null;
  let heaviest = 0;
  for (const w of workouts) {
    if (w.id === excludeId || w.finishedAt == null) continue;
    for (const ex of w.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      for (const s of ex.sets) {
        if (!counts(s)) continue;
        if (!best || est1RM(s) > est1RM(best)) best = s;
        heaviest = Math.max(heaviest, s.weight);
      }
    }
  }
  return { best, heaviest, best1RM: best ? est1RM(best) : 0 };
}

/**
 * Catches likely typos before a set is ticked, like 8 lb × 55 that should be 55 × 8.
 * Returns null when the set looks normal.
 */
export function checkSet(s: SetEntry, heaviest: number): { message: string; swapped?: SetEntry } | null {
  if (s.reps <= 0) return null;
  const swapped = { ...s, weight: s.reps, reps: s.weight };
  const swapLooksRight = s.weight > 0 && s.weight <= 30 && s.reps > 30 && (heaviest === 0 || s.reps <= heaviest * 1.5);
  if (swapLooksRight) return { message: `${fmt(s.weight)} lb × ${s.reps} reps, or ${fmt(s.reps)} lb × ${fmt(s.weight)} reps?`, swapped };
  if (heaviest > 0 && s.weight > heaviest * 2) return { message: `${fmt(s.weight)} lb is more than twice your heaviest (${fmt(heaviest)} lb). Is that right?` };
  if (s.reps > 100) return { message: `${s.reps} reps in one set. Is that right?` };
  return null;
}

/** One point per workout for the Progress chart. */
export function progressPoints(workouts: Workout[], exerciseId: string) {
  const pts: { at: number; best1RM: number; volume: number; top: SetEntry }[] = [];
  for (const w of workouts) {
    if (w.finishedAt == null) continue;
    const ex = w.exercises.find((e) => e.exerciseId === exerciseId);
    const sets = ex?.sets.filter(counts) ?? [];
    if (!sets.length) continue;
    const top = sets.reduce((a, b) => (est1RM(b) > est1RM(a) ? b : a));
    pts.push({ at: w.startedAt, best1RM: est1RM(top), volume: sets.reduce((n, s) => n + setVolume(s), 0), top });
  }
  return pts.reverse(); // oldest first
}

// ---------------- Formatting ----------------

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/** 12.5 → "12.5", 40 → "40", 12000 → "12,000". */
export function fmt(n: number) {
  return (Math.round(n * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 });
}

/** Seconds → "1:05" or "1:02:09". */
export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** Seconds → "48 min" or "1 h 5 min". */
export function duration(seconds: number) {
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** "Mon, Dec 21" (adds the year when it isn't this year). */
export function dayLabel(ms: number, now = Date.now()) {
  const d = new Date(ms);
  const y = new Date(now).getFullYear() === d.getFullYear() ? '' : `, ${d.getFullYear()}`;
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}${y}`;
}

/** "Today", "Yesterday", "3 days ago", or "Dec 2". */
export function ago(ms: number, now = Date.now()) {
  const a = new Date(ms);
  const b = new Date(now);
  const days = Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime() - new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()) / 86400000);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return `${MONTHS[a.getMonth()]} ${a.getDate()}`;
}

export const monthLabel = (ms: number) => {
  const d = new Date(ms);
  return `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;
};

export const shortDate = (ms: number) => {
  const d = new Date(ms);
  return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
};

/** Finished workouts grouped by month, newest first. */
export function byMonth(workouts: Workout[]) {
  const out: { title: string; items: Workout[] }[] = [];
  for (const w of workouts) {
    const t = monthLabel(w.startedAt);
    const last = out[out.length - 1];
    if (last?.title === t) last.items.push(w);
    else out.push({ title: t, items: [w] });
  }
  return out;
}

// ---------------- Rest ----------------

/**
 * What comes after the set just ticked, for the Lock Screen card and the "Rest over" alert,
 * with what you did last time for that set ("Set 3 next · last time 50 × 6").
 */
export function nextUp(w: Workout, ei: number, si: number, nameOf: (id: string) => string, previousOf: (id: string) => SetEntry[] = () => []) {
  const ex = w.exercises[ei];
  const name = nameOf(ex.exerciseId);
  const last = (id: string, setIndex: number) => {
    const prev = previousOf(id);
    if (!prev.length) return 'first time';
    const p = prev[Math.min(setIndex, prev.length - 1)];
    if ((p.seconds ?? 0) > 0) return `last time ${cardioText(p)}`;
    return `last time ${fmt(p.weight)} × ${p.reps}`;
  };
  const next = ex.sets.findIndex((s, j) => j > si && !s.done);
  if (next >= 0) return { title: name, subtitle: `Set ${next + 1} next · ${last(ex.exerciseId, next)}`, body: `${name} · Set ${next + 1} is up` };
  const after = w.exercises.findIndex((e, j) => j > ei && e.sets.some((s) => !s.done));
  if (after >= 0) {
    const other = w.exercises[after];
    const n = nameOf(other.exerciseId);
    const first = other.sets.findIndex((s) => !s.done);
    return { title: name, subtitle: `Next up: ${n} · ${last(other.exerciseId, first)}`, body: `Next up: ${n}` };
  }
  return { title: name, subtitle: 'Last set done', body: 'Last set done. Finish when you’re ready.' };
}

export const REST_MAX = 300;

/** The ‹ › stepper for an exercise's rest: 30-second steps from 0:30 to 5:00, and Off (0) below 0:30. */
export function stepRest(sec: number, dir: 1 | -1) {
  if (dir > 0) return sec <= 0 ? 30 : Math.min(REST_MAX, Math.floor(sec / 30) * 30 + 30);
  if (sec <= 30) return 0;
  return Math.ceil(sec / 30) * 30 - 30;
}

/** One point per workout for a cardio exercise: total time and miles, and the best pace. */
export function cardioPoints(workouts: Workout[], exerciseId: string) {
  const pts: { at: number; seconds: number; miles: number; pace: number | null }[] = [];
  for (const w of workouts) {
    if (w.finishedAt == null) continue;
    const ex = w.exercises.find((e) => e.exerciseId === exerciseId);
    const sets = ex?.sets.filter(counts) ?? [];
    if (!sets.length) continue;
    const paces = sets.map(paceOf).filter((p): p is number => p != null);
    pts.push({ at: w.startedAt, seconds: sets.reduce((n, s) => n + (s.seconds ?? 0), 0), miles: sets.reduce((n, s) => n + (s.miles ?? 0), 0), pace: paces.length ? Math.min(...paces) : null });
  }
  return pts.reverse();
}

/**
 * Time as you'd say it: "20" is 20 minutes, "2030" is 20:30 and "130" is 1:30.
 */
export function parseTime(digits: string) {
  const d = digits.replace(/[^0-9]/g, '').slice(0, 5);
  if (!d) return 0;
  if (d.length <= 2) return Number(d) * 60;
  const secs = Number(d.slice(-2));
  const mins = Number(d.slice(0, -2));
  return mins * 60 + Math.min(59, secs);
}
