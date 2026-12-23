// progress.ts — the weekly goal and streak, personal records, medals and monthly medals.
// Ported from Pen Parentis's writingLogic / medals / monthMedals, made weekly for lifting.
// Plain functions with no React Native imports, so they're unit-tested in Node.
//
// Everything is worked out from saved workouts, never kept as separate counts: deleting a
// mistaken workout rolls progress back, and editing one never counts it twice.

import { counts, est1RM, paceOf, setVolume } from './logic';
import { MUSCLES } from './library';
import type { Exercise, MedalRecord, Muscle, Settings, SetEntry, Workout } from './types';

const DAY = 86400000;

// ---------------- Days and weeks (local time; weeks run Sunday to Saturday) ----------------

export const dayKey = (ms: number) => {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Midnight that starts the Sunday of ms's week. */
export function weekStartMs(ms: number) {
  const d = new Date(ms);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() - d.getDay()).getTime();
}
export const weekKey = (ms: number) => dayKey(weekStartMs(ms));
/** Sunday of the week before / after, as ms. */
const shiftWeek = (weekMs: number, by: number) => {
  const d = new Date(weekMs);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7 * by).getTime();
};

const finished = (ws: Workout[]) => ws.filter((w) => w.finishedAt != null);

/** The goal a week was judged by: the latest change made on or before it, else the current goal. */
export function goalForWeek(settings: Pick<Settings, 'weeklyGoal' | 'goalHistory'>, wk: string) {
  let goal = settings.weeklyGoal;
  const history = [...(settings.goalHistory ?? [])].sort((a, b) => a.week.localeCompare(b.week));
  for (const h of history) if (h.week <= wk) goal = h.goal;
  return Math.max(1, goal);
}

/** Changing the goal: this week and later use the new one, past weeks keep theirs. */
export function setWeeklyGoal(settings: Settings, goal: number, now = Date.now()): Settings {
  const wk = weekKey(now);
  const history = [...(settings.goalHistory ?? [])];
  // The first change also remembers the old goal for the weeks before it.
  if (!history.length) history.push({ week: '0000-00-00', goal: settings.weeklyGoal });
  const kept = history.filter((h) => h.week !== wk);
  kept.push({ week: wk, goal });
  return { ...settings, weeklyGoal: goal, goalHistory: kept };
}

