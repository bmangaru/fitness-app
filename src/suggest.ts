// "How was it?": which face fits your sets best, so you have a starting point. You still choose.
// Plain functions, tested in Node.
//
// The faces stand for reps in reserve (Zourdos et al. 2016; Helms et al. 2016): how many more
// reps you could have done on your last set. Hitting today's target is the plan working (Just
// right); beating it easily means there was room left (Easy); falling a rep or two short means
// you were at your limit (Pushed); falling well short or lowering the weight means it was more
// than you had that day (Too much).
import { counts } from './logic';
import type { Feel, SetEntry, WeightKind } from './types';

export type SetTile = { reps: number; target: number | null; hit: boolean };

export type Suggestion = {
  /** The face Lift suggests, or null when there's nothing to go on (first time). */
  feel: Feel | null;
  /** One short reason, for the info sheet: "You hit 8 of 8 on every set." */
  why: string;
  /** One tile per done set: reps against today's target. */
  tiles: SetTile[];
  /** What went up since last time: "+5 lb vs last time", or null. */
  win: string | null;
};

const fmt = (n: number) => String(Math.round(n * 10) / 10);

/**
 * sets: today's sets of the exercise. targets: today's targets (one per set) or none.
 * last: last time's sets, for the "+5 lb vs last time" pill.
 */
export function suggestFeel(sets: SetEntry[], targets: { weight: number; reps: number }[] | null | undefined, kind: WeightKind = 'weights', last: SetEntry[] = []): Suggestion {
  const done = sets.filter(counts);
  const tiles: SetTile[] = done.map((s, i) => {
    const t = targets?.[i] ?? targets?.[targets.length - 1];
    return { reps: s.reps, target: t ? t.reps : null, hit: t ? s.reps >= t.reps : true };
  });
  const win = winOf(done, last, kind);
  if (!done.length || !targets?.length) return { feel: null, why: 'No target to compare with yet. Go by how many more reps you could have done.', tiles, win };

  // Lowered the weight below today's target (or took more help): more than you had today.
  const tw = Math.max(...targets.map((t) => t.weight));
  if (kind !== 'bodyweight' && done.some((s) => s.weight < tw)) {
    return { feel: 'much', why: kind === 'assisted' ? 'You took more help than today’s target.' : 'You lowered the weight below today’s target.', tiles, win };
  }
  const lastTile = tiles[tiles.length - 1];
  const target = lastTile.target ?? lastTile.reps;
  const short = Math.max(...tiles.map((t) => (t.target == null ? 0 : t.target - t.reps)));
  if (short >= 3) return { feel: 'much', why: `You came up ${short} reps short of the target.`, tiles, win };
  if (short >= 1) return { feel: 'pushed', why: `You came up ${short === 1 ? '1 rep' : `${short} reps`} short on a set, which usually means you were near your limit.`, tiles, win };
  if (lastTile.reps - target >= 2) return { feel: 'easy', why: `Your last set beat the target by ${lastTile.reps - target} reps.`, tiles, win };
  const allSame = tiles.every((t) => t.target === tiles[0].target);
  return { feel: 'right', why: allSame ? `You hit ${target} of ${target} on every set, right on target.` : 'You hit the target on every set, right on target.', tiles, win };
}

/** What went up against last time: heavier, less help, or more reps in all. */
function winOf(done: SetEntry[], last: SetEntry[], kind: WeightKind): string | null {
  const prev = last.filter(counts);
  if (!done.length || !prev.length) return null;
  const top = (xs: SetEntry[]) => Math.max(...xs.map((s) => s.weight));
  const reps = (xs: SetEntry[]) => xs.reduce((n, s) => n + s.reps, 0);
  if (kind !== 'bodyweight') {
    const dw = top(done) - top(prev);
    if (dw > 0) return kind === 'assisted' ? `${fmt(dw)} lb less help than last time` : `+${fmt(dw)} lb vs last time`;
    if (dw < 0) return null;
  }
  const dr = reps(done) - reps(prev);
  return dr > 0 ? `+${dr} rep${dr === 1 ? '' : 's'} vs last time` : null;
}
