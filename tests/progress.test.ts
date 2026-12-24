import assert from 'node:assert/strict';
import { test } from 'node:test';
import { migrate } from '../src/migrate.ts';
import {
  allMedalProgress,
  medalStats,
  bestsFor,
  diffMedals,
  dotSize,
  goalForWeek,
  medalProgress,
  MEDALS,
  monthNameFor,
  monthProgress,
  nextMedals,
  setIsPR,
  setWeeklyGoal,
  typicalDay,
  weekKey,
  weekReview,
  weekRing,
  weekStreak,
  workoutPRs,
} from '../src/progress.ts';
import type { Settings, Workout } from '../src/types.ts';

const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();
let n = 0;
const w = (ms: number, sets: [number, number][], opts: Partial<Workout> = {}): Workout => ({
  id: `w${n++}`,
  name: 'Pull',
  routineId: null,
  startedAt: ms,
  finishedAt: ms + 3600_000,
  note: '',
  exercises: [{ exerciseId: 'pulldown', sets: sets.map(([weight, reps]) => ({ weight, reps, done: true })) }],
  ...opts,
});
const settings = (goal = 3): Settings => ({
  restSec: 120,
  playlistName: 'Lofi',
  weeklyGoal: goal,
  goalHistory: [],
  streakSaver: true,
  monthlyAlerts: true,
  reminder: { on: false, days: [], minute: 0 },
  comebackSince: null,
  lastBackupAt: null,
  pushKey: '',
  pushDevice: '',
  icloudBackup: true,
  lastIcloudAt: null,
  icloudOffered: false,
  weightLb: null,
  weightAt: null,
});

// Sunday Dec 20 2026 starts the week of Mon Dec 21.
const NOW = at(2026, 12, 23);

test('weeks run Sunday to Saturday', () => {
  assert.equal(weekKey(at(2026, 12, 21)), '2026-12-20');
  assert.equal(weekKey(at(2026, 12, 26)), '2026-12-20');
  assert.equal(weekKey(at(2026, 12, 27)), '2026-12-27');
});

test('weekly ring counts this week, can pass 100%', () => {
  const ws = [w(at(2026, 12, 21), [[80, 10]]), w(at(2026, 12, 22), [[80, 10]])];
  const r = weekRing(ws, settings(3), NOW);
  assert.deepEqual([r.done, r.goal, r.left, r.closed], [2, 3, 1, false]);
  assert.equal(weekRing([...ws, w(at(2026, 12, 23), [[1, 1]]), w(at(2026, 12, 23, 18), [[1, 1]])], settings(3), NOW).pct, 133);
});

test('streak counts whole weeks, and this week does not break it until it ends', () => {
  const ws = [
    // two weeks ago: 3 (met), last week: 3 (met), this week: 1 so far
    w(at(2026, 12, 7), [[1, 1]]), w(at(2026, 12, 9), [[1, 1]]), w(at(2026, 12, 11), [[1, 1]]),
    w(at(2026, 12, 14), [[1, 1]]), w(at(2026, 12, 16), [[1, 1]]), w(at(2026, 12, 18), [[1, 1]]),
    w(at(2026, 12, 21), [[1, 1]]),
  ];
  const s = weekStreak(ws, settings(3), NOW);
  assert.equal(s.current, 2);
  assert.equal(s.longest, 2);
  // A missed week ends it, but the best is kept.
  const later = weekStreak(ws, settings(3), at(2027, 1, 6));
  assert.equal(later.current, 0);
  assert.equal(later.longest, 2);
});

test('a new goal only applies from this week on', () => {
  let st = settings(3);
  st = setWeeklyGoal(st, 2, NOW);
  assert.equal(goalForWeek(st, '2026-12-13'), 3);
  assert.equal(goalForWeek(st, '2026-12-20'), 2);
  assert.equal(goalForWeek(st, '2027-01-03'), 2);
});

test('PRs need history, and added workouts never set or count as records', () => {
  const first = w(at(2026, 12, 7), [[80, 10]]);
  assert.equal(workoutPRs(first, [first]).length, 0); // first time: a baseline, not a record
  const second = w(at(2026, 12, 9), [[85, 9]]);
  const all = [second, first];
  assert.deepEqual(workoutPRs(second, all).map((p) => p.kind), ['weight']);
  const best = bestsFor(all, 'pulldown');
  assert.equal(setIsPR({ weight: 85, reps: 10, done: true }, best), true); // better 1RM
  assert.equal(setIsPR({ weight: 80, reps: 8, done: true }, best), false);
  const manual = w(at(2026, 12, 10), [[200, 5]], { manual: true });
  assert.equal(workoutPRs(manual, [manual, ...all]).length, 0);
  assert.equal(bestsFor([manual, ...all], 'pulldown').heaviest, 85);
});

test('medal tiers and progress text', () => {
  const regular = MEDALS.find((m) => m.id === 'workouts')!;
  const p = medalProgress(regular, 7);
  assert.equal(p.tier, 'bronze');
  assert.equal(p.next, 25);
  assert.equal(p.toGoText, '18 workouts to go');
  const time = MEDALS.find((m) => m.id === 'time')!;
  assert.equal(medalProgress(time, 5400).progressText, '1 hr 30 min / 5 hr');
});