export function workoutsByWeek(ws: Workout[]) {
  const map = new Map<string, number>();
  for (const w of finished(ws)) {
    const k = weekKey(w.startedAt);
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return map;
}

/** This week's ring: done of goal. pct can pass 100 ("1.3×"). */
export function weekRing(ws: Workout[], settings: Pick<Settings, 'weeklyGoal' | 'goalHistory'>, now = Date.now()) {
  const wk = weekKey(now);
  const done = workoutsByWeek(ws).get(wk) ?? 0;
  const goal = goalForWeek(settings, wk);
  const pct = Math.round((done / goal) * 100);
  const daysLeft = 7 - new Date(now).getDay(); // today counts
  return { done, goal, pct, closed: done >= goal, left: Math.max(0, goal - done), daysLeft, times: done / goal };
}

/**
 * Weekly streak: weeks in a row that met their goal. This week doesn't break the streak until
 * it's over: if it isn't met yet, the streak counts through last week.
 */
export function weekStreak(ws: Workout[], settings: Pick<Settings, 'weeklyGoal' | 'goalHistory'>, now = Date.now()) {
  const byWeek = workoutsByWeek(ws);
  const met = (ms: number) => (byWeek.get(dayKey(ms)) ?? 0) >= goalForWeek(settings, dayKey(ms));
  const thisWeek = weekStartMs(now);
  let current = 0;
  let wk = met(thisWeek) ? thisWeek : shiftWeek(thisWeek, -1);
  while (met(wk)) {
    current += 1;
    wk = shiftWeek(wk, -1);
  }
  // Longest ever, kept after it ends.
  let longest = 0;
  const all = finished(ws);
  if (all.length) {
    const first = weekStartMs(Math.min(...all.map((w) => w.startedAt)));
    let run = 0;
    for (let w = first; w <= thisWeek; w = shiftWeek(w, 1)) {
      if (met(w)) longest = Math.max(longest, ++run);
      else if (w !== thisWeek) run = 0;
    }
  }
  return { current, longest: Math.max(longest, current), thisWeekMet: met(thisWeek) };
}

// ---------------- Personal records ----------------

export type Best = {
  heaviest: number;
  best1RM: number;
  bestVolume: number;
  /** Cardio: longest distance in one round, and fastest pace (seconds a mile; 0 = none yet). */
  bestMiles: number;
  bestPace: number;
  /** Bodyweight (weight 0): most reps in one set. */
  bestReps: number;
  logged: boolean;
};

/** Your bests for an exercise from finished workouts you logged live (added ones don't count). */
export function bestsFor(ws: Workout[], exerciseId: string, excludeId?: string, before = Infinity): Best {
  // Heaviest and 1RM start below zero so assisted sets (negative: the help) can set records too.
  const b: Best = { heaviest: -Infinity, best1RM: -Infinity, bestVolume: 0, bestMiles: 0, bestPace: 0, bestReps: 0, logged: false };
  for (const w of ws) {
    if (w.id === excludeId || w.finishedAt == null || w.manual || w.startedAt >= before) continue;
    for (const ex of w.exercises) {
      if (ex.exerciseId !== exerciseId) continue;
      let vol = 0;
      for (const s of ex.sets) {
        if (!counts(s)) continue;
        b.logged = true;
        b.bestMiles = Math.max(b.bestMiles, s.miles ?? 0);
        const pace = paceOf(s);
        if (pace && (!b.bestPace || pace < b.bestPace)) b.bestPace = pace;
        b.heaviest = Math.max(b.heaviest, s.weight);
        b.best1RM = Math.max(b.best1RM, est1RM(s));
        if (s.weight === 0) b.bestReps = Math.max(b.bestReps, s.reps);
        vol += setVolume(s);
      }
      b.bestVolume = Math.max(b.bestVolume, vol);
    }
  }
  if (!b.logged) {
    b.heaviest = 0;
    b.best1RM = 0;
  }
  return b;
}

/** Does this ticked set beat your best? Only once you have history for the exercise. */
export function setIsPR(s: SetEntry, best: Best) {
  if (!counts(s) || !best.logged) return false;
  if ((s.seconds ?? 0) > 0) return cardioPR(s, best) != null;
  // Bodyweight: more reps than ever.
  if (s.weight === 0 && best.heaviest <= 0) return best.bestReps > 0 && s.reps > best.bestReps;
  return s.weight > best.heaviest || est1RM(s) > best.best1RM;
}

/** Which cardio record a round beats, if any: a longer distance, or a faster pace. */
export function cardioPR(s: SetEntry, best: Best): 'distance' | 'pace' | null {
  if (!best.logged) return null;
  if ((s.miles ?? 0) > best.bestMiles && best.bestMiles > 0) return 'distance';
  const pace = paceOf(s);
  if (pace && best.bestPace && pace < best.bestPace) return 'pace';
  return null;
}

export type PR = { exerciseId: string; kind: 'weight' | '1rm' | 'volume' | 'reps' | 'distance' | 'pace'; set?: SetEntry; value: number };

/** The records a workout set, at most one line per exercise (the biggest news first). */
export function workoutPRs(w: Workout, ws: Workout[]): PR[] {
  if (w.manual) return [];
  const out: PR[] = [];
  for (const ex of w.exercises) {
    const best = bestsFor(ws, ex.exerciseId, w.id, w.startedAt);
    if (!best.logged) continue;
    const sets = ex.sets.filter(counts);
    if (!sets.length) continue;
    if (sets.some((s) => (s.seconds ?? 0) > 0)) {
      // Cardio: the longest round, else the fastest.
      const far = sets.reduce((a, b) => ((b.miles ?? 0) > (a.miles ?? 0) ? b : a));
      const quick = sets.filter((s) => paceOf(s)).sort((a, b) => (paceOf(a) as number) - (paceOf(b) as number))[0];
      if (best.bestMiles > 0 && (far.miles ?? 0) > best.bestMiles) out.push({ exerciseId: ex.exerciseId, kind: 'distance', set: far, value: far.miles as number });
      else if (quick && best.bestPace && (paceOf(quick) as number) < best.bestPace) out.push({ exerciseId: ex.exerciseId, kind: 'pace', set: quick, value: paceOf(quick) as number });
      continue;
    }
    const top = sets.reduce((a, b) => (est1RM(b) > est1RM(a) ? b : a));
    const heavy = sets.reduce((a, b) => (b.weight > a.weight ? b : a));
    const vol = sets.reduce((n, s) => n + setVolume(s), 0);
    if (heavy.weight === 0 && best.heaviest <= 0) {
      const most = sets.reduce((a, b) => (b.reps > a.reps ? b : a));
      if (best.bestReps > 0 && most.reps > best.bestReps) out.push({ exerciseId: ex.exerciseId, kind: 'reps', set: most, value: most.reps });
      continue;
    }
    if (heavy.weight > best.heaviest) out.push({ exerciseId: ex.exerciseId, kind: 'weight', set: heavy, value: heavy.weight });
    else if (est1RM(top) > best.best1RM) out.push({ exerciseId: ex.exerciseId, kind: '1rm', set: top, value: est1RM(top) });
    else if (vol > best.bestVolume) out.push({ exerciseId: ex.exerciseId, kind: 'volume', value: vol });
  }
  return out;
}

// ---------------- Medals ----------------

export const TIERS = ['bronze', 'silver', 'gold', 'diamond'] as const;
export type Tier = (typeof TIERS)[number];
export const TIER_LABEL: Record<Tier, string> = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold', diamond: 'Diamond' };

export type MedalDef = {
  id: string;
  name: string;
  icon: string;
  unit: string;
  unitOne?: string;
  desc: string;
  tiers: number[];
  isTime?: boolean;
  monthly?: boolean;
  glyph?: string;
  when?: string;
};

const HOUR = 3600;

export const MEDALS: MedalDef[] = [
  { id: 'workouts', name: 'Regular', icon: 'barbell-outline', unit: 'workouts', unitOne: 'workout', desc: 'Every workout you finish, including ones you add afterwards.', tiers: [5, 25, 100, 300] },
  { id: 'volume', name: 'Heavy Lifter', icon: 'trending-up-outline', unit: 'lb lifted', desc: 'Total weight moved: weight × reps, every set you’ve done.', tiers: [10000, 100000, 1000000, 3000000] },
  { id: 'time', name: 'Iron Hours', icon: 'time-outline', unit: 'time', isTime: true, desc: 'Total time training, from Start to Finish.', tiers: [5 * HOUR, 25 * HOUR, 100 * HOUR, 250 * HOUR] },
  { id: 'streak', name: 'Consistent', icon: 'flame-outline', unit: 'weeks in a row', unitOne: 'week in a row', desc: 'Your longest run of weeks that met your weekly goal. Your best is kept, even after it ends.', tiers: [2, 4, 12, 52] },
  { id: 'prs', name: 'Record Setter', icon: 'trophy-outline', unit: 'personal records', unitOne: 'personal record', desc: 'Every time you beat your best weight, estimated 1RM or volume on an exercise. Workouts you add afterwards can’t set records.', tiers: [1, 10, 50, 200] },
];

export type MedalStats = Record<string, number>;

export function medalStats(ws: Workout[], settings: Pick<Settings, 'weeklyGoal' | 'goalHistory'>, now = Date.now()): MedalStats {
  const done = finished(ws);
  let volume = 0;
  let seconds = 0;
  let prs = 0;
  for (const w of done) {
    for (const ex of w.exercises) for (const s of ex.sets) if (counts(s)) volume += setVolume(s);
    seconds += Math.max(0, Math.round(((w.finishedAt as number) - w.startedAt) / 1000));
    prs += workoutPRs(w, done).length;
  }
  return { workouts: done.length, volume, time: seconds, streak: weekStreak(ws, settings, now).longest, prs };
}

export function formatAmount(m: Pick<MedalDef, 'isTime'>, n: number) {
  if (m.isTime) {
    const h = Math.floor(n / HOUR);
    const min = Math.round((n % HOUR) / 60);
    if (!h) return `${min} min`;
    return min ? `${h} hr ${min} min` : `${h} hr`;
  }
  return Math.round(n).toLocaleString('en-US');
}

/** "300 workouts", "1 workout", "25 hr". */
export function amountText(m: MedalDef, n: number) {
  if (m.isTime) return formatAmount(m, n);
  return `${formatAmount(m, n)} ${n === 1 && m.unitOne ? m.unitOne : m.unit}`;
}

export type MedalProgress = MedalDef & {
  value: number;
  tierIndex: number;
  tier: Tier | null;
  nextTier: Tier | null;
  next: number | null;
  pct: number;
  toGo: number;
  maxed: boolean;
  progressText: string;
  toGoText: string;
};

/** tierIndex: -1 none yet, 0 bronze … 3 diamond. */
export function medalProgress(m: MedalDef, value: number): MedalProgress {
  let tierIndex = -1;
  m.tiers.forEach((t, i) => {
    if (value >= t) tierIndex = i;
  });
  const maxed = tierIndex === TIERS.length - 1;
  const next = maxed ? null : m.tiers[tierIndex + 1];
  const pct = maxed ? 100 : Math.max(0, Math.min(100, Math.floor((value / (next as number)) * 100)));
  const toGo = maxed ? 0 : (next as number) - value;
  const progressText = maxed
    ? `${amountText(m, value)} · all tiers`
    : m.isTime
      ? `${formatAmount(m, value)} / ${formatAmount(m, next as number)}`
      : `${formatAmount(m, value)} / ${formatAmount(m, next as number)} ${m.unit}`;
  const toGoText = maxed ? 'Every tier earned' : `${amountText(m, toGo)} to go`;
  return { ...m, value, tierIndex, tier: tierIndex >= 0 ? TIERS[tierIndex] : null, nextTier: maxed ? null : TIERS[tierIndex + 1], next, pct, toGo, maxed, progressText, toGoText };
}

export function allMedalProgress(ws: Workout[], settings: Pick<Settings, 'weeklyGoal' | 'goalHistory'>, now = Date.now()) {
  const stats = medalStats(ws, settings, now);
  return [...MEDALS.map((m) => medalProgress(m, stats[m.id])), monthProgress(ws, monthKeyOf(now))];
}

export function tierCounts(list: MedalProgress[]) {
  const c = { bronze: 0, silver: 0, gold: 0, diamond: 0, total: 0 };
  for (const p of list) {
    for (let i = 0; i <= p.tierIndex; i++) c[TIERS[i]] += 1;
    c.total += p.tierIndex + 1;
  }
  return c;
}

export type Earned = MedalProgress & { earnedTier: Tier; earnedTierIndex: number; threshold: number };

/**
 * Compares what's earned now with what was recorded before, so new tiers are celebrated once.
 * If a workout is deleted and a tier is lost, the record steps back too, so earning it again
 * celebrates again.
 */
export function diffMedals(list: MedalProgress[], record: MedalRecord, nowIso = new Date().toISOString()) {
  const next: MedalRecord = { ...(record || {}) };
  const newlyEarned: Earned[] = [];
  let changed = false;
  for (const p of list) {
    const prev = next[p.id] || { tierIndex: -1, dates: [] };
    if (p.tierIndex < prev.tierIndex) {
      next[p.id] = { tierIndex: p.tierIndex, dates: prev.dates.slice(0, p.tierIndex + 1) };
      changed = true;
      continue;
    }
    if (p.tierIndex > prev.tierIndex) {
      changed = true;
      const dates = [...prev.dates];
      for (let i = prev.tierIndex + 1; i <= p.tierIndex; i++) {
        dates[i] = nowIso;
        newlyEarned.push({ ...p, earnedTier: TIERS[i], earnedTierIndex: i, threshold: p.tiers[i] });
      }
      next[p.id] = { tierIndex: p.tierIndex, dates };
    }
  }
  return { record: next, newlyEarned: celebrationOrder(newlyEarned), changed };
}

/** This month's medal first, then each medal's tiers smallest first. */
export function celebrationOrder(list: Earned[]) {
  const groups: { id: string; monthly: boolean; items: Earned[] }[] = [];
  for (const m of list) {
    let g = groups.find((x) => x.id === m.id);
    if (!g) groups.push((g = { id: m.id, monthly: !!m.monthly, items: [] }));
    g.items.push(m);
  }
  groups.sort((a, b) => Number(b.monthly) - Number(a.monthly));
  return groups.flatMap((g) => g.items.sort((a, b) => a.earnedTierIndex - b.earnedTierIndex));
}

// ---------------- "Next medals" on the Finish summary ----------------

export type SummaryRow = {
  id: string;
  before: MedalProgress;
  after: MedalProgress;
  added: number;
  unlocked: boolean;
  /** Bar against the tier being worked towards: now = before (tier colour), add = this workout (green). */
  bar: { now: number; add: number };
};

export function summaryRow(before: MedalProgress, after: MedalProgress): SummaryRow {
  const unlocked = after.tierIndex > before.tierIndex;
  let bar;
  if (before.maxed) bar = { now: 100, add: 0 };
  else {
    const now = Math.min(100, (before.value / (before.next as number)) * 100);
    bar = { now, add: Math.max(0, Math.min(100, (after.value / (before.next as number)) * 100) - now) };
  }
  return { id: before.id, before, after, added: after.value - before.value, unlocked, bar };
}

/**
 * The medals this workout moved, closest first: ones it took past a tier, then the highest %.
 * Medals it couldn't move (the streak in a week that already counted) are left out.
 */
export function nextMedals(before: MedalProgress[], after: MedalProgress[], n = 3) {
  const rows = after.map((a) => summaryRow(before.find((b) => b.id === a.id) ?? a, a));
  const unlocked = rows.filter((r) => r.unlocked).sort((x, y) => y.after.tierIndex - x.after.tierIndex);
  const moved = rows.filter((r) => !r.unlocked && !r.after.maxed && r.added > 0).sort((x, y) => y.after.pct - x.after.pct);
  const open = rows.filter((r) => !r.unlocked && !r.after.maxed).sort((x, y) => y.after.pct - x.after.pct);
  return [...unlocked, ...(moved.length || unlocked.length ? moved : open)].slice(0, n);
}

/** Every medal, before → after (Finish summary "See all"). */
export function allRows(before: MedalProgress[], after: MedalProgress[]) {
  return after.map((a) => summaryRow(before.find((b) => b.id === a.id) ?? a, a));
}

// ---------------- Tier colours (from Pen Parentis) ----------------

export const TIER_BAR: Record<Tier | 'none', string> = { none: '#8FA3D6', bronze: '#B87A45', silver: '#9AA3B5', gold: '#E0AE45', diamond: '#8A7CF0' };
export const ADDED_BAR = '#2E9E6A';
export const tierBarColor = (t: Tier | null) => TIER_BAR[t ?? 'none'];

// ---------------- Monthly medals ----------------

export const MONTH_TIERS = [4, 8, 12, 16];
export const FIRST_YEAR = 2026;

// Five names a month, one a year in turn (2026 the first, 2027 the second…).
export const MONTH_NAMES = [
  ['Cold Start', 'Fresh Plates', 'New Year Iron', 'Frost Reps', 'First Lift'], // January
  ['Iron Heart', 'Short Days', 'Steady Grip', 'Winter Grind', 'Chalk Hands'], // February
  ['Spring Legs', 'Thaw Line', 'March On', 'Green Lift', 'Wind Sprint'], // March
  ['Rain Reps', 'Fresh Air', 'Bloom Sets', 'April Push', 'Open Window'], // April
  ['Long Light', 'Warm Up', 'May Day Lift', 'Garden Grind', 'Blossom Bench'], // May
  ['Summer Start', 'Sun Sets', 'June Pump', 'Solstice', 'Bright Mornings'], // June
  ['Summer Miles', 'Heat Wave', 'Firework Sets', 'Long Days', 'Midsummer Iron'], // July
  ['Dog Days', 'Golden Hour', 'Late Summer', 'Last Swims', 'August Grind'], // August
  ['Back to It', 'First Bell', 'Harvest Sets', 'Crisp Air', 'New Routine'], // September
  ['Leaf Fall', 'Cider Reps', 'Pumpkin Pump', 'October Iron', 'Lantern Light'], // October
  ['First Frost', 'Warm Sleeves', 'Grateful Grind', 'November Push', 'Cozy Sets'], // November
  ['Snow Day', 'Holiday Iron', 'Long Nights', 'Year’s End', 'Winter Lights'], // December
];
const MONTH_ABBR = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const MONTH_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const monthKeyOf = (ms: number) => dayKey(ms).slice(0, 7);
export const monthKey = (year: number, m: number) => `${year}-${String(m + 1).padStart(2, '0')}`;
const splitMonth = (mk: string) => ({ year: Number(mk.slice(0, 4)), m: Number(mk.slice(5, 7)) - 1 });

export function monthNameFor(year: number, m: number) {
  const list = MONTH_NAMES[m];
  return list[(((year - FIRST_YEAR) % list.length) + list.length) % list.length];
}

export function monthMedal(mk: string): MedalDef {
  const { year, m } = splitMonth(mk);
  return {
    id: `month:${mk}`,
    monthly: true,
    name: monthNameFor(year, m),
    when: `${MONTH_LONG[m]} ${year}`,
    glyph: MONTH_ABBR[m],
    icon: 'calendar-outline',
    unit: 'workouts',
    unitOne: 'workout',
    desc: 'Workouts you finish this month. It starts fresh on the 1st.',
    tiers: MONTH_TIERS,
  };
}

export function monthWorkouts(ws: Workout[], mk: string) {
  return finished(ws).filter((w) => monthKeyOf(w.startedAt) === mk).length;
}

export function monthProgress(ws: Workout[], mk: string) {
  return medalProgress(monthMedal(mk), monthWorkouts(ws, mk));
}

/** A year of monthly medals for the Medals page (null for months still to come). */
export function yearMedals(ws: Workout[], year: number, now = Date.now()) {
  const nowMk = monthKeyOf(now);
  return MONTH_NAMES.map((_, m) => {
    const mk = monthKey(year, m);
    return mk > nowMk ? null : monthProgress(ws, mk);
  });
}

// ---------------- The History calendar's dots ----------------

/** Volume lifted each day: { '2026-12-21': 9450 }. */
export function dayVolumes(ws: Workout[]) {
  const out: Record<string, number> = {};
  for (const w of finished(ws)) {
    let v = 0;
    for (const ex of w.exercises) for (const s of ex.sets) if (counts(s)) v += setVolume(s);
    const k = dayKey(w.startedAt);
    out[k] = (out[k] ?? 0) + Math.max(v, 1); // a workout with only bodyweight sets still shows a dot
  }
  return out;
}

export function median(nums: number[]) {
  const list = nums.filter((n) => n > 0).sort((a, b) => a - b);
  if (!list.length) return null;
  const m = list.length >> 1;
  return list.length % 2 ? list[m] : (list[m - 1] + list[m]) / 2;
}

/** Your typical workout day: the middle of your last 7 workout days, so one huge day doesn't move it. */
export function typicalDay(volumes: Record<string, number>, todayKey: string) {
  const days = Object.keys(volumes).filter((k) => k <= todayKey).sort().slice(-7);
  return median(days.map((k) => volumes[k]));
}

/** Dot size against your typical day: typical = medium, twice it or more = the biggest. */
export function dotSize(volume: number, typical: number | null, min = 6, max = 18) {
  if (!volume || volume <= 0) return 0;
  const t = typical ? Math.min(1, (volume / typical / 2.2) ** 0.75) : 0.5;
  return Math.round(min + (max - min) * t);
}

// ---------------- Week in review ----------------

function weekTotals(ws: Workout[], startMs: number) {
  const end = shiftWeek(startMs, 1);
  const list = finished(ws).filter((w) => w.startedAt >= startMs && w.startedAt < end);
  let volume = 0;
  let top: { exerciseId: string; set: SetEntry } | null = null;
  for (const w of list)
    for (const ex of w.exercises)
      for (const s of ex.sets) {
        if (!counts(s)) continue;
        volume += setVolume(s);
        if (!top || est1RM(s) > est1RM(top.set)) top = { exerciseId: ex.exerciseId, set: s };
      }
  return { workouts: list.length, volume, top };
}

/** This week against last week: "▲ 12%", "▼ 8%", "same" or "new". */
export function weekReview(ws: Workout[], now = Date.now()) {
  const thisWeek = weekTotals(ws, weekStartMs(now));
  const lastWeek = weekTotals(ws, shiftWeek(weekStartMs(now), -1));
  let change: { kind: 'up' | 'down' | 'same' | 'new'; pct: number } = { kind: 'new', pct: 0 };
  if (lastWeek.volume > 0) {
    const pct = Math.round(((thisWeek.volume - lastWeek.volume) / lastWeek.volume) * 100);
    change = { kind: pct > 0 ? 'up' : pct < 0 ? 'down' : 'same', pct: Math.abs(pct) };
  }
  return { thisWeek, lastWeek, change };
}

// ---------------- Saving a workout ----------------

/**
 * Adds a finished workout and works out what it earned. The only place medals are celebrated,
 * so the same tier can never be missed or shown twice.
 */
export function addWorkout<D extends { workouts: Workout[]; settings: Settings; medalRecord: MedalRecord }>(d: D, w: Workout, now = Date.now()) {
  const workouts = [w, ...d.workouts.filter((x) => x.id !== w.id)].sort((a, b) => b.startedAt - a.startedAt);
  const { record, newlyEarned } = diffMedals(allMedalProgress(workouts, d.settings, now), d.medalRecord, new Date(now).toISOString());
  return { data: { ...d, workouts, medalRecord: record }, newlyEarned };
}

/** What a workout will do, for the summary before Save: PRs, Next medals and the week's ring. */
export function previewWorkout(ws: Workout[], settings: Settings, w: Workout, now = Date.now()) {
  const after = [w, ...ws];
  const before = allMedalProgress(ws, settings, now);
  const afterP = allMedalProgress(after, settings, now);
  return {
    prs: workoutPRs(w, after),
    next: nextMedals(before, afterP),
    all: allRows(before, afterP),
    ring: weekRing(after, settings, now),
    ringBefore: weekRing(ws, settings, now),
  };
}

// ---------------- A saved workout, looked back on ----------------

/** The best set of an exercise in a workout: highest estimated 1RM (cardio: longest, then fastest). */
function bestSet(sets: SetEntry[]) {
  const done = sets.filter(counts);
  if (!done.length) return null;
  if (done.some((s) => (s.seconds ?? 0) > 0)) return done.reduce((a, b) => ((b.miles ?? 0) > (a.miles ?? 0) || ((b.miles ?? 0) === (a.miles ?? 0) && (b.seconds ?? 0) > (a.seconds ?? 0)) ? b : a));
  return done.reduce((a, b) => (est1RM(b) > est1RM(a) ? b : a));
}

/**
 * One plain line under an exercise on a saved workout: its best set, and how it compares
 * with the last time before it. `up` true = better, false = worse, null = same or first time.
 */
export function compareToLast(w: Workout, ws: Workout[], exerciseId: string): { best: SetEntry | null; line: string; up: boolean | null } {
  const best = bestSet(w.exercises.find((e) => e.exerciseId === exerciseId)?.sets ?? []);
  if (!best) return { best: null, line: '', up: null };
  const prior = finished(ws)
    .filter((x) => x.id !== w.id && x.startedAt < w.startedAt)
    .sort((a, b) => b.startedAt - a.startedAt)
    .map((x) => bestSet(x.exercises.find((e) => e.exerciseId === exerciseId)?.sets ?? []))
    .find(Boolean);
  const cardio = (best.seconds ?? 0) > 0;
  const fmt1 = (n: number) => String(Math.round(n * 100) / 100);
  const mins = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  const bestText = cardio ? `Best round ${mins(best.seconds ?? 0)}${best.miles ? ` · ${fmt1(best.miles)} mi` : ''}` : `Best set ${fmt1(best.weight)} × ${best.reps}`;
  if (!prior) return { best, line: `${bestText} · first time logged`, up: null };
  if (cardio) {
    const dm = (best.miles ?? 0) - (prior.miles ?? 0);
    if (Math.abs(dm) >= 0.01) return { best, line: `${bestText} · ${fmt1(Math.abs(dm))} mi ${dm > 0 ? 'farther' : 'shorter'} than last time`, up: dm > 0 };
    const dt = (best.seconds ?? 0) - (prior.seconds ?? 0);
    if (Math.abs(dt) >= 30) return { best, line: `${bestText} · ${mins(Math.abs(dt))} ${dt > 0 ? 'longer' : 'shorter'} than last time`, up: dt > 0 };
    return { best, line: `${bestText} · same as last time`, up: null };
  }
  const dw = best.weight - prior.weight;
  if (dw !== 0) return { best, line: `${bestText} · ${dw > 0 ? 'up' : 'down'} ${fmt1(Math.abs(dw))} lb from last time`, up: dw > 0 };
  const dr = best.reps - prior.reps;
  if (dr !== 0) return { best, line: `${bestText} · ${Math.abs(dr)} ${dr > 0 ? 'more' : 'fewer'} rep${Math.abs(dr) === 1 ? '' : 's'} than last time`, up: dr > 0 };
  return { best, line: `${bestText} · same as last time`, up: null };
}

export type TakenBack = { kind: 'medal' | 'month' | 'week' | 'streak' | 'record'; title: string; change: string };

/**
 * What deleting a workout would take back, Pen Parentis-style: medal tiers that drop, the month's
 * medal, this week's ring, the streak, and records set in it. Shown before anything is deleted.
 */
export function deletionImpact(ws: Workout[], settings: Settings, id: string, nameOf: (exerciseId: string) => string, now = Date.now()) {
  const w = ws.find((x) => x.id === id);
  const kept = ws.filter((x) => x.id !== id);
  const out: TakenBack[] = [];
  if (!w || w.finishedAt == null) return { lines: out };
  const tierName = (t: Tier | null) => (t ? TIER_LABEL[t] : 'none');

  const before = allMedalProgress(ws, settings, now);
  const after = allMedalProgress(kept, settings, now);
  for (const b of before) {
    const a = after.find((x) => x.id === b.id);
    if (a && a.tierIndex < b.tierIndex) out.push({ kind: 'medal', title: b.name, change: `${tierName(b.tier)} → ${tierName(a.tier)}` });
  }
  const mk = monthKeyOf(w.startedAt);
  const mb = monthProgress(ws, mk);
  const ma = monthProgress(kept, mk);
  if (ma.tierIndex < mb.tierIndex) out.push({ kind: 'month', title: `${mb.name} (${mb.when})`, change: `${tierName(mb.tier)} → ${tierName(ma.tier)}` });

  if (weekKey(w.startedAt) === weekKey(now)) {
    const rb = weekRing(ws, settings, now);
    const ra = weekRing(kept, settings, now);
    out.push({ kind: 'week', title: 'This week', change: `${rb.done} of ${rb.goal} → ${ra.done} of ${ra.goal}` });
  }
  const sb = weekStreak(ws, settings, now).current;
  const sa = weekStreak(kept, settings, now).current;
  if (sa < sb) out.push({ kind: 'streak', title: 'Weekly streak', change: `${sb} → ${sa} week${sa === 1 ? '' : 's'}` });

  for (const pr of workoutPRs(w, ws)) {
    const what = pr.set ? ((pr.set.seconds ?? 0) > 0 ? '' : ` (${Math.round(pr.set.weight * 100) / 100} × ${pr.set.reps})`) : '';
    out.push({ kind: 'record', title: `${nameOf(pr.exerciseId)} record${what}`, change: 'won’t count' });
  }
  return { lines: out };
}

// ---------------- Sets this week ----------------

/** 10–20 hard sets a week per muscle is the range most studies find works best for growth. */
export const WEEK_SETS_RANGE = { low: 10, high: 20 };

export type WeekSets = {
  /** Sets per muscle this week (Sunday to today), strength only. */
  byMuscle: Partial<Record<Muscle, number>>;
  total: number;
  /** Short nudges: a group not trained for a week or more, or pull far behind push (or the reverse). */
  nudges: { text: string; tone: 'red' | 'orange' }[];
};

export function weekSets(ws: Workout[], exercises: Pick<Exercise, 'id' | 'muscle'>[], now = Date.now()): WeekSets {
  const start = weekStartMs(now);
  const muscleOf = new Map(exercises.map((e) => [e.id, e.muscle]));
  const byMuscle: Partial<Record<Muscle, number>> = {};
  const lastByGroup: Partial<Record<string, number>> = {};
  let total = 0;
  for (const w of ws) {
    if (w.finishedAt == null) continue;
    for (const ex of w.exercises) {
      const m = muscleOf.get(ex.exerciseId);
      if (!m || m === 'cardio' || m === 'other') continue;
      const n = ex.sets.filter((s) => counts(s) && !((s.seconds ?? 0) > 0)).length;
      if (!n) continue;
      const g = MUSCLES[m].group;
      lastByGroup[g] = Math.max(lastByGroup[g] ?? 0, w.startedAt);
      if (w.startedAt >= start && w.startedAt <= now) {
        byMuscle[m] = (byMuscle[m] ?? 0) + n;
        total += n;
      }
    }
  }
  const nudges: WeekSets['nudges'] = [];
  const DAY = 86_400_000;
  // Only once there's some history, so a brand-new user isn't nagged.
  if (Object.keys(lastByGroup).length) {
    for (const g of ['push', 'pull', 'legs'] as const) {
      const last = lastByGroup[g];
      const days = last ? Math.floor((now - last) / DAY) : null;
      const label = g === 'push' ? 'Push' : g === 'pull' ? 'Pull' : 'Legs';
      if (days == null) nudges.push({ text: `${label}: nothing logged yet.`, tone: 'red' });
      else if (days >= 7) nudges.push({ text: `${label}: nothing in ${days} days.`, tone: 'red' });
    }
  }
  const sum = (ms: Muscle[]) => ms.reduce((n, m) => n + (byMuscle[m] ?? 0), 0);
  const push = sum(['chest', 'shoulders', 'triceps']);
  const pull = sum(['back', 'biceps']);
  if (push >= 6 && push >= pull * 1.5) nudges.push({ text: `Pull is behind Push this week (${pull} vs ${push} sets). A pull day would even it out.`, tone: 'orange' });
  else if (pull >= 6 && pull >= push * 1.5) nudges.push({ text: `Push is behind Pull this week (${push} vs ${pull} sets). A push day would even it out.`, tone: 'orange' });
  return { byMuscle, total, nudges };
}

// ---------------- This week, by group ----------------

export type WeekGroup = { group: 'push' | 'pull' | 'legs' | 'core'; sets: number; muscles: { muscle: Muscle; sets: number }[] };

const WEEK_GROUPS: WeekGroup['group'][] = ['push', 'pull', 'legs', 'core'];

/**
 * The "This week" card: workouts against the goal, sets, volume, sets per group with its muscles,
 * and one combined nudge (or none).
 */
export function weekSummary(ws: Workout[], exercises: Pick<Exercise, 'id' | 'muscle'>[], settings: Pick<Settings, 'weeklyGoal' | 'goalHistory'>, now = Date.now()) {
  const sets = weekSets(ws, exercises, now);
  const ring = weekRing(ws, settings, now);
  const start = weekStartMs(now);
  let volume = 0;
  for (const w of finished(ws)) if (w.startedAt >= start && w.startedAt <= now) for (const ex of w.exercises) for (const s of ex.sets) if (counts(s)) volume += setVolume(s);
  const groups: WeekGroup[] = WEEK_GROUPS.map((g) => {
    const muscles = (Object.keys(MUSCLES) as Muscle[]).filter((m) => MUSCLES[m].group === g).map((m) => ({ muscle: m, sets: sets.byMuscle[m] ?? 0 }));
    return { group: g, sets: muscles.reduce((n, m) => n + m.sets, 0), muscles };
  });
  // One nudge: groups with nothing yet this week (once there's history), else the push / pull gap.
  let nudge: string | null = null;
  const hasHistory = finished(ws).length > 0;
  const empty = groups.filter((g) => g.group !== 'core' && g.sets === 0).map((g) => GROUP_NAME[g.group]);
  if (hasHistory && empty.length && empty.length < 3) {
    const names = empty.length === 2 ? `${empty[0]} and ${empty[1]}` : empty[0];
    nudge = `${names}: nothing yet this week. ${empty.includes('Pull') ? 'A pull day' : empty.includes('Legs') ? 'A leg day' : 'A push day'} would even it out.`;
  } else {
    const n = sets.nudges.find((x) => x.tone === 'orange');
    if (n) nudge = n.text;
  }
  return { workouts: ring.done, goal: ring.goal, sets: sets.total, volume, groups, nudge, start };
}

const GROUP_NAME = { push: 'Push', pull: 'Pull', legs: 'Legs', core: 'Core' } as const;

// ---------------- All time (History) ----------------

/** Workouts, total lifted, the current weekly streak and when you started. */
export function allTime(ws: Workout[], settings: Pick<Settings, 'weeklyGoal' | 'goalHistory'>, now = Date.now()) {
  const done = finished(ws);
  let lifted = 0;
  for (const w of done) for (const ex of w.exercises) for (const s of ex.sets) if (counts(s)) lifted += setVolume(s);
  const since = done.length ? Math.min(...done.map((w) => w.startedAt)) : null;
  return { workouts: done.length, lifted, streak: weekStreak(ws, settings, now).current, since };
}

/** The medal closest to its next tier, by how far along it is: "Regular silver · 4 more workouts". */
export function closestMedal(list: MedalProgress[]) {
  const open = list.filter((m) => !m.maxed && m.nextTier);
  if (!open.length) return null;
  const m = open.reduce((a, b) => (b.pct > a.pct ? b : a));
  return { name: m.name, tier: TIER_LABEL[m.nextTier as Tier], toGo: m.toGoText };
}
