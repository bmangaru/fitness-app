// What to try today for each exercise: double progression, adjusted by how the last sessions felt.
// Plain functions with no React Native imports, so they can be tested in Node.
import { counts, fmt, previousFor, startingSets } from './logic';
import { backFromLight, lightTargets, lightWeekFor, LIGHT_SESSIONS } from './plateau';
import type { LiveInfo } from '../modules/lift-rest';
import type { Data, Exercise, Feel, SetEntry, Settings, WeightKind, Workout } from './types';

export const DEFAULT_RANGE = { repMin: 8, repMax: 12, step: 5 };

/** The rep range presets in Edit exercise. */
export const PRESETS = [
  { id: 'heavy', name: 'Heavy', repMin: 6, repMax: 10, sub: 'Strength and size' },
  { id: 'standard', name: 'Standard', repMin: 8, repMax: 12, sub: 'Size, the usual pick' },
  { id: 'light', name: 'Light', repMin: 12, repMax: 15, sub: 'Small muscles, easy on joints' },
] as const;
export type PresetId = (typeof PRESETS)[number]['id'] | 'custom';

export const STEPS = [2.5, 5, 10];
export const REP_LIMITS = { min: 1, max: 30 };

/** 3+ weeks without an exercise starts "Getting back in". */
export const COMEBACK_GAP_DAYS = 21;
export const COMEBACK_SESSIONS = 4;
/** First session back: this share of the old weight. */
export const COMEBACK_SHARE = 0.8;
export const MAX_SETS = 5;

export const FEELS: { id: Feel; label: string; effect: string }[] = [
  { id: 'easy', label: 'Easy', effect: 'one weight step up (never two), or a set added if it was easy twice' },
  { id: 'right', label: 'Just right', effect: 'one more rep per set until the top of the range' },
  { id: 'pushed', label: 'All out', effect: 'same targets again' },
  { id: 'much', label: 'Too much', effect: 'same targets; if it’s too much twice in a row, a set comes off' },
];
export const feelLabel = (f: Feel) => FEELS.find((x) => x.id === f)?.label ?? 'Just right';

export function rangeOf(e?: Pick<Exercise, 'repMin' | 'repMax' | 'step'> | null) {
  const repMin = e?.repMin ?? DEFAULT_RANGE.repMin;
  const repMax = Math.max(repMin, e?.repMax ?? DEFAULT_RANGE.repMax);
  return { repMin, repMax, step: e?.step ?? DEFAULT_RANGE.step };
}

export function presetOf(e?: Pick<Exercise, 'repMin' | 'repMax'> | null): PresetId {
  const r = rangeOf(e);
  return PRESETS.find((p) => p.repMin === r.repMin && p.repMax === r.repMax)?.id ?? 'custom';
}

/** "8–12" */
export const rangeText = (e?: Pick<Exercise, 'repMin' | 'repMax'> | null) => {
  const r = rangeOf(e);
  return r.repMin === r.repMax ? `${r.repMin}` : `${r.repMin}–${r.repMax}`;
};

/** One past session of an exercise. */
export type Session = {
  at: number;
  sets: SetEntry[];
  feel: Feel;
  offDay: boolean;
  /** Skipped partway (a short session): the sets left undone never count as misses. */
  partial?: boolean;
  /** How many sets it had before the skip. */
  planned?: number;
};

const DAY = 86_400_000;

/** Sessions of an exercise, newest first (finished workouts only, past workouts you added included). */
export function sessionsOf(workouts: Workout[], exerciseId: string, beforeId?: string): Session[] {
  const out: Session[] = [];
  for (const w of workouts) {
    if (w.id === beforeId || w.finishedAt == null) continue;
    const ex = w.exercises.find((e) => e.exerciseId === exerciseId);
    const sets = ex?.sets.filter(counts) ?? [];
    if (!sets.length) continue;
    out.push({ at: w.startedAt, sets, feel: ex?.feel ?? 'right', offDay: !!w.offDay, ...(ex?.skip ? { partial: true, planned: ex.skip.planned } : {}) });
  }
  return out;
}

export type Comeback = { session: number; of: number };

/**
 * Which "Getting back in" session today is, or null. It starts on its own after 3+ weeks without
 * the exercise, or when you switch it on in Setup, and lasts 4 sessions of that exercise.
 */
