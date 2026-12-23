import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planFor, withLight, type Session } from '../src/plan.ts';
import { backFromLight, detectPlateau, lightTargets, lightWeekFor } from '../src/plateau.ts';
import { suggestFeel } from '../src/suggest.ts';
import { allTime, closestMedal, allMedalProgress, weekSummary } from '../src/progress.ts';
import type { Feel, SetEntry, Workout } from '../src/types.ts';

const DAY = 86_400_000;
const NOW = 400 * DAY;
const s = (daysAgo: number, weight: number, reps: number[], feel: Feel = 'right', offDay = false): Session => ({ at: NOW - daysAgo * DAY, sets: reps.map((r) => ({ weight, reps: r, done: true })), feel, offDay });
const ex = { muscle: 'chest' as const, repMin: 8, repMax: 12, step: 5 };
const set = (weight: number, reps: number): SetEntry => ({ weight, reps, done: true });

// Newest first, like sessionsOf.
const climbing = [s(2, 110, [10, 10, 10]), s(5, 110, [9, 9, 9]), s(9, 105, [12, 12, 12]), s(12, 100, [12, 12, 12]), s(16, 95, [12, 12, 12])];
const stuckTired = [s(2, 110, [9, 9, 8], 'pushed'), s(5, 110, [10, 9, 9], 'much'), s(9, 110, [10, 10, 9]), s(12, 110, [10, 10, 10]), s(16, 100, [12, 12, 12])];
const stuckFresh = [s(2, 110, [9, 9, 9]), s(5, 110, [10, 9, 9]), s(9, 110, [10, 10, 9], 'easy'), s(12, 110, [10, 10, 10]), s(16, 100, [12, 12, 12])];

test('Plateau: none while you keep beating your best', () => {
  assert.equal(detectPlateau(ex, climbing), null);
});

test('Plateau: 3 sessions without a new best, tired → lighter week first', () => {
  const p = detectPlateau(ex, stuckTired)!;
  assert.ok(p);
  assert.equal(p.sessions, 3);
  assert.equal(p.at, '110 lb');
  assert.deepEqual(p.faces, ['right', 'much', 'pushed']);
  assert.equal(p.tired, true);
  assert.equal(p.suggest, 'light');
  assert.match(p.win ?? '', /^\+10 lb since /);
});

test('Plateau: stuck but not tired → a swap first', () => {
  const p = detectPlateau(ex, stuckFresh)!;
  assert.equal(p.tired, false);
  assert.equal(p.suggest, 'swap');
});

test('Plateau: needs enough history, and off days count toward tired', () => {
  assert.equal(detectPlateau(ex, stuckTired.slice(0, 3)), null);
  const withOff = [s(2, 110, [9, 9, 9], 'right', true), s(5, 110, [10, 9, 9], 'pushed'), ...stuckFresh.slice(2)];
  assert.equal(detectPlateau(ex, withOff)!.tired, true);
  assert.equal(detectPlateau({ muscle: 'cardio' }, stuckTired), null);
});

test('Plateau: after the coach speaks, it waits for 3 new sessions', () => {
  const coach = { choice: 'keep' as const, at: NOW - 1 * DAY };
  assert.equal(detectPlateau(ex, stuckTired, coach), null);
  const later = [s(-12, 110, [9, 9, 9]), s(-8, 110, [9, 9, 9]), s(-4, 110, [9, 9, 9]), ...stuckTired];
  assert.ok(detectPlateau(ex, later, coach));
});

test('Lighter week: 2 sessions, fewer sets, ~90% weight, then back to the plan from before', () => {
  const coach = { choice: 'light' as const, at: NOW - 1 * DAY };
  const e = { ...ex, coach };
  assert.deepEqual(lightWeekFor(stuckTired, coach), { session: 1, of: 2 });
  const p1 = withLight(e, stuckTired, { now: NOW })!;
  assert.equal(p1.kind, 'light');
  assert.equal(p1.targets.length, 2);
  assert.ok(p1.targets.every((t) => t.weight === 95));
  // One light session done.
  const l1 = s(0, 95, [9, 9], 'easy');
  l1.at = NOW;
  const after1 = [l1, ...stuckTired];
  assert.deepEqual(withLight(e, after1, { now: NOW + DAY })!.light, { session: 2, of: 2 });
  // Both done: back to normal, picking up from the last session before the lighter week.
  const l2 = s(0, 95, [9, 9], 'easy');
  l2.at = NOW + 3 * DAY;
  const after2 = [l2, ...after1];
  assert.equal(backFromLight(after2, coach), true);
  const back = withLight(e, after2, { now: NOW + 4 * DAY })!;
  assert.notEqual(back.kind, 'light');
  assert.ok(back.targets.every((t) => t.weight === 110));
  assert.equal(back.targets.length, 3);
  assert.match(back.note, /Back from your lighter week/);
  // A plain planFor without the coach would have planned from the light session instead.
  assert.ok(planFor(ex, after2, { now: NOW + 4 * DAY })!.targets.every((t) => t.weight <= 100));
});

