// Round 22: Skip today, the first-session face suggestion, and 3 starting sets.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { finishWorkout, skipExercise, unskipExercise } from '../src/logic.ts';
import { planFor, sessionsOf, type Session } from '../src/plan.ts';
import { detectPlateau } from '../src/plateau.ts';
import { suggestFeel } from '../src/suggest.ts';
import type { SetEntry, Workout } from '../src/types.ts';

const DAY = 86_400_000;
const set = (weight: number, reps: number, done = true): SetEntry => ({ weight, reps, done });
const range = { repMin: 8, repMax: 12 };

const active = (): Workout => ({
  id: 'a', name: 'Pull', routineId: 'pull', startedAt: 0, finishedAt: null, note: '',
  exercises: [
    { exerciseId: 'pulldown', sets: [set(60, 10), set(60, 10), set(60, 10)] },
    { exerciseId: 'hammer', sets: [set(25, 12), set(25, 10), set(25, 10, false)] },
    { exerciseId: 'curls', sets: [set(25, 12, false), set(25, 12, false), set(25, 12, false)] },
  ],
});

test('Skip keeps done sets, takes the rest off, and Undo puts them back', () => {
  const w = skipExercise(active(), 1, 'time');
  assert.equal(w.exercises[1].sets.length, 2);
  assert.equal(w.exercises[1].skip?.planned, 3);
  assert.equal(w.exercises[1].skip?.blank?.length, 1);
  const back = unskipExercise(w, 1);
  assert.equal(back.exercises[1].sets.length, 3);
  assert.equal(back.exercises[1].skip, undefined);
});

test('Finishing: a partly done skip stays as a short session, a full skip is kept apart', () => {
  let w = skipExercise(active(), 1, 'time');
  w = skipExercise(w, 2, 'sore', '  Left forearm  ');
  const saved = finishWorkout(w, 'discard', 10);
  assert.deepEqual(saved.exercises.map((e) => e.exerciseId), ['pulldown', 'hammer']);
  assert.equal(saved.exercises[1].skip?.blank, undefined);
  assert.equal(saved.exercises[1].skip?.planned, 3);
  assert.deepEqual(saved.skipped, [{ exerciseId: 'curls', reason: 'sore', note: 'Left forearm', planned: 3 }]);
  // A fully skipped exercise isn't a session, so "Previous" and the plan skip right over it.
  assert.equal(sessionsOf([saved], 'curls').length, 0);
});

test('Finishing with no skips leaves no skipped list', () => {
  const saved = finishWorkout(active(), 'discard', 10);
  assert.equal(saved.skipped, undefined);
});

test('A short session never lowers the plan: Lift plans from the session before it', () => {
  const full: Session = { at: 1 * DAY, sets: [set(25, 10), set(25, 10), set(25, 10)], feel: 'right', offDay: false };
  const partial: Session = { at: 5 * DAY, sets: [set(25, 10), set(25, 9)], feel: 'right', offDay: false, partial: true, planned: 3 };
  const plan = planFor({ ...range, step: 5 }, [partial, full], { now: 6 * DAY })!;
  assert.equal(plan.targets.length, 3);
  assert.deepEqual(plan.targets.map((t) => t.reps), [11, 11, 11]);
  // Only a short session to go on: it plans all 3 sets.
  const only = planFor({ ...range, step: 5 }, [partial], { now: 6 * DAY })!;
  assert.equal(only.targets.length, 3);
});

test('Short sessions are left out of the plateau coach', () => {
  const s = (d: number, w: number, reps: number[], partial = false): Session => ({ at: (100 - d) * DAY, sets: reps.map((r) => set(w, r)), feel: 'right', offDay: false, ...(partial ? { partial: true, planned: 3 } : {}) });
  const stuck = [s(2, 110, [9, 9, 9]), s(5, 110, [10, 9, 9]), s(9, 110, [10, 10, 9]), s(12, 110, [10, 10, 10]), s(16, 100, [12, 12, 12])];
  assert.ok(detectPlateau({ muscle: 'chest' }, stuck));
  const withShort = [s(1, 110, [8], true), s(3, 110, [7], true), s(4, 110, [6], true), s(16, 100, [12, 12, 12])];
  assert.equal(detectPlateau({ muscle: 'chest' }, withShort), null);
});

test('First session: compared with the rep range, with a warm-up tip for a lighter set 1', () => {
  // Thursday's Lat Pulldown: 50 × 15, 60 × 11, 60 × 10 with an 8–12 goal.
  const sug = suggestFeel([set(50, 15), set(60, 11), set(60, 10)], undefined, 'weights', range);
  assert.equal(sug.firstTime, true);
  assert.equal(sug.feel, 'right'); // 3 over, on, on → 1 over on average
  assert.deepEqual(sug.tiles.map((t) => t.feel), ['easy', 'right', 'right']);
  assert.equal(sug.tiles[0].goalText, '8–12');
  assert.equal(sug.headline, 'Set 1 went over your range, then you stayed in it');
  assert.equal(sug.warmUp, true);
  assert.match(sug.tip ?? '', /starts you at 60 lb/);
});

test('First session: short of the range suggests All out or Too much', () => {
  assert.equal(suggestFeel([set(60, 7), set(60, 6), set(60, 6)], null, 'weights', range).feel, 'pushed');
  assert.equal(suggestFeel([set(60, 4), set(60, 4)], null, 'weights', range).feel, 'much');
  assert.equal(suggestFeel([set(60, 10), set(60, 9)], null, 'weights', range).headline, 'In your 8–12 range on every set');
  // Without a range (or with targets) nothing changes.
  assert.equal(suggestFeel([set(60, 10)], null).feel, null);
});

test('The Sheet gets skips on the exercise tab and in a Skips list', async () => {
  const { sheetWorkout } = await import('../src/sync.ts');
  const exs = [
    { id: 'hammer', name: 'Hammer Curls', muscle: 'biceps' },
    { id: 'curls', name: 'Bicep Curls', muscle: 'biceps' },
    { id: 'pulldown', name: 'Lat Pulldown', muscle: 'back' },
  ] as any;
  let w = skipExercise(active(), 1, 'time');
  w = skipExercise(w, 2, 'sore', 'Left forearm');
  const out = sheetWorkout(finishWorkout(w, 'discard', 10), exs);
  assert.deepEqual(out.exercises.map((e) => e.name), ['Lat Pulldown', 'Hammer Curls', 'Bicep Curls']);
  assert.equal(out.exercises[2].sets.length, 0);
  assert.deepEqual(out.skips.map((s) => [s.exercise, s.reason, s.done, s.planned, s.note]), [
    ['Hammer Curls', 'No time', 2, 3, ''],
    ['Bicep Curls', 'Sore', 0, 3, 'Left forearm'],
  ]);
});