export function comebackFor(sessions: Session[], settings: Pick<Settings, 'comebackSince'>, now = Date.now()): Comeback | null {
  if (!sessions.length) return null;
  let index: number | null = null;
  // Switched on in Setup: count the sessions since then.
  const since = settings.comebackSince;
  if (since != null) {
    const done = sessions.filter((s) => s.at >= since).length;
    if (done < COMEBACK_SESSIONS) index = done + 1;
  }
  // A 3-week gap: today, or between two past sessions.
  const gap = COMEBACK_GAP_DAYS * DAY;
  let auto: number | null = null;
  if (now - sessions[0].at >= gap) auto = 1;
  else
    for (let k = 0; k < sessions.length - 1 && k + 2 <= COMEBACK_SESSIONS; k++)
      if (sessions[k].at - sessions[k + 1].at >= gap) {
        auto = k + 2;
        break;
      }
  if (auto != null && (index == null || auto < index)) index = auto;
  return index == null ? null : { session: index, of: COMEBACK_SESSIONS };
}

export type PlanKind = 'first' | 'reps' | 'weight' | 'easy' | 'addSet' | 'hold' | 'dropSet' | 'comeback' | 'light';

export type Plan = {
  kind: PlanKind;
  /** One per set to try today. */
  targets: { weight: number; reps: number }[];
  /** What it's based on (last time's sets). */
  last: SetEntry[];
  /** The tip under the exercise name. */
  note: string;
  comeback: Comeback | null;
  /** Off day: the targets are last time's numbers, and `normal` is what it would have been. */
  offDay: boolean;
  normal?: { weight: number; reps: number }[];
  /** A lighter week chosen from the plateau coach: which session of it today is. */
  light?: { session: number; of: number } | null;
};

/** Heavier, or the same weight for more reps in all. */
function beats(a: Session, b: Session) {
  const wa = Math.max(...a.sets.map((s) => s.weight));
  const wb = Math.max(...b.sets.map((s) => s.weight));
  if (wa !== wb) return wa > wb;
  return a.sets.reduce((n, s) => n + s.reps, 0) > b.sets.reduce((n, s) => n + s.reps, 0);
}

const floorTo = (n: number, step: number) => Math.max(0, Math.floor(n / step + 1e-9) * step);

/** "All three", "Both", "All 4" */
function allOf(n: number) {
  return n === 1 ? 'That set' : n === 2 ? 'Both' : n === 3 ? 'All three' : `All ${n}`;
}

/** A Too much that counts: on a normal day, or on an off day when the normal day after it was hard too. */
const hard = (s?: Session) => !!s && (s.feel === 'much' || s.feel === 'pushed');

/**
 * Today's targets for an exercise. Double progression: same weight, one more rep on each set up to the
 * top of the range; when every set reaches the top, one weight step up and back to the bottom.
 * How the last session felt adjusts that, and one bad day never lowers the plan.
 */