test('Lighter week targets by kind', () => {
  assert.deepEqual(lightTargets(ex, [{ weight: 110, reps: 10 }, { weight: 110, reps: 10 }, { weight: 110, reps: 10 }]).map((t) => t.weight), [95, 95]);
  assert.equal(lightTargets(ex, [{ weight: 20, reps: 10 }, { weight: 20, reps: 10 }]).length, 2);
  assert.equal(lightTargets(ex, [{ weight: 20, reps: 10 }])[0].weight, 15);
  assert.equal(lightTargets({ kind: 'assisted', step: 5 }, [{ weight: -30, reps: 8 }])[0].weight, -35);
  assert.equal(lightTargets({ kind: 'bodyweight' }, [{ weight: 0, reps: 12 }])[0].reps, 10);
});

test('Suggested face: on target → Just right, every set green', () => {
  const t = [{ weight: 20, reps: 8 }, { weight: 20, reps: 8 }, { weight: 20, reps: 8 }];
  const r = suggestFeel([set(20, 8), set(20, 8), set(20, 8)], t);
  assert.equal(r.feel, 'right');
  assert.deepEqual(r.tiles.map((x) => x.feel), ['right', 'right', 'right']);
  assert.equal(r.headline, 'You hit your goal on every set');
});

test('Suggested face: short by 1–2 → All out, by 3+ → Too much, lowered weight → Too much', () => {
  const t = [{ weight: 20, reps: 8 }, { weight: 20, reps: 8 }, { weight: 20, reps: 8 }];
  const p = suggestFeel([set(20, 8), set(20, 7), set(20, 6)], t);
  assert.equal(p.feel, 'pushed');
  assert.deepEqual(p.tiles.map((x) => x.feel), ['right', 'pushed', 'pushed']);
  assert.equal(p.headline, 'Sets 2 and 3 were close');
  const m = suggestFeel([set(20, 8), set(20, 8), set(20, 5)], t);
  assert.equal(m.feel, 'much');
  assert.equal(m.headline, 'Set 3 was a lot today');
  const l = suggestFeel([set(20, 8), set(15, 8), set(15, 8)], t);
  assert.equal(l.feel, 'much');
  assert.deepEqual(l.tiles.map((x) => x.feel), ['right', 'much', 'much']);
});

test('Suggested face: beat it by 2+ on the last set → Easy; no targets → no suggestion', () => {
  const t = [{ weight: 20, reps: 8 }, { weight: 20, reps: 8 }];
  const e = suggestFeel([set(20, 9), set(20, 10)], t);
  assert.equal(e.feel, 'easy');
  assert.deepEqual(e.tiles.map((x) => x.feel), ['right', 'easy']);
  assert.equal(suggestFeel([set(20, 9), set(20, 9)], t).feel, 'right');
  assert.equal(suggestFeel([set(20, 9)], null).feel, null);
});

const wk = (id: string, daysAgo: number, exs: { exerciseId: string; sets: SetEntry[] }[]): Workout => ({ id, name: 'W', routineId: null, startedAt: NOW - daysAgo * DAY, finishedAt: NOW - daysAgo * DAY + 3600_000, note: '', exercises: exs });

test('This week: groups, volume and one combined nudge', () => {
  const exercises = [{ id: 'bench', muscle: 'chest' as const }, { id: 'row', muscle: 'back' as const }];
  // NOW is a Saturday-independent check: use a workout today.
  const ws = [wk('a', 0, [{ exerciseId: 'bench', sets: [set(100, 10), set(100, 10)] }]), wk('b', 20, [{ exerciseId: 'row', sets: [set(80, 10)] }])];
  const r = weekSummary(ws, exercises, { weeklyGoal: 3, goalHistory: [] }, NOW);
  assert.equal(r.sets, 2);
  assert.equal(r.volume, 2000);
  assert.equal(r.groups.find((g) => g.group === 'push')!.sets, 2);
  assert.equal(r.groups.find((g) => g.group === 'pull')!.sets, 0);
  assert.match(r.nudge ?? '', /^Pull and Legs: nothing yet this week\. A pull day/);
});

test('All time and the closest medal', () => {
  const ws = [wk('a', 0, [{ exerciseId: 'bench', sets: [set(100, 10)] }]), wk('b', 3, [{ exerciseId: 'bench', sets: [set(100, 10)] }])];
  const a = allTime(ws, { weeklyGoal: 3, goalHistory: [] }, NOW);
  assert.equal(a.workouts, 2);
  assert.equal(a.lifted, 2000);
  assert.equal(a.since, NOW - 3 * DAY);
  const c = closestMedal(allMedalProgress(ws, { weeklyGoal: 3, goalHistory: [] }, NOW));
  assert.ok(c && c.tier && c.toGo);
});
