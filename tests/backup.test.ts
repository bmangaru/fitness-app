import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backupName, makeBackup, readBackup } from '../src/backup.ts';
import { freshData } from '../src/migrate.ts';

test('A backup round-trips, without the sheet key, and keeps this phone’s sheet', () => {
  const a = freshData();
  a.workouts = [{ id: 'w1', name: 'Push', routineId: null, startedAt: 1, finishedAt: 2, note: '', offDay: true, exercises: [{ exerciseId: 'bench', feel: 'easy', sets: [{ weight: 100, reps: 8, done: true }] }] }];
  a.sync = { ...a.sync, url: 'https://script.google.com/x', key: 'secret' };
  a.settings = { ...a.settings, pushKey: 'abcdef0123456789abcdef0123456789', pushDevice: 'dev1dev1' };
  const text = makeBackup(a, 1000);
  assert.ok(!text.includes('secret'));
  assert.ok(!text.includes('script.google.com'));
  assert.ok(!text.includes('abcdef0123456789abcdef0123456789'));
  const here = freshData();
  here.sync = { ...here.sync, url: 'https://mine', key: 'k2' };
  const r = readBackup(text, here);
  assert.equal(r.workouts, 1);
  assert.equal(r.savedAt, 1000);
  assert.equal(r.data.workouts[0].exercises[0].feel, 'easy');
  assert.equal(r.data.sync.key, 'k2');
  assert.equal(r.data.settings.pushKey, here.settings.pushKey);
  assert.throws(() => readBackup('{"hello":1}', here), /isn’t a Lift backup/);
  assert.throws(() => readBackup('not json', here), /isn’t a Lift backup/);
  assert.match(backupName(new Date(2026, 11, 22).getTime()), /^Lift backup 2026-12-22\.json$/);
});