export function planFor(exercise: Pick<Exercise, 'repMin' | 'repMax' | 'step' | 'kind'> | undefined, sessions: Session[], opts: { offDay?: boolean; comebackSince?: number | null; now?: number; lightSince?: number | null } = {}): Plan | null {
  const { repMin, repMax, step } = rangeOf(exercise);
  if (!sessions[0]) return null;
  // An off day that didn't beat the session before it is passed over, so it never lowers the plan.
  // So is a lighter-week session (the first two after it was chosen): the plan picks up from before it.
  const lightSince = opts.lightSince;
  const light = new Set(lightSince == null ? [] : sessions.filter((x) => x.at >= lightSince).slice(-LIGHT_SESSIONS));
  let li = 0;
  // A session skipped partway is passed over too: the sets you skipped never count against you.
  while (sessions[li + 1] && (sessions[li].partial || ((sessions[li].offDay || light.has(sessions[li])) && !beats(sessions[li], sessions[li + 1])))) li++;
  const last = sessions[li];
  const before = sessions[li + 1];
  const now = opts.now ?? Date.now();
  const comeback = comebackFor(sessions, { comebackSince: opts.comebackSince ?? null }, now);
  // Only a short session to go on: plan the sets it was meant to have, repeating the last one.
  const sets = last.partial && last.planned && last.planned > last.sets.length ? [...last.sets, ...Array.from({ length: last.planned - last.sets.length }, () => last.sets[last.sets.length - 1])] : last.sets;
  const weight = Math.max(...sets.map((s) => s.weight));
  const n = sets.length;
  const lastReps = sets.map((s) => s.reps);
  const same = (reps: number[], w = weight) => reps.map((r) => ({ weight: w, reps: r }));
  const clampR = (r: number) => Math.max(repMin, Math.min(repMax, r));

  let kind: PlanKind;
  let targets: { weight: number; reps: number }[];
  let note: string;
  const wk = exercise?.kind ?? 'weights';
  // Moving up: more weight, or for assisted, less help (never below none).
  const upW = wk === 'assisted' ? Math.min(0, weight + step) : weight + step;
  const lbs = (w: number) => (wk === 'assisted' ? (w === 0 ? 'no help' : `${fmt(-w)} lb of help`) : `${fmt(w)} lb`);
  const moveUp = wk === 'assisted' ? `down to ${lbs(upW)}` : `up to ${lbs(upW)}`;

  // How last time felt. On an off day, Too much and All out never lower or hold the plan by themselves.
  let feel: Feel = last.feel;
  if (last.offDay && (feel === 'much' || feel === 'pushed')) feel = 'right';
  const allTop = sets.every((s) => s.reps >= repMax);

  if (wk === 'bodyweight') {
    const b = bodyweightPlan(lastReps, feel, before, comeback, repMin, repMax, n);
    kind = b.kind;
    targets = b.reps.map((r) => ({ weight: 0, reps: r }));
    note = b.note;
  } else if (comeback?.session === 1) {
    kind = 'comeback';
    // Easier: less weight, or more help on an assisted machine.
    const w = wk === 'assisted' ? -Math.ceil((Math.max(-weight, step) * (1 / COMEBACK_SHARE)) / step - 1e-9) * step : floorTo(weight * COMEBACK_SHARE, step) || weight;
    targets = Array.from({ length: n }, () => ({ weight: w, reps: repMin }));
    note = `Easier today: ${lbs(w)} for ${repMin} each. Finish feeling like you had more left.`;
  } else if (feel === 'easy') {
    const easyTwice = before?.feel === 'easy' && !comeback;
    if (easyTwice && n < MAX_SETS) {
      kind = 'addSet';
      const up = lastReps.map((r) => clampR(Math.min(repMax, r + 1)));
      targets = [...same(up), { weight, reps: up[up.length - 1] }];
      note = `Easy twice in a row: one more set today, ${n + 1} in all.`;
    } else {
      kind = 'easy';
      targets = allTop ? Array.from({ length: n }, () => ({ weight: upW, reps: repMin })) : same(lastReps.map(clampR), upW);
      note = allTop ? `Last time was easy: ${moveUp}, start back at ${repMin}.` : `Last time was easy: ${moveUp}, same reps.`;
    }
  } else if (feel === 'pushed') {
    kind = 'hold';
    targets = same(lastReps);
    note = 'Last time was all out: same targets again.';
  } else if (feel === 'much') {
    if (hard(before) && n > 1) {
      kind = 'dropSet';
      targets = same(lastReps).slice(0, n - 1);
      note = `Too much two sessions in a row: one set less today, same ${wk === 'assisted' ? 'help' : 'weight'}.`;
    } else {
      kind = 'hold';
      targets = same(lastReps);
      note = 'Last time was too much: same targets. If it’s too much again, a set comes off.';
    }
  } else if (allTop) {
    kind = 'weight';
    targets = Array.from({ length: n }, () => ({ weight: upW, reps: repMin }));
    note = `You hit ${repMax} on every set last time: ${moveUp}, start back at ${repMin}.`;
  } else {
    kind = 'reps';
    const up = lastReps.map((r) => (r < repMin ? r + 1 : Math.min(repMax, r + 1)));
    targets = same(up);
    note = `Same ${wk === 'assisted' ? 'help' : 'weight'}, one more rep on each set. ${allOf(n)} at ${repMax} → ${lbs(upW)} next time.`;
  }

  if (comeback && comeback.session > 1 && wk !== 'bodyweight') note = `${note} ${wk === 'assisted' ? 'Help comes off' : 'Weight goes up'} one step at a time.`;

  if (opts.offDay && kind !== 'comeback') {
    return { kind, targets: same(lastReps), last: sets, note: 'Off day: match last time. Anything you beat still moves you up.', comeback, offDay: true, normal: targets };
  }
  return { kind, targets, last: sets, note, comeback, offDay: false };
}

