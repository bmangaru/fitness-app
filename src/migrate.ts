// Brings saved data from older versions of Lift up to date. Plain functions, tested in Node.
import { LIBRARY, YOURS } from './library';
import type { Data, Exercise, Muscle, Settings } from './types';

export const DEFAULT_SETTINGS: Settings = {
  restSec: 120,
  playlistName: 'Lofi',
  weeklyGoal: 3,
  goalHistory: [],
  streakSaver: true,
  monthlyAlerts: true,
  reminder: { on: false, days: [1, 3, 5], minute: 17 * 60 },
};

const ROUTINES = [
  { id: 'push', name: 'Push', exerciseIds: ['bench', 'lateral', 'tricep'] },
  { id: 'pull', name: 'Pull', exerciseIds: ['pulldown', 'rows', 'bicep', 'hammer'] },
  { id: 'legs', name: 'Legs', exerciseIds: ['legpress', 'rdl', 'quad', 'hamstring'] },
];

export function freshData(): Data {
  return {
    version: 2,
    exercises: [...YOURS, ...LIBRARY].map((e) => ({ ...e })),
    routines: ROUTINES.map((r) => ({ ...r, exerciseIds: [...r.exerciseIds] })),
    workouts: [],
    active: null,
    rest: null,
    settings: { ...DEFAULT_SETTINGS, reminder: { ...DEFAULT_SETTINGS.reminder, days: [...DEFAULT_SETTINGS.reminder.days] } },
    medalRecord: {},
  };
}

// Version 1 had a group per exercise and no muscle or equipment.
const FROM_GROUP: Record<string, Muscle> = { push: 'chest', pull: 'back', legs: 'quads', core: 'abs', other: 'other' };

/** Takes whatever was saved and returns version 2 data. Your workouts and exercises are kept. */
export function migrate(saved: any): Data {
  const base = freshData();
  if (!saved || typeof saved !== 'object') return base;
  const settings: Settings = { ...base.settings, ...(saved.settings ?? {}) };
  settings.reminder = { ...base.settings.reminder, ...(saved.settings?.reminder ?? {}) };
  if (!Array.isArray(settings.goalHistory)) settings.goalHistory = [];

  let exercises: Exercise[];
  if (saved.version === 2 && Array.isArray(saved.exercises)) {
    exercises = saved.exercises;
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
    // Add the library, skipping any name you already have.
    const names = new Set(exercises.map((e) => e.name.toLowerCase()));
    const ids = new Set(exercises.map((e) => e.id));
    for (const e of LIBRARY) if (!names.has(e.name.toLowerCase()) && !ids.has(e.id)) exercises.push({ ...e });
  }

  return {
    version: 2,
    exercises,
    routines: Array.isArray(saved.routines) ? saved.routines : base.routines,
    workouts: Array.isArray(saved.workouts) ? saved.workouts : [],
    active: saved.active ?? null,
    rest: saved.rest ?? null,
    settings,
    medalRecord: saved.medalRecord ?? {},
  };
}
