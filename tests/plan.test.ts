import assert from 'node:assert/strict';
import { test } from 'node:test';
import { comebackFor, nextTimeText, planFor, presetOf, restInfo, retarget, sessionsOf, shortNext, type Session } from '../src/plan.ts';
import type { Feel, Workout } from '../src/types.ts';

const DAY = 86_400_000;
const NOW = 100 * DAY;
const s = (daysAgo: number, weight: number, reps: number[], feel: Feel = 'right', offDay = false): Session => ({
  at: NOW - daysAgo * DAY,
  sets: reps.map((r) => ({ weight, reps: r, done: true })),
  feel,
  offDay,
});
const reps = (p: ReturnType<typeof planFor>) => p!.targets.map((t) => t.reps);
const weights = (p: ReturnType<typeof planFor>) => p!.targets.map((t) => t.weight);
const at = { now: NOW };

test('No history: no targets', () => {
  assert.equal(planFor(undefined, [], at), null);
});

test('Just right: one more rep per set, capped at the top', () => {
  const p = planFor(undefined, [s(3, 110, [10, 9, 12])], at);
  assert.equal(p!.kind, 'reps');
  assert.deepEqual(reps(p), [11, 10, 12]);
  assert.deepEqual(weights(p), [110, 110, 110]);
});

test('Every set at the top: one step up, back to the bottom', () => {
  const p = planFor({ repMin: 8, repMax: 12, step: 5 }, [s(3, 70, [12, 12, 12])], at);
  assert.equal(p!.kind, 'weight');
  assert.deepEqual(weights(p), [75, 75, 75]);
  assert.deepEqual(reps(p), [8, 8, 8]);
});

test('Easy: one step up, never two; easy twice adds a set', () => {
  const once = planFor(undefined, [s(3, 100, [10, 10, 10], 'easy'), s(6, 100, [9, 9, 9])], at);
  assert.equal(once!.kind, 'easy');
  assert.deepEqual(weights(once), [105, 105, 105]);
  const twice = planFor(undefined, [s(3, 100, [10, 10, 10], 'easy'), s(6, 95, [10, 10, 10], 'easy')], at);
  assert.equal(twice!.kind, 'addSet');
  assert.equal(twice!.targets.length, 4);
  assert.deepEqual(weights(twice), [100, 100, 100, 100]);
});

test('All out holds; one Too much holds; two hard days in a row take a set off', () => {
  assert.deepEqual(reps(planFor(undefined, [s(3, 110, [10, 9, 9], 'pushed')], at)), [10, 9, 9]);
  const one = planFor(undefined, [s(3, 110, [10, 9, 9], 'much'), s(6, 110, [9, 9, 9])], at);
  assert.equal(one!.kind, 'hold');
  assert.equal(one!.targets.length, 3);
  const two = planFor(undefined, [s(3, 110, [10, 9, 9], 'much'), s(6, 110, [9, 9, 9], 'much')], at);
  assert.equal(two!.kind, 'dropSet');
  assert.equal(two!.targets.length, 2);
  assert.deepEqual(weights(two), [110, 110]);
});

test('Off day: targets match last time, the normal plan is kept beside them', () => {
  const p = planFor(undefined, [s(3, 110, [10, 9, 9])], { ...at, offDay: true });
  assert.equal(p!.offDay, true);
  assert.deepEqual(reps(p), [10, 9, 9]);
  assert.deepEqual(p!.normal!.map((t) => t.reps), [11, 10, 10]);
});

test('A Too much on an off day never lowers the plan by itself', () => {
  const p = planFor(undefined, [s(3, 110, [10, 9, 9], 'much', true)], at);
  assert.equal(p!.kind, 'reps');
  // …but it counts when the normal day after it is hard too.
  const q = planFor(undefined, [s(1, 110, [10, 9, 9], 'much'), s(3, 110, [10, 9, 9], 'much', true)], at);
  assert.equal(q!.kind, 'dropSet');
});

test('Getting back in: starts after 3 weeks off, lasts 4 sessions, first one lighter', () => {
  const gap = [s(30, 100, [12, 12, 12])];
  const c = comebackFor(gap, { comebackSince: null }, NOW);
  assert.deepEqual(c, { session: 1, of: 4 });
  const p = planFor({ step: 5 }, gap, at);
  assert.equal(p!.kind, 'comeback');
  assert.deepEqual(weights(p), [80, 80, 80]);
  assert.deepEqual(reps(p), [8, 8, 8]);
  // Two sessions since the gap → today is session 3; after 4 it's over.
  assert.equal(comebackFor([s(2, 80, [9]), s(5, 80, [8]), s(40, 100, [12])], { comebackSince: null }, NOW)!.session, 3);
  assert.equal(comebackFor([s(1, 85, [9]), s(2, 80, [9]), s(4, 80, [9]), s(5, 80, [8]), s(40, 100, [12])], { comebackSince: null }, NOW), null);
  // Easy twice doesn't add a set while getting back in.
  assert.equal(planFor(undefined, [s(2, 80, [8, 8, 8], 'easy'), s(5, 80, [8, 8, 8], 'easy'), s(40, 100, [12, 12, 12])], at)!.kind, 'easy');
});

