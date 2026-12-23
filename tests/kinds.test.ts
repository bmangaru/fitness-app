import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planFor, setText, shortNext, type Session } from '../src/plan.ts';
import { bestsFor, setIsPR, weekSets, workoutPRs } from '../src/progress.ts';
import { setVolume } from '../src/logic.ts';
import type { Workout } from '../src/types.ts';

const DAY = 86_400_000;
const NOW = 200 * DAY;
const s = (daysAgo: number, weight: number, reps: number[], feel: Session['feel'] = 'right'): Session => ({ at: NOW - daysAgo * DAY, sets: reps.map((r) => ({ weight, reps: r, done: true })), feel, offDay: false });
const at = { now: NOW };

test('Bodyweight: reps go up, then a set is added; weight stays 0', () => {
  const ex = { kind: 'bodyweight' as const, repMin: 8, repMax: 15 };
  const p = planFor(ex, [s(3, 0, [14, 13, 12])], at)!;
  assert.deepEqual(p.targets.map((t) => t.reps), [15, 14, 13]);
  assert.ok(p.targets.every((t) => t.weight === 0));
  const q = planFor(ex, [s(3, 0, [15, 15, 15])], at)!;
  assert.equal(q.kind, 'addSet');
  assert.deepEqual(q.targets.map((t) => t.reps), [15, 15, 15, 8]);
  assert.equal(planFor(ex, [s(3, 0, [10, 10, 10], 'easy')], at)!.targets[0].reps, 12);
});

test('Assisted: less help is moving up, never below none; getting back in adds help', () => {
  const ex = { kind: 'assisted' as const, repMin: 6, repMax: 10, step: 5 };
  const p = planFor(ex, [s(3, -40, [10, 10, 10])], at)!;
  assert.deepEqual(p.targets.map((t) => t.weight), [-35, -35, -35]);
  assert.match(p.note, /down to 35 lb of help/);
  assert.deepEqual(planFor(ex, [s(3, -5, [10, 10])], at)!.targets.map((t) => t.weight), [0, 0]);
  assert.equal(planFor(ex, [s(30, -40, [8])], at)!.targets[0].weight, -50);
});

test('Records: less help beats more help; bodyweight counts reps; volume ignores both', () => {
  const w = (id: string, at: number, weight: number, reps: number): Workout => ({ id, name: 'X', routineId: null, startedAt: at, finishedAt: at + 1, note: '', exercises: [{ exerciseId: 'e', sets: [{ weight, reps, done: true }] }] });
  const hist = [w('a', 1, -40, 8)];
  const b = bestsFor(hist, 'e');
  assert.equal(b.heaviest, -40);
  assert.ok(setIsPR({ weight: -35, reps: 6, done: true }, b));
  assert.ok(!setIsPR({ weight: -45, reps: 10, done: true }, b));
  const pr = workoutPRs(w('b', 5, -35, 6), [...hist, w('b', 5, -35, 6)]);
  assert.equal(pr[0].kind, 'weight');
  const bw = [w('c', 1, 0, 12)];
  assert.ok(setIsPR({ weight: 0, reps: 13, done: true }, bestsFor(bw, 'e')));
  assert.equal(workoutPRs(w('d', 5, 0, 14), [...bw, w('d', 5, 0, 14)])[0].kind, 'reps');
  assert.equal(setVolume({ weight: -40, reps: 10 }), 0);
});

test('Set text and next-time line per weight type', () => {
  assert.equal(setText({ weight: 110, reps: 10 }), '110 × 10');
  assert.equal(setText({ weight: 0, reps: 12 }, 'bodyweight'), '12 reps');
  assert.equal(setText({ weight: -35, reps: 6 }, 'assisted'), '35 help × 6');
  assert.equal(shortNext({ kind: 'bodyweight', repMin: 8, repMax: 15 }, [{ weight: 0, reps: 10, done: true }], 'right', []), '11 reps');
});

test('Sets this week per muscle, with nudges', () => {
  const now = new Date(2026, 11, 23, 12).getTime(); // a Wednesday
  const ex = [{ id: 'bench', muscle: 'chest' as const }, { id: 'row', muscle: 'back' as const }, { id: 'squat', muscle: 'quads' as const }];
  const w = (id: string, daysAgo: number, exerciseId: string, n: number): Workout => ({ id, name: 'X', routineId: null, startedAt: now - daysAgo * DAY, finishedAt: now - daysAgo * DAY + 1, note: '', exercises: [{ exerciseId, sets: Array.from({ length: n }, () => ({ weight: 50, reps: 10, done: true })) }] });
  const r = weekSets([w('a', 1, 'bench', 9), w('b', 2, 'row', 3), w('c', 12, 'squat', 4)], ex, now);
  assert.equal(r.byMuscle.chest, 9);
  assert.equal(r.byMuscle.back, 3);
  assert.equal(r.byMuscle.quads, undefined);
  assert.equal(r.total, 12);
  assert.ok(r.nudges.some((n) => /Legs: nothing in 12 days/.test(n.text)));
  assert.ok(r.nudges.some((n) => /Pull is behind Push/.test(n.text)));
});

import { exerciseHistory, historySummary } from '../src/history.ts';
import { notesSummary, stepNote, isNumberNote } from '../src/notes.ts';

test('Exercise history: newest first, PR when the top beats every earlier session', () => {
  const w = (id: string, at: number, weight: number, reps: number[]): Workout => ({ id, name: 'X', routineId: null, startedAt: at, finishedAt: at + 1, note: '', exercises: [{ exerciseId: 'e', feel: 'right', sets: reps.map((r) => ({ weight, reps: r, done: true })) }] });
  const ws = [w('c', 30, 110, [8]), w('b', 20, 100, [12]), w('a', 10, 105, [10])];
  const h = exerciseHistory(ws, 'e');
  assert.deepEqual(h.map((x) => x.workoutId), ['c', 'b', 'a']);
  assert.deepEqual(h.map((x) => x.pr), [true, false, false]);
  const sum = historySummary(h)!;
  assert.equal(sum.change, 5);
  assert.equal(sum.count, 3);
  const a = exerciseHistory([w('y', 20, -35, [6]), w('x', 10, -40, [10])], 'e', 'assisted');
  assert.equal(a[0].pr, true);
});

test('Setup notes', () => {
  assert.equal(notesSummary([{ label: 'Seat', value: '4' }, { label: 'Knee pad', value: '3' }]), 'Seat 4 · Knee pad 3');
  assert.equal(notesSummary([]), '');
  assert.equal(stepNote('4', 1), '5');
  assert.equal(stepNote('0', -1), '0');
  assert.ok(isNumberNote('2.5'));
  assert.ok(!isNumberNote('Wide bar'));
});