/**
 * Bodyweight: reps only. A rep more on each set up to the top of the range, then one more set
 * (up to 5). Easy adds two reps. One bad day never takes reps away.
 */
function bodyweightPlan(last: number[], feel: Feel, before: Session | undefined, comeback: Comeback | null, repMin: number, repMax: number, n: number): { kind: PlanKind; reps: number[]; note: string } {
  const allTop = last.every((r) => r >= repMax);
  if (comeback?.session === 1) return { kind: 'comeback', reps: last.map(() => repMin), note: `Easier today: ${repMin} each. Finish feeling like you had more left.` };
  if (feel === 'pushed' || feel === 'much') {
    if (feel === 'much' && hard(before) && n > 1) return { kind: 'dropSet', reps: last.slice(0, n - 1), note: 'Too much two sessions in a row: one set less today.' };
    return { kind: 'hold', reps: last, note: feel === 'pushed' ? 'Last time was all out: same targets again.' : 'Last time was too much: same targets. If it’s too much again, a set comes off.' };
  }
  if (allTop) {
    if (n >= MAX_SETS) return { kind: 'hold', reps: last, note: `${allOf(n)} sets at ${repMax}: time for a harder version, or add weight.` };
    return { kind: 'addSet', reps: [...last, repMin], note: `You hit ${repMax} on every set: one more set today, ${n + 1} in all.` };
  }
  const add = feel === 'easy' ? 2 : 1;
  return {
    kind: 'reps',
    reps: last.map((r) => Math.min(repMax, r + add)),
    note: `${feel === 'easy' ? 'Last time was easy: two more reps' : 'One more rep'} on each set. ${allOf(n)} at ${repMax} → one more set next time.`,
  };
}

/** The sets to start with: today's targets as unticked sets, or null when there's no plan. */
export function setsFromPlan(plan: Plan | null): SetEntry[] | null {
  if (!plan) return null;
  return plan.targets.map((t) => ({ weight: t.weight, reps: t.reps, done: false }));
}

/**
 * Off day switched on or off mid-workout: sets you haven't ticked and haven't changed move to the
 * new targets. Ticked sets and ones you typed in are left alone.
 */
export function retarget(sets: SetEntry[], from: { weight: number; reps: number }[], to: { weight: number; reps: number }[]): SetEntry[] {
  const out = sets.map((s, i) => {
    const f = from[i];
    const t = to[i];
    if (s.done || !f || !t || s.weight !== f.weight || s.reps !== f.reps) return s;
    return { ...s, weight: t.weight, reps: t.reps };
  });
  // A set the new plan adds (or drops), only when nothing in it was touched.
  if (to.length > out.length && out.length === from.length) for (let i = out.length; i < to.length; i++) out.push({ weight: to[i].weight, reps: to[i].reps, done: false });
  if (to.length < out.length && out.length === from.length) {
    const extra = out[out.length - 1];
    const f = from[out.length - 1];
    if (extra && f && !extra.done && extra.weight === f.weight && extra.reps === f.reps) out.pop();
  }
  return out;
}

/** "Next time" line for the workload sheet, from what you just did and the answer. */
export function nextTimeText(exercise: Pick<Exercise, 'repMin' | 'repMax' | 'step' | 'kind' | 'coach'> | undefined, today: SetEntry[], feel: Feel, earlier: Session[], offDay = false) {
  const plan = nextPlan(exercise, today, feel, earlier, offDay);
  if (!plan) return '';
  const w = Math.max(...plan.targets.map((t) => t.weight));
  const reps = plan.targets.map((t) => t.reps);
  const allSame = reps.every((r) => r === reps[0]);
  const setsLine = plan.targets.length === today.filter(counts).length ? `Same ${plan.targets.length} sets.` : `${plan.targets.length} sets.`;
  const aim = `aim for ${allSame ? `${reps[0]} on every set` : reps.join(', ')}`;
  const k = exercise?.kind ?? 'weights';
  if (k === 'bodyweight') return `${aim[0].toUpperCase()}${aim.slice(1)}. ${setsLine}`;
  if (k === 'assisted') return `${w === 0 ? 'No help' : `${fmt(-w)} lb of help`}, ${aim}. ${setsLine}`;
  return `${fmt(w)} lb, ${aim}. ${setsLine}`;
}