test('Getting back in switched on in Setup counts sessions since then', () => {
  const list = [s(2, 100, [10]), s(5, 100, [10])];
  assert.equal(comebackFor(list, { comebackSince: NOW - 3 * DAY }, NOW)!.session, 2);
  assert.equal(comebackFor(list, { comebackSince: null }, NOW), null);
});

test('Off day switched mid-workout moves only untouched, unticked sets', () => {
  const sets = [
    { weight: 110, reps: 11, done: true },
    { weight: 110, reps: 10, done: false },
    { weight: 105, reps: 10, done: false },
  ];
  const out = retarget(sets, [{ weight: 110, reps: 11 }, { weight: 110, reps: 10 }, { weight: 110, reps: 10 }], [{ weight: 110, reps: 10 }, { weight: 110, reps: 9 }, { weight: 110, reps: 9 }]);
  assert.deepEqual(out.map((x) => x.reps), [11, 9, 10]);
});

test('Presets and sessions', () => {
  assert.equal(presetOf({}), 'standard');
  assert.equal(presetOf({ repMin: 6, repMax: 10 }), 'heavy');
  assert.equal(presetOf({ repMin: 10, repMax: 14 }), 'custom');
  const w: Workout = { id: 'a', name: 'Push', routineId: null, startedAt: 5, finishedAt: 9, note: '', offDay: true,
    exercises: [{ exerciseId: 'bench', feel: 'easy', sets: [{ weight: 100, reps: 8, done: true }, { weight: 100, reps: 0, done: false }] }] };
  const got = sessionsOf([w], 'bench');
  assert.equal(got.length, 1);
  assert.equal(got[0].feel, 'easy');
  assert.equal(got[0].offDay, true);
  assert.equal(got[0].sets.length, 1);
});

test('Next time line', () => {
  const t = nextTimeText(undefined, [{ weight: 110, reps: 11, done: true }, { weight: 110, reps: 11, done: true }], 'right', []);
  assert.equal(t, '110 lb, aim for 12 on every set. Same 2 sets.');
});

test('Lock Screen card: next set with its target, then the next exercise, and the question', () => {
  const w: Workout = { id: 'w', name: 'Push', routineId: null, startedAt: 0, finishedAt: null, note: '', exercises: [
    { exerciseId: 'bench', sets: [{ weight: 110, reps: 11, done: true }, { weight: 110, reps: 10, done: false }] },
    { exerciseId: 'lateral', sets: [{ weight: 20, reps: 12, done: false }] },
  ] };
  const o = { nameOf: (id: string) => (id === 'bench' ? 'Chest Press' : 'Lateral Raises'), previousOf: () => [{ weight: 110, reps: 9, done: true }], isCardio: () => false, totalSec: 90 };
  const a = restInfo(w, 0, 0, o);
  assert.equal(a.subtitle, 'Set 2 next · try 110 × 10');
  assert.equal(a.overTitle, 'Time for set 2');
  assert.equal(a.overSub, 'Chest Press · rested 1:30');
  assert.equal(a.ask, '');
  w.exercises[0].sets[1].done = true;
  const lines = { easy: 'e', right: 'r', pushed: 'p', much: 'm' };
  const b = restInfo(w, 0, 1, { ...o, lines });
  assert.equal(b.title, 'Next: Lateral Raises');
  assert.equal(b.subtitle, 'Try 20 × 12 on set 1');
  assert.equal(b.ask, 'Chest Press');
  assert.equal(b.askId, 'w:0');
});

test('Short next-time line', () => {
  assert.equal(shortNext(undefined, [{ weight: 110, reps: 11, done: true }, { weight: 110, reps: 10, done: true }], 'right', []), '110 × 12, 11');
  assert.equal(shortNext(undefined, [{ weight: 70, reps: 12, done: true }], 'right', []), '75 × 8');
});

test('An off day that went worse is passed over; one that beat last time counts', () => {
  const worse = planFor(undefined, [s(1, 110, [8, 7, 7], 'right', true), s(4, 110, [10, 9, 9])], at);
  assert.deepEqual(reps(worse), [11, 10, 10]);
  const better = planFor(undefined, [s(1, 110, [11, 10, 10], 'right', true), s(4, 110, [10, 9, 9])], at);
  assert.deepEqual(reps(better), [12, 11, 11]);
});