test('new tiers are found once, and a deleted workout steps the record back', () => {
  const ws = Array.from({ length: 5 }, (_, i) => w(at(2026, 12, 1 + i), [[100, 10]]));
  const st = settings(3);
  const first = diffMedals(allMedalProgress(ws, st, NOW), {});
  assert.ok(first.newlyEarned.some((e) => e.id === 'workouts' && e.earnedTier === 'bronze'));
  const again = diffMedals(allMedalProgress(ws, st, NOW), first.record);
  assert.equal(again.newlyEarned.length, 0);
  const fewer = diffMedals(allMedalProgress(ws.slice(1), st, NOW), first.record);
  assert.equal(fewer.record.workouts.tierIndex, -1);
  const back = diffMedals(allMedalProgress(ws, st, NOW), fewer.record);
  assert.ok(back.newlyEarned.some((e) => e.id === 'workouts'));
});

test('Next medals lists what this workout moved, closest first', () => {
  const st = settings(3);
  const before = [w(at(2026, 12, 21), [[100, 10]])];
  const after = [w(at(2026, 12, 22), [[100, 10]]), ...before];
  const rows = nextMedals(allMedalProgress(before, st, NOW), allMedalProgress(after, st, NOW));
  assert.ok(rows.length > 0 && rows.length <= 3);
  assert.ok(rows.every((r) => r.added > 0 || r.unlocked));
});

test('monthly medal: 4 / 8 / 12 / 16 workouts, names rotate by year', () => {
  const ws = Array.from({ length: 9 }, (_, i) => w(at(2026, 12, 1 + i), [[1, 1]]));
  const p = monthProgress(ws, '2026-12');
  assert.equal(p.tier, 'silver');
  assert.equal(p.name, 'Snow Day');
  assert.equal(monthNameFor(2027, 11), 'Holiday Iron');
  assert.equal(monthNameFor(2031, 11), 'Snow Day');
});

test('calendar dots are sized against your typical day', () => {
  const vols = { '2026-12-01': 5000, '2026-12-02': 10000, '2026-12-03': 15000 };
  const t = typicalDay(vols, '2026-12-31');
  assert.equal(t, 10000);
  assert.ok(dotSize(5000, t) < dotSize(10000, t));
  assert.ok(dotSize(10000, t) < dotSize(30000, t));
  assert.equal(dotSize(0, t), 0);
});

test('week in review compares volume with last week', () => {
  const ws = [w(at(2026, 12, 15), [[100, 10]]), w(at(2026, 12, 21), [[110, 10]])];
  const r = weekReview(ws, NOW);
  assert.deepEqual(r.change, { kind: 'up', pct: 10 });
  assert.equal(r.thisWeek.workouts, 1);
});

test('old saved data moves to version 3 and keeps its history', () => {
  const old = {
    exercises: [
      { id: 'bench', name: 'Bench Press', group: 'push', cue: '', restSec: null },
      { id: 'custom1', name: 'Cable Fly', group: 'push', cue: '', restSec: 90 },
    ],
    routines: [{ id: 'push', name: 'Push', exerciseIds: ['bench'] }],
    workouts: [w(at(2026, 12, 21), [[50, 8]])],
    settings: { restSec: 90, playlistName: 'Lofi' },
  };
  const d = migrate(old);
  assert.equal(d.version, 3);
  assert.ok(d.exercises.some((e) => e.id === 'treadmill' && e.muscle === 'cardio'));
  assert.equal(d.sync.url, '');
  const bench = d.exercises.find((e) => e.id === 'bench')!;
  assert.equal(bench.name, 'Bench Press (Barbell)');
  assert.equal(bench.muscle, 'chest');
  assert.equal(d.exercises.find((e) => e.id === 'custom1')!.muscle, 'chest');
  assert.equal(d.settings.restSec, 90);
  assert.equal(d.settings.weeklyGoal, 3);
  assert.equal(d.workouts.length, 1);
  assert.ok(d.exercises.length > 50);
  // No duplicate names after adding the library.
  const names = d.exercises.map((e) => e.name.toLowerCase());
  assert.equal(new Set(names).size, names.length);
});

test('saving a workout records new tiers once and keeps History newest first', async () => {
  const { addWorkout } = await import('../src/progress.ts');
  let d = { workouts: Array.from({ length: 4 }, (_, i) => w(at(2026, 12, 1 + i), [[100, 10]])), settings: settings(3), medalRecord: {} as any };
  const older = w(at(2026, 11, 30), [[100, 10]]);
  const r = addWorkout(d, older, NOW);
  assert.ok(r.newlyEarned.some((e) => e.id === 'workouts' && e.earnedTier === 'bronze'));
  assert.equal(r.data.workouts[r.data.workouts.length - 1].id, older.id);
  const again = addWorkout(r.data, w(at(2026, 12, 22), [[1, 1]]), NOW);
  assert.ok(!again.newlyEarned.some((e) => e.id === 'workouts'));
});

