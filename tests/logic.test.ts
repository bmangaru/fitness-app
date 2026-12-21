import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bestFor, checkSet, clock, est1RM, finishWorkout, nextSet, previousFor, progressPoints, startingSets, unfinishedSets, workoutStats } from '../src/logic.ts';
import type { Workout } from '../src/types.ts';

const w = (id: string, at: number, sets: [number, number][], done = true): Workout => ({
  id, name: 'Pull', routineId: 'pull', startedAt: at, finishedAt: at + 3600_000, note: '',
  exercises: [{ exerciseId: 'pulldown', sets: sets.map(([weight, reps]) => ({ weight, reps, done })) }],
});

test('1RM matches the sheet formula', () => {
  assert.equal(est1RM({ weight: 70, reps: 9 }), 91);
  assert.equal(est1RM({ weight: 20, reps: 7 }), 24.7);
  assert.equal(est1RM({ weight: 50, reps: 0 }), 0);
});

test('Previous comes from the newest finished workout with that exercise', () => {
  const list = [w('b', 2000, [[80, 10], [80, 9]]), w('a', 1000, [[70, 12]])];
  assert.deepEqual(previousFor(list, 'pulldown').map((s) => s.weight), [80, 80]);
  assert.deepEqual(previousFor(list, 'pulldown', 'b').map((s) => s.weight), [70]);
  assert.deepEqual(previousFor(list, 'rows'), []);
});

test('Sets start filled from last time, and extra sets copy sensibly', () => {
  const prev = [{ weight: 80, reps: 10, done: true }];
  const sets = startingSets(prev);
  assert.deepEqual(sets, [{ weight: 80, reps: 10, done: false }]);
  assert.deepEqual(nextSet(sets, prev), { weight: 80, reps: 10, done: false });
  assert.deepEqual(startingSets([]), [{ weight: 0, reps: 0, done: false }]);
});

test('Finishing ticks or drops unticked sets, and removes empty ones', () => {
  const active: Workout = { ...w('x', 0, [[80, 10]]), finishedAt: null };
  active.exercises[0].sets.push({ weight: 80, reps: 8, done: false }, { weight: 0, reps: 0, done: false });
  active.exercises.push({ exerciseId: 'rows', sets: [{ weight: 0, reps: 0, done: false }] });
  assert.equal(unfinishedSets(active), 1);
  const kept = finishWorkout(active, 'complete', 5000);
  assert.equal(kept.exercises.length, 1);
  assert.equal(kept.exercises[0].sets.length, 2);
  assert.equal(kept.finishedAt, 5000);
  assert.equal(finishWorkout(active, 'discard').exercises[0].sets.length, 1);
});

test('Stats add up volume and sets', () => {
  const s = workoutStats(w('a', 0, [[80, 10], [70, 12]]));
  assert.equal(s.sets, 2);
  assert.equal(s.volume, 1640);
  assert.equal(s.seconds, 3600);
});

test('Typo check catches 8 × 55 and offers 55 × 8', () => {
  const r = checkSet({ weight: 8, reps: 55, done: false }, 60);
  assert.ok(r?.swapped);
  assert.deepEqual([r!.swapped!.weight, r!.swapped!.reps], [55, 8]);
  assert.equal(checkSet({ weight: 60, reps: 8, done: false }, 60), null);
  assert.ok(checkSet({ weight: 200, reps: 5, done: false }, 60));
  assert.equal(checkSet({ weight: 200, reps: 5, done: false }, 0), null); // first time: nothing to compare
});

test('Best set and progress points', () => {
  const list = [w('b', 2000, [[85, 9]]), w('a', 1000, [[80, 12]])];
  assert.equal(bestFor(list, 'pulldown').best1RM, 112); // 80 × 12 beats 85 × 9
  assert.equal(bestFor(list, 'pulldown').heaviest, 85);
  const pts = progressPoints(list, 'pulldown');
  assert.deepEqual(pts.map((p) => p.at), [1000, 2000]);
});

test('Clock formatting', () => {
  assert.equal(clock(65), '1:05');
  assert.equal(clock(3729), '1:02:09');
});

test('Rest stepper moves in 30 s steps, 0:30 to 5:00, and Off below', async () => {
  const { stepRest } = await import('../src/logic.ts');
  assert.equal(stepRest(120, 1), 150);
  assert.equal(stepRest(120, -1), 90);
  assert.equal(stepRest(30, -1), 0);
  assert.equal(stepRest(0, -1), 0);
  assert.equal(stepRest(0, 1), 30);
  assert.equal(stepRest(300, 1), 300);
  assert.equal(stepRest(45, 1), 60);
  assert.equal(stepRest(45, -1), 30);
});

test('Next up names the next set, then the next exercise', async () => {
  const { nextUp } = await import('../src/logic.ts');
  const wk: Workout = {
    id: 'x', name: 'Push', routineId: null, startedAt: 0, finishedAt: null, note: '',
    exercises: [
      { exerciseId: 'bench', sets: [{ weight: 50, reps: 8, done: true }, { weight: 50, reps: 8, done: false }] },
      { exerciseId: 'lateral', sets: [{ weight: 5, reps: 10, done: false }] },
    ],
  };
  const names = (id: string) => ({ bench: 'Bench Press', lateral: 'Lateral Raises' })[id] ?? id;
  assert.equal(nextUp(wk, 0, 0, names).subtitle, 'Set 2 next · first time');
  const prev = (id: string) => (id === 'bench' ? [{ weight: 50, reps: 8, done: true }, { weight: 50, reps: 6, done: true }] : [{ weight: 5, reps: 10, done: true }]);
  assert.equal(nextUp(wk, 0, 0, names, prev).subtitle, 'Set 2 next · last time 50 × 6');
  assert.equal(nextUp(wk, 0, 0, names).body, 'Bench Press · Set 2 is up');
  wk.exercises[0].sets[1].done = true;
  assert.equal(nextUp(wk, 0, 1, names, prev).subtitle, 'Next up: Lateral Raises · last time 5 × 10');
  wk.exercises[1].sets[0].done = true;
  assert.equal(nextUp(wk, 1, 0, names).subtitle, 'Last set done');
});

test('cardio time is typed the way you say it', async () => {
  const { parseTime } = await import('../src/logic.ts');
  assert.equal(parseTime('20'), 1200);
  assert.equal(parseTime('2030'), 1230);
  assert.equal(parseTime('130'), 90);
  assert.equal(parseTime('5'), 300);
  assert.equal(parseTime(''), 0);
});
