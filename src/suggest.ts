// "How was it?": which face fits your sets best, so you have a starting point. You still choose.
// Plain functions, tested in Node.
//
// The faces stand for reps in reserve (RIR; Zourdos et al. 2016; Helms et al. 2016): how many more
// reps you could have done. Lift suggests one from the AVERAGE of your sets against their goals:
// 2+ over on average → Easy, on goal → Just right, 1–2 short → All out, 3+ short (or a lighter
// weight than planned) → Too much. Each set is also coloured on its own in the (i) table.
//
// Two patterns get a tip, both about keeping sets steady:
// - Slow start: set 1 well short, then every later set on goal. A warm-up set usually fixes it.
// - Big drop: reps fall a lot from the first set to the last. Rest-interval studies show reps fall
//   across sets with short rest (e.g. Senna et al. 2009; Willardson 2006 review), so: rest longer,
//   or leave a rep or two in reserve on set 1.
import { counts } from './logic';
import type { Feel, SetEntry, WeightKind } from './types';

export type SetTile = { reps: number; target: number | null; hit: boolean; /** The face this one set earned. */ feel: Feel };

export type Suggestion = {
  /** The face Lift suggests, or null when there's nothing to go on (first time). */
  feel: Feel | null;
  /** The info sheet's headline: "You hit your goal on every set", "Sets 2 and 3 were close". */
  headline: string;
  /** Why this face: "On average you were 1 rep short per set, so Lift suggests All out." */
  why: string;
  /** A tip for a slow start or a big drop, or null. */
  tip: string | null;
  /** One row per done set: goal, what you did, and the face that set earned. */
  tiles: SetTile[];
};

const LABEL: Record<Feel, string> = { easy: 'Easy', right: 'Just right', pushed: 'All out', much: 'Too much' };

/** Average reps over (negative) or short (positive) per set, rounded to a whole rep. */
export function averageShort(tiles: Pick<SetTile, 'reps' | 'target'>[]) {
  const withGoal = tiles.filter((t) => t.target != null);
  if (!withGoal.length) return 0;
  const mean = withGoal.reduce((n, t) => n + ((t.target as number) - t.reps), 0) / withGoal.length;
  // Round half away from zero, so 0.5 short counts as 1 and 0.5 over counts as 1 over.
  return Math.sign(mean) * Math.round(Math.abs(mean));
}

/** Which face an average fits: the same scale as a single set. */
export function feelForShort(short: number): Feel {
  return short <= -2 ? 'easy' : short <= 0 ? 'right' : short <= 2 ? 'pushed' : 'much';
}

/** Slow start: set 1 two or more short, then every later set on goal. */
export function slowStart(tiles: Pick<SetTile, 'reps' | 'target'>[]) {
  if (tiles.length < 2 || tiles[0].target == null) return false;
  return tiles[0].target - tiles[0].reps >= 2 && tiles.slice(1).every((t) => t.target == null || t.reps >= t.target);
}

/** Big drop: the last set is 4 or more reps below the first. */
export function bigDrop(tiles: Pick<SetTile, 'reps'>[]) {
  return tiles.length >= 2 && tiles[0].reps - tiles[tiles.length - 1].reps >= 4;
}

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
  if (!done.length || !targets?.length) return { feel: null, headline: 'No goal to compare with yet', why: 'Go by how many more reps you could have done.', tip: null, tiles };

  // Lowered the weight below today's target (or took more help): more than you had today.
  if (kind !== 'bodyweight' && done.some((s) => s.weight < (tw as number))) {
    return {
      feel: 'much',
      headline: kind === 'assisted' ? 'You took more help than planned' : 'You went lighter than planned',
      why: `${kind === 'assisted' ? 'More help' : 'A lighter weight'} than today’s target, so Lift suggests Too much.`,
      tip: null,
      tiles,
    };
  }

  const short = averageShort(tiles);
  const feel = feelForShort(short);
  const why =
    short > 0
      ? `On average you were ${short} rep${short === 1 ? '' : 's'} short per set, so Lift suggests ${LABEL[feel]}.`
      : short < 0
        ? `On average you beat your goal by ${-short} rep${short === -1 ? '' : 's'} per set, so Lift suggests ${LABEL[feel]}.`
        : `On average you hit your goal, so Lift suggests ${LABEL[feel]}.`;
  const shortSets = tiles.map((t, i) => (!t.hit ? i + 1 : 0)).filter(Boolean);

  if (slowStart(tiles)) {
    return { feel, headline: 'Set 1 was short, then you hit your goal', why, tip: 'Do a warm-up set first. Your first set should be your best, with reps easing off as you tire.', tiles };
  }
  if (bigDrop(tiles)) {
    return {
      feel,
      headline: `Your reps dropped a lot by set ${tiles.length}`,
      why,
      tip: `Your reps dropped a lot by set ${tiles.length}. Rest 2–3 minutes between sets, or stop set 1 with a rep or two left in reserve.`,
      tiles,
    };
  }
  let headline: string;
  if (!shortSets.length) headline = feel === 'easy' ? 'You beat your goal with reps to spare' : 'You hit your goal on every set';
  else if (feel === 'much') headline = `${setsText(shortSets)} ${shortSets.length > 1 ? 'were' : 'was'} a lot today`;
  else if (feel === 'right') headline = `Close to your goal on every set`;
  else headline = `${setsText(shortSets)} ${shortSets.length > 1 ? 'were' : 'was'} close`;
  return { feel, headline, why, tip: null, tiles };
}
