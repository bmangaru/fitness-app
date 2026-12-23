// "How was it?": which face fits your sets best, so you have a starting point. You still choose.
// Plain functions, tested in Node.
//
// The faces stand for reps in reserve (Zourdos et al. 2016; Helms et al. 2016): how many more
// reps you could have done on your last set. Hitting today's target is the plan working (Just
// right); beating it easily means there was room left (Easy); falling a rep or two short means
// you were at your limit (All out); falling well short or lowering the weight means it was more
// than you had that day (Too much).
import { counts } from './logic';
import type { Feel, SetEntry, WeightKind } from './types';

export type SetTile = { reps: number; target: number | null; hit: boolean; /** The face this one set earned. */ feel: Feel };

export type Suggestion = {
  /** The face Lift suggests, or null when there's nothing to go on (first time). */
  feel: Feel | null;
  /** The info sheet's headline: "You hit your goal on every set", "Sets 2 and 3 were close". */
  headline: string;
  /** One row per done set: goal, what you did, and the face that set earned. */
  tiles: SetTile[];
};

/** One set against its goal: 2+ over → Easy, on it → Just right, 1–2 short → All out, 3+ short → Too much. */
export function setFeel(reps: number, target: number | null, lowered = false): Feel {
  if (lowered) return 'much';
  if (target == null) return 'right';
  const d = reps - target;
  return d >= 2 ? 'easy' : d >= 0 ? 'right' : d >= -2 ? 'pushed' : 'much';
}

/** "Set 2", "Sets 2 and 3", "Sets 1, 2 and 4" */
function setsText(nums: number[]) {
  if (nums.length === 1) return `Set ${nums[0]}`;
  return `Sets ${nums.slice(0, -1).join(', ')} and ${nums[nums.length - 1]}`;
}

/** sets: today's sets of the exercise. targets: today's targets (one per set) or none. */
export function suggestFeel(sets: SetEntry[], targets: { weight: number; reps: number }[] | null | undefined, kind: WeightKind = 'weights'): Suggestion {
  const done = sets.filter(counts);
  const tw = targets?.length ? Math.max(...targets.map((t) => t.weight)) : null;
  const tiles: SetTile[] = done.map((s, i) => {
    const t = targets?.[i] ?? targets?.[targets.length - 1];
    const lowered = tw != null && kind !== 'bodyweight' && s.weight < tw;
    return { reps: s.reps, target: t ? t.reps : null, hit: t ? s.reps >= t.reps && !lowered : true, feel: setFeel(s.reps, t ? t.reps : null, lowered) };
  });
  if (!done.length || !targets?.length) return { feel: null, headline: 'No goal to compare with yet', tiles };

  // Lowered the weight below today's target (or took more help): more than you had today.
  if (kind !== 'bodyweight' && done.some((s) => s.weight < (tw as number))) {
    return { feel: 'much', headline: kind === 'assisted' ? 'You took more help than planned' : 'You went lighter than planned', tiles };
  }
  const lastTile = tiles[tiles.length - 1];
  const target = lastTile.target ?? lastTile.reps;
  const short = Math.max(...tiles.map((t) => (t.target == null ? 0 : t.target - t.reps)));
  const shortSets = tiles.map((t, i) => (!t.hit ? i + 1 : 0)).filter(Boolean);
  if (short >= 3) return { feel: 'much', headline: `${setsText(shortSets)} ${shortSets.length > 1 ? 'were' : 'was'} a lot today`, tiles };
  if (short >= 1) return { feel: 'pushed', headline: `${setsText(shortSets)} ${shortSets.length > 1 ? 'were' : 'was'} close`, tiles };
  if (lastTile.reps - target >= 2) return { feel: 'easy', headline: 'You beat your goal with reps to spare', tiles };
  return { feel: 'right', headline: 'You hit your goal on every set', tiles };
}
