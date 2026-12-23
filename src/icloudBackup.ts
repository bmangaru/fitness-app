// Automatic backups to iCloud Drive › Lift: the same file as "Save a backup", written after
// workouts. It's your own iCloud; nothing goes anywhere else. The sheet and push keys stay out.
import { icloud } from '../modules/lift-rest';
import { makeBackup, readBackup } from './backup';
import type { Data } from './types';

export const ICLOUD_FILE = 'Lift backup.json';

export async function saveToIcloud(data: Data): Promise<string> {
  if (!icloud.available()) return 'iCloud Drive is off on this iPhone';
  return icloud.write(ICLOUD_FILE, makeBackup(data));
}

/** The iCloud backup, ready to restore, or null (none, iCloud off, or not a Lift backup). */
export async function loadFromIcloud(current: Data) {
  if (!icloud.available()) return null;
  const text = await icloud.read(ICLOUD_FILE);
  if (!text) return null;
  try {
    return readBackup(text, current);
  } catch {
    return null;
  }
}