/** Ticked the last set of a lift: time to ask how it went. */
export function exerciseDone(sets: SetEntry[]) {
  return sets.length > 0 && sets.every((s) => s.done);
}

/** Today's plan for one exercise in a workout (null for cardio, or with no history). */
export function planIn(data: Pick<Data, 'workouts' | 'exercises' | 'settings'>, exerciseId: string, offDay = false, beforeId?: string, now = Date.now()) {
  const ex = data.exercises.find((e) => e.id === exerciseId);
  if (!ex || ex.muscle === 'cardio') return null;
  return withLight(ex, sessionsOf(data.workouts, exerciseId, beforeId), { offDay, comebackSince: data.settings.comebackSince ?? null, now });
}

/**
 * The plan, with the plateau coach's lighter week on top: during it, fewer sets and a bit less
 * weight; right after it, the normal plan from before it, aiming past your old best.
 */
export function withLight(ex: Pick<Exercise, 'repMin' | 'repMax' | 'step' | 'kind' | 'coach'> | undefined, sessions: Session[], opts: { offDay?: boolean; comebackSince?: number | null; now?: number }) {
  const coach = ex?.coach;
  const plan = planFor(ex, sessions, { ...opts, lightSince: coach?.choice === 'light' ? coach.at : null });
  if (!plan) return plan;
  const lw = lightWeekFor(sessions, coach);
  if (lw && !plan.offDay && plan.kind !== 'comeback') {
    return {
      ...plan,
      kind: 'light' as const,
      targets: lightTargets(ex, plan.targets),
      note: `Lighter week · ${lw.session} of ${lw.of}. Fewer sets, a bit lighter. Stop with 2–3 reps left.`,
      light: lw,
    };
  }
  if (backFromLight(sessions, coach) && !plan.offDay) return { ...plan, note: `Back from your lighter week: aim past your old best. ${plan.note}` };
  return plan;
}

/** Next time's plan, from what you did today and how it felt (lighter week included). */
function nextPlan(exercise: Pick<Exercise, 'repMin' | 'repMax' | 'step' | 'kind' | 'coach'> | undefined, today: SetEntry[], feel: Feel, earlier: Session[], offDay: boolean) {
  const now = Date.now();
  return withLight(exercise, [{ at: now, sets: today.filter(counts), feel, offDay }, ...earlier], { now });
}

/** The sets an exercise starts with: today's targets, or last time's numbers (cardio, no plan). */
export function firstSets(data: Pick<Data, 'workouts' | 'exercises' | 'settings'>, exerciseId: string, offDay = false): SetEntry[] {
  return setsFromPlan(planIn(data, exerciseId, offDay)) ?? startingSets(previousFor(data.workouts, exerciseId), data.exercises.find((e) => e.id === exerciseId)?.muscle === 'cardio');
}

/** "110 × 12", "110 × 12, 11, 11" or "115 × 8 · 4 sets": next time's targets in a few words. */
export function shortNext(exercise: Pick<Exercise, 'repMin' | 'repMax' | 'step' | 'kind' | 'coach'> | undefined, today: SetEntry[], feel: Feel, earlier: Session[], offDay = false) {
  const done = today.filter(counts);
  const plan = nextPlan(exercise, today, feel, earlier, offDay);
  if (!plan) return '';
  const w = Math.max(...plan.targets.map((t) => t.weight));
  const reps = plan.targets.map((t) => t.reps);
  const r = reps.every((x) => x === reps[0]) ? `${reps[0]}` : reps.join(', ');
  const k = exercise?.kind ?? 'weights';
  const text = k === 'bodyweight' ? `${r} reps` : k === 'assisted' ? `${fmt(-w)} help × ${r}` : `${fmt(w)} × ${r}`;
  return plan.targets.length !== done.length ? `${text} · ${plan.targets.length} sets` : text;
}

