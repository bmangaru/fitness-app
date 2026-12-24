// Brings saved data from older versions of Lift up to date. Plain functions, tested in Node.
import { CARDIO, LIBRARY, YOURS } from './library';
import type { Data, Exercise, Muscle, Settings, SyncState } from './types';

export const DEFAULT_SETTINGS: Settings = {
  restSec: 120,
  playlistName: 'Lofi',
  weeklyGoal: 3,
  goalHistory: [],
  streakSaver: true,
  monthlyAlerts: true,
  reminder: { on: false, days: [1, 3, 5], minute: 17 * 60 },
  comebackSince: null,
  lastBackupAt: null,
  pushKey: '',
  pushDevice: '',
  icloudBackup: true,
  lastIcloudAt: null,
  icloudOffered: false,
  weightLb: null,
  weightAt: null,
};

const ROUTINES = [
  { id: 'push', name: 'Push', exerciseIds: ['bench', 'lateral', 'tricep'] },
  { id: 'pull', name: 'Pull', exerciseIds: ['pulldown', 'rows', 'bicep', 'hammer'] },
  { id: 'legs', name: 'Legs', exerciseIds: ['legpress', 'rdl', 'quad', 'hamstring'] },
];

export const NO_SYNC: SyncState = { url: '', pending: [], removed: [], lastSentAt: null, lastError: null };

export function freshData(): Data {
  return {
    version: 3,
    exercises: [...YOURS, ...LIBRARY, ...CARDIO].map((e) => ({ ...e })),
    routines: ROUTINES.map((r) => ({ ...r, exerciseIds: [...r.exerciseIds] })),
    workouts: [],
    active: null,
    rest: null,
    settings: { ...DEFAULT_SETTINGS, reminder: { ...DEFAULT_SETTINGS.reminder, days: [...DEFAULT_SETTINGS.reminder.days] } },
    medalRecord: {},
    sync: { ...NO_SYNC },
  };
}

// Version 1 had a group per exercise and no muscle or equipment.
const FROM_GROUP: Record<string, Muscle> = { push: 'chest', pull: 'back', legs: 'quads', core: 'abs', other: 'other' };

/** Adds library exercises you don't have yet, skipping any name you already have. */
function addMissing(exercises: Exercise[], more: Exercise[]) {
  const names = new Set(exercises.map((e) => e.name.toLowerCase()));
  const ids = new Set(exercises.map((e) => e.id));
  for (const e of more) if (!names.has(e.name.toLowerCase()) && !ids.has(e.id)) exercises.push({ ...e });
  return exercises;
}

/** Takes whatever was saved and returns version 3 data. Your workouts and exercises are kept. */
export function migrate(saved: any): Data {
  const base = freshData();
  if (!saved || typeof saved !== 'object') return base;
  const settings: Settings = { ...base.settings, ...(saved.settings ?? {}) };
  settings.reminder = { ...base.settings.reminder, ...(saved.settings?.reminder ?? {}) };
  if (!Array.isArray(settings.goalHistory)) settings.goalHistory = [];

  let exercises: Exercise[];
  if ((saved.version === 2 || saved.version === 3) && Array.isArray(saved.exercises)) {
    exercises = [...saved.exercises];
  } else {
    const yours = new Map(YOURS.map((e) => [e.id, e]));
    exercises = (saved.exercises ?? []).map((e: any) => {
      const known = yours.get(e.id);
      // Your Shortcut exercises get their muscle and equipment; "Bench Press" becomes "Bench Press (Barbell)".
      const name = known && e.name === 'Bench Press' ? known.name : e.name;
      return {
        id: e.id,
        name,
        muscle: e.muscle ?? known?.muscle ?? FROM_GROUP[e.group] ?? 'other',
        equipment: e.equipment ?? known?.equipment ?? 'other',
        cue: e.cue ?? '',
        restSec: e.restSec ?? null,
      } as Exercise;
    });
    addMissing(exercises, LIBRARY);
  }
  // Version 3 adds cardio.
  if (saved.version !== 3) addMissing(exercises, CARDIO);

  return {
    version: 3,
    exercises,
    routines: Array.isArray(saved.routines) ? saved.routines : base.routines,
    workouts: Array.isArray(saved.workouts) ? saved.workouts : [],
    active: saved.active ?? null,
    rest: saved.rest ?? null,
    settings,
    medalRecord: saved.medalRecord ?? {},
    sync: { ...NO_SYNC, ...(saved.sync ?? {}) },
  };
}
