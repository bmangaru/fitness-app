// A backup of everything in Lift as one file, and reading it back. Plain functions, tested in Node.
import { migrate } from './migrate';
import type { Data } from './types';

export const BACKUP_KIND = 'lift-backup';

export type BackupFile = { kind: typeof BACKUP_KIND; version: 1; savedAt: number; data: Omit<Data, 'sync' | 'rest'> };

/**
 * The backup's contents. The Google Sheet link and its secret key stay on this phone (they're
 * not written into the file), and so does a running rest timer.
 */
export function makeBackup(data: Data, now = Date.now()): string {
  const { sync, rest, ...kept } = data;
  // The push server key stays on this phone too.
  const file: BackupFile = { kind: BACKUP_KIND, version: 1, savedAt: now, data: { ...kept, settings: { ...kept.settings, pushKey: '', pushDevice: '', lastIcloudAt: null, icloudOffered: true } } };
  return JSON.stringify(file);
}

/** "Lift backup 2026-12-22.json" */
export function backupName(now = Date.now()) {
  const d = new Date(now);
  return `Lift backup ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}.json`;
}

export type Restored = { data: Data; savedAt: number; workouts: number };

/** Reads a backup file. Keeps this phone's Google Sheet connection. Throws a plain message when it isn't a Lift backup. */
export function readBackup(text: string, current: Data): Restored {
  let file: any;
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error('That file isn’t a Lift backup.');
  }
  if (!file || file.kind !== BACKUP_KIND || typeof file.data !== 'object' || !Array.isArray(file.data?.workouts)) throw new Error('That file isn’t a Lift backup.');
  const data = migrate({ ...file.data, rest: null, sync: current.sync });
  const settings = { ...data.settings, pushKey: current.settings.pushKey, pushDevice: current.settings.pushDevice, icloudBackup: current.settings.icloudBackup, lastIcloudAt: current.settings.lastIcloudAt, icloudOffered: true };
  return { data: { ...data, settings, sync: current.sync, rest: null }, savedAt: Number(file.savedAt) || 0, workouts: data.workouts.length };
}