/** "110 × 10", "12 reps" (bodyweight) or "35 help × 6" (assisted). */
export function setText(s: Pick<SetEntry, 'weight' | 'reps'>, kind: WeightKind = 'weights') {
  if (kind === 'bodyweight' || (kind === 'weights' && s.weight === 0)) return `${s.reps} reps`;
  if (kind === 'assisted' || s.weight < 0) return s.weight === 0 ? `${s.reps} reps, no help` : `${fmt(-s.weight)} help × ${s.reps}`;
  return `${fmt(s.weight)} × ${s.reps}`;
}

const target = (s: SetEntry | undefined, kind: WeightKind) => (s && s.reps > 0 ? setText(s, kind) : '');

/**
 * The Lock Screen card after a ticked set: what's next and today's target for it, what to show
 * when rest is over, and (after an exercise's last set) the "How was it?" question.
 */
export function restInfo(
  w: Workout,
  ei: number,
  si: number,
  o: {
    nameOf: (id: string) => string;
    previousOf: (id: string) => SetEntry[];
    isCardio: (id: string) => boolean;
    /** How each exercise's weight works (bodyweight, assisted); default weights. */
    kindOf?: (id: string) => WeightKind;
    totalSec: number;
    /** The four "next time" lines, when this was the last set and it should ask. */
    lines?: Record<Feel, string> & { suggest?: Feel | '' };
  },
): LiveInfo & { body: string } {
  const ex = w.exercises[ei];
  const name = o.nameOf(ex.exerciseId);
  const rested = clockShort(o.totalSec);
  const kindOf = (id: string) => o.kindOf?.(id) ?? 'weights';
  const lastOf = (id: string, setIndex: number) => {
    const prev = o.previousOf(id);
    if (!prev.length) return 'first time';
    const p = prev[Math.min(setIndex, prev.length - 1)];
    return (p.seconds ?? 0) > 0 ? '' : `last time ${setText(p, kindOf(id))}`;
  };
  const ask = o.lines && exerciseDone(ex.sets) && !ex.feel ? name : '';
  const base = { ask, askId: ask ? `${w.id}:${ei}` : '', answer: '' as const, lines: o.lines ?? { easy: '', right: '', pushed: '', much: '' } };

  const next = ex.sets.findIndex((s, j) => j > si && !s.done);
  if (next >= 0) {
    const t = target(ex.sets[next], kindOf(ex.exerciseId));
    return {
      ...base,
      title: name,
      subtitle: `Set ${next + 1} next${t ? ` · try ${t}` : ''}`,
      overTitle: `Time for set ${next + 1}`,
      overSub: `${name} · rested ${rested}`,
      target: t,
      last: lastOf(ex.exerciseId, next),
      body: `${name} · Set ${next + 1} is up${t ? ` · try ${t}` : ''}`,
    };
  }
  const after = w.exercises.findIndex((e, j) => j > ei && e.sets.some((s) => !s.done));
  if (after >= 0) {
    const other = w.exercises[after];
    const n = o.nameOf(other.exerciseId);
    const first = other.sets.findIndex((s) => !s.done);
    const t = o.isCardio(other.exerciseId) ? '' : target(other.sets[first], kindOf(other.exerciseId));
    return {
      ...base,
      title: `Next: ${n}`,
      subtitle: t ? `Try ${t} on set 1` : `${name} done`,
      overTitle: `Time for ${n}`,
      overSub: `${name} done · rested ${rested}`,
      target: t,
      last: t ? lastOf(other.exerciseId, first) : '',
      body: `Next up: ${n}${t ? ` · try ${t}` : ''}`,
    };
  }
  return { ...base, title: name, subtitle: 'Last set done', overTitle: 'Last set done', overSub: 'Finish when you’re ready', target: '', last: '', body: 'Last set done. Finish when you’re ready.' };
}

/** 90 → "1:30" */
function clockShort(sec: number) {
  return `${Math.floor(sec / 60)}:${String(Math.max(0, Math.round(sec % 60))).padStart(2, '0')}`;
}
