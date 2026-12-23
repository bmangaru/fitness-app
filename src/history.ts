// One exercise's history: every session, the trend of its top set, and the headline numbers.
// Plain functions, tested in Node.
import { counts, est1RM } from './logic';
import type { Feel, SetEntry, WeightKind, Workout } from './types';

export type HistorySession = { workoutId: string; at: number; sets: SetEntry[]; feel?: Feel; offDay: boolean; pr: boolean; top: number };

/**
 * What a session's "top" is, the number the chart draws:
 * weights → heaviest weight, bodyweight → most reps, assisted → least help (a negative weight).
 */
export function topOf(sets: SetEntry[], kind: WeightKind) {
  if (kind === 'bodyweight') return Math.max(...sets.map((s) => s.reps));
  return Math.max(...sets.map((s) => s.weight));
}

/** Sessions newest first. A session is a PR when its top beat every session before it. */
export function exerciseHistory(ws: Workout[], exerciseId: string, kind: WeightKind = 'weights'): HistorySession[] {
  const oldestFirst: HistorySession[] = [];
  for (const w of [...ws].reverse()) {
    if (w.finishedAt == null) continue;
    const ex = w.exercises.find((e) => e.exerciseId === exerciseId);
    const sets = ex?.sets.filter(counts) ?? [];
    if (!sets.length) continue;
    oldestFirst.push({ workoutId: w.id, at: w.startedAt, sets, feel: ex?.feel, offDay: !!w.offDay, pr: false, top: topOf(sets, kind) });
  }
  oldestFirst.sort((a, b) => a.at - b.at);
  let best = -Infinity;
  oldestFirst.forEach((s, i) => {
    if (i > 0 && s.top > best) s.pr = true;
    best = Math.max(best, s.top);
  });
  return oldestFirst.reverse();
}

/** The headline numbers: best set, change since the first session, and how many sessions. */
export function historySummary(sessions: HistorySession[], kind: WeightKind = 'weights') {
  if (!sessions.length) return null;
  const all = sessions.flatMap((s) => s.sets);
  const best =
    kind === 'bodyweight'
      ? all.reduce((a, b) => (b.reps > a.reps ? b : a))
      : kind === 'assisted'
        ? all.reduce((a, b) => (b.weight > a.weight || (b.weight === a.weight && b.reps > a.reps) ? b : a))
        : all.reduce((a, b) => (est1RM(b) > est1RM(a) ? b : a));
  const first = sessions[sessions.length - 1];
  const latest = sessions[0];
  return { best, change: latest.top - first.top, since: first.at, count: sessions.length };
}