test('version 2 data gains cardio and keeps its own exercises', () => {
  const v2 = { version: 2, exercises: [{ id: 'bench', name: 'Bench Press (Barbell)', muscle: 'chest', equipment: 'barbell', cue: '', restSec: null }], routines: [], workouts: [], settings: {} };
  const d = migrate(v2);
  assert.equal(d.exercises.length, 7);
  assert.ok(d.exercises.find((e) => e.id === 'stair-climber')!.track!.distance === false);
});

test('cardio rounds: pace and distance records, and the Lock Screen line', async () => {
  const { nextUp, cardioSummary, paceOf } = await import('../src/logic.ts');
  const run = (ms: number, seconds: number, miles: number): Workout => ({
    id: `c${n++}`, name: 'Cardio', routineId: null, startedAt: ms, finishedAt: ms + seconds * 1000, note: '',
    exercises: [{ exerciseId: 'treadmill', sets: [{ weight: 0, reps: 0, seconds, miles, done: true }] }],
  });
  const first = run(at(2026, 12, 1), 1200, 1.5);
  const second = run(at(2026, 12, 3), 1200, 1.6);
  assert.equal(paceOf({ seconds: 1200, miles: 1.6 }), 750);
  assert.deepEqual(workoutPRs(second, [second, first]).map((p) => p.kind), ['distance']);
  const faster = run(at(2026, 12, 5), 1080, 1.6);
  assert.deepEqual(workoutPRs(faster, [faster, second, first]).map((p) => p.kind), ['pace']);
  assert.equal(workoutPRs(first, [first]).length, 0);
  assert.equal(cardioSummary(second.exercises[0].sets), '20:00 · 1.6 mi');
  const wk: Workout = { ...second, finishedAt: null, exercises: [{ exerciseId: 'treadmill', sets: [{ weight: 0, reps: 0, seconds: 600, done: true }, { weight: 0, reps: 0, seconds: 600, done: false }] }] };
  const line = nextUp(wk, 0, 0, () => 'Treadmill', () => [{ weight: 0, reps: 0, seconds: 1200, miles: 1.5, done: true }]);
  assert.equal(line.subtitle, 'Set 2 next · last time 20:00 · 1.5 mi');
  // Cardio counts as a workout but adds no lifted volume.
  const st = medalStats([faster, second, first], settings(3), NOW);
  assert.equal(st.workouts, 3);
  assert.equal(st.volume, 0);
  assert.equal(st.prs, 2);
});

test('sheet sync queues new, edited and deleted workouts', async () => {
  const { queueChanges, signatures, sheetWorkout } = await import('../src/sync.ts');
  const { freshData } = await import('../src/migrate.ts');
  const d = freshData();
  const ex = d.exercises[0];
  const w = { id: 'w1', name: 'Push', startedAt: 1, finishedAt: 2, routineId: null, note: '', exercises: [{ exerciseId: ex.id, sets: [{ weight: 100, reps: 5, done: true }, { weight: 0, reps: 0, done: false }] }] } as any;
  const sync = { url: 'x', pending: [], removed: [], lastSentAt: null, lastError: null };
  const before = signatures([], d.exercises);
  let r = queueChanges(sync, before, [w], d.exercises);
  assert.deepEqual(r.sync.pending, ['w1']);
  assert.equal(sheetWorkout(w, d.exercises).exercises[0].sets.length, 1);
  const again = queueChanges({ ...sync }, r.after, [w], d.exercises);
  assert.deepEqual(again.sync.pending, []);
  const edited = { ...w, note: 'felt strong' };
  assert.deepEqual(queueChanges({ ...sync }, r.after, [edited], d.exercises).sync.pending, ['w1']);
  const gone = queueChanges({ ...sync, pending: ['w1'] }, r.after, [], d.exercises);
  assert.deepEqual(gone.sync.pending, []);
  assert.deepEqual(gone.sync.removed, ['w1']);
});

test('a saved workout compares with last time, and deleting it lists what it takes back', async () => {
  const P = await import('../src/progress.ts');
  const { freshData } = await import('../src/migrate.ts');
  const d = freshData();
  const now = Date.now();
  const mk = (id: string, at: number, w: number, r: number) => ({ id, name: 'Push', startedAt: at, finishedAt: at + 3600e3, routineId: null, note: '', exercises: [{ exerciseId: 'bench', sets: [{ weight: w, reps: r, done: true }] }] }) as any;
  const old = mk('a', now - 9 * 864e5, 135, 8);
  const today = mk('b', now - 60e3, 140, 8);
  const ws = [today, old];
  assert.equal(P.compareToLast(today, ws, 'bench').line, 'Best set 140 × 8 · up 5 lb from last time');
  assert.equal(P.compareToLast(today, ws, 'bench').up, true);
  assert.match(P.compareToLast(old, ws, 'bench').line, /first time logged/);
  const impact = P.deletionImpact(ws, { ...d.settings, weeklyGoal: 3, goalHistory: [] }, 'b', () => 'Bench');
  assert.ok(impact.lines.some((l) => l.kind === 'record'));
  assert.ok(impact.lines.some((l) => l.kind === 'week' && l.change.startsWith('1 of')));
});
