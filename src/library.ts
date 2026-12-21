// The exercise list: your own exercises plus the library you picked from the review sheet.
import type { Equipment, Exercise, Group, Muscle, Track } from './types';

export const MUSCLES: Record<Muscle, { label: string; group: Group }> = {
  chest: { label: 'Chest', group: 'push' },
  shoulders: { label: 'Shoulders', group: 'push' },
  triceps: { label: 'Triceps', group: 'push' },
  back: { label: 'Back', group: 'pull' },
  biceps: { label: 'Biceps', group: 'pull' },
  quads: { label: 'Quads', group: 'legs' },
  hamstrings: { label: 'Hamstrings', group: 'legs' },
  glutes: { label: 'Glutes', group: 'legs' },
  calves: { label: 'Calves', group: 'legs' },
  abs: { label: 'Abs', group: 'core' },
  cardio: { label: 'Cardio', group: 'cardio' },
  other: { label: 'Other', group: 'other' },
};

/** In the order they show in filters and forms. */
export const MUSCLE_ORDER: Muscle[] = ['chest', 'shoulders', 'triceps', 'back', 'biceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs', 'cardio', 'other'];

export const GROUP_MUSCLES: { group: Group; muscles: Muscle[] }[] = [
  { group: 'push', muscles: ['chest', 'shoulders', 'triceps'] },
  { group: 'pull', muscles: ['back', 'biceps'] },
  { group: 'legs', muscles: ['quads', 'hamstrings', 'glutes', 'calves'] },
  { group: 'core', muscles: ['abs'] },
  { group: 'cardio', muscles: ['cardio'] },
  { group: 'other', muscles: ['other'] },
];

export const EQUIPMENT: Record<Equipment, string> = {
  barbell: 'Barbell',
  dumbbell: 'Dumbbell',
  cable: 'Cable',
  machine: 'Machine',
  bodyweight: 'Bodyweight',
  ezbar: 'EZ Bar',
  other: 'Other',
  treadmill: 'Treadmill',
  bike: 'Bike',
  elliptical: 'Elliptical',
  stairs: 'Stair Climber',
  rowing: 'Rowing',
  outdoors: 'Outdoors',
};
/** Equipment for lifting. */
export const EQUIPMENT_ORDER: Equipment[] = ['barbell', 'dumbbell', 'cable', 'machine', 'bodyweight', 'ezbar', 'other'];
/** Machines for cardio. */
export const CARDIO_MACHINES: Equipment[] = ['treadmill', 'bike', 'elliptical', 'stairs', 'rowing', 'outdoors'];

export const isCardio = (e?: Pick<Exercise, 'muscle'> | null) => e?.muscle === 'cardio';

/** What a machine logs besides time, to start with (each can be switched on or off). A stair climber has no distance. */
export function defaultTrack(machine: Equipment): Track {
  switch (machine) {
    case 'stairs':
      return { distance: false, level: true, calories: true };
    case 'outdoors':
      return { distance: true, level: false, calories: false };
    case 'rowing':
      return { distance: true, level: false, calories: true };
    default:
      return { distance: true, level: true, calories: true };
  }
}

/** The label for "level" on each machine. */
export const levelLabel = (machine?: Equipment) => (machine === 'treadmill' ? 'Incline' : machine === 'stairs' ? 'Floors' : 'Level');

export const groupOf = (e?: Pick<Exercise, 'muscle'>): Group => MUSCLES[e?.muscle ?? 'other']?.group ?? 'other';

/** "Chest · Machine" */
export const exerciseSub = (e: Exercise) => `${MUSCLES[e.muscle]?.label ?? 'Other'} · ${EQUIPMENT[e.equipment] ?? 'Other'}`;

const x = (id: string, name: string, muscle: Muscle, equipment: Equipment, cue = ''): Exercise => ({ id, name, muscle, equipment, cue, restSec: null });
const cardio = (id: string, name: string, machine: Equipment): Exercise => ({ id, name, muscle: 'cardio', equipment: machine, cue: '', restSec: 0, track: defaultTrack(machine) });

/** Cardio, one per machine. */
export const CARDIO: Exercise[] = [
  cardio('treadmill', 'Treadmill', 'treadmill'),
  cardio('bike', 'Bike', 'bike'),
  cardio('elliptical', 'Elliptical', 'elliptical'),
  cardio('stair-climber', 'Stair Climber', 'stairs'),
  cardio('rowing', 'Rowing Machine', 'rowing'),
  cardio('run-walk', 'Run / Walk (Outdoors)', 'outdoors'),
];

/** Your exercises from the Shortcut. Ids stay the same, so their history stays with them. */
export const YOURS: Exercise[] = [
  x('bench', 'Bench Press (Barbell)', 'chest', 'barbell'),
  x('lateral', 'Lateral Raises', 'shoulders', 'dumbbell'),
  x('tricep', 'Tricep Extension', 'triceps', 'cable'),
  x('pulldown', 'Lat Pulldown', 'back', 'machine'),
  x('rows', 'Rows', 'back', 'machine', 'Push hips back · Seat one down from top'),
  x('bicep', 'Bicep Curls', 'biceps', 'machine'),
  x('hammer', 'Hammer Curls', 'biceps', 'dumbbell'),
  x('legpress', 'Leg Press', 'quads', 'machine'),
  x('rdl', 'RDL', 'hamstrings', 'dumbbell'),
  x('quad', 'Quad Extensions', 'quads', 'machine', 'Back support: 6'),
  x('hamstring', 'Hamstring Curl', 'hamstrings', 'machine'),
];

/** The library you kept from the review sheet. */
export const LIBRARY: Exercise[] = [
  x('incline-bench-press-dumbbell', "Incline Bench Press (Dumbbell)", 'chest', 'dumbbell'),
  x('chest-press-machine', "Chest Press (Machine)", 'chest', 'machine'),
  x('chest-fly-machine', "Chest Fly (Machine)", 'chest', 'machine'),
  x('cable-crossover', "Cable Crossover", 'chest', 'cable'),
  x('push-up', "Push Up", 'chest', 'bodyweight'),
  x('chest-dip', "Chest Dip", 'chest', 'bodyweight'),
  x('overhead-press-barbell', "Overhead Press (Barbell)", 'shoulders', 'barbell'),
  x('overhead-press-dumbbell', "Overhead Press (Dumbbell)", 'shoulders', 'dumbbell'),
  x('shoulder-press-machine', "Shoulder Press (Machine)", 'shoulders', 'machine'),
  x('lateral-raise-dumbbell', "Lateral Raise (Dumbbell)", 'shoulders', 'dumbbell'),
  x('lateral-raise-cable', "Lateral Raise (Cable)", 'shoulders', 'cable'),
  x('front-raise-dumbbell', "Front Raise (Dumbbell)", 'shoulders', 'dumbbell'),
  x('triceps-pushdown-cable', "Triceps Pushdown (Cable)", 'triceps', 'cable'),
  x('overhead-triceps-extension-cable', "Overhead Triceps Extension (Cable)", 'triceps', 'cable'),
  x('triceps-extension-dumbbell', "Triceps Extension (Dumbbell)", 'triceps', 'dumbbell'),
  x('triceps-extension-machine', "Triceps Extension (Machine)", 'triceps', 'machine'),
  x('close-grip-bench-press-barbell', "Close-Grip Bench Press (Barbell)", 'triceps', 'barbell'),
  x('bench-dip', "Bench Dip", 'triceps', 'bodyweight'),
  x('lat-pulldown-cable', "Lat Pulldown (Cable)", 'back', 'cable'),
  x('lat-pulldown-machine', "Lat Pulldown (Machine)", 'back', 'machine'),
  x('pull-up', "Pull Up", 'back', 'bodyweight'),
  x('chin-up', "Chin Up", 'back', 'bodyweight'),
  x('assisted-pull-up-machine', "Assisted Pull Up (Machine)", 'back', 'machine'),
  x('seated-row-cable', "Seated Row (Cable)", 'back', 'cable'),
  x('seated-row-machine', "Seated Row (Machine)", 'back', 'machine'),
  x('bent-over-row-barbell', "Bent Over Row (Barbell)", 'back', 'barbell'),
  x('one-arm-row-dumbbell', "One Arm Row (Dumbbell)", 'back', 'dumbbell'),
  x('t-bar-row', "T-Bar Row", 'back', 'machine'),
  x('deadlift-barbell', "Deadlift (Barbell)", 'back', 'barbell'),
  x('back-extension', "Back Extension", 'back', 'bodyweight'),
  x('reverse-fly-dumbbell', "Reverse Fly (Dumbbell)", 'back', 'dumbbell'),
  x('reverse-fly-machine', "Reverse Fly (Machine)", 'back', 'machine'),
  x('face-pull-cable', "Face Pull (Cable)", 'back', 'cable'),
  x('bicep-curl-barbell', "Bicep Curl (Barbell)", 'biceps', 'barbell'),
  x('bicep-curl-dumbbell', "Bicep Curl (Dumbbell)", 'biceps', 'dumbbell'),
  x('bicep-curl-cable', "Bicep Curl (Cable)", 'biceps', 'cable'),
  x('bicep-curl-machine', "Bicep Curl (Machine)", 'biceps', 'machine'),
  x('hammer-curl-dumbbell', "Hammer Curl (Dumbbell)", 'biceps', 'dumbbell'),
  x('preacher-curl-ez-bar', "Preacher Curl (EZ Bar)", 'biceps', 'ezbar'),
  x('preacher-curl-machine', "Preacher Curl (Machine)", 'biceps', 'machine'),
  x('incline-curl-dumbbell', "Incline Curl (Dumbbell)", 'biceps', 'dumbbell'),
  x('goblet-squat-dumbbell', "Goblet Squat (Dumbbell)", 'quads', 'dumbbell'),
  x('bulgarian-split-squat-dumbbell', "Bulgarian Split Squat (Dumbbell)", 'quads', 'dumbbell'),
  x('lunge-dumbbell', "Lunge (Dumbbell)", 'quads', 'dumbbell'),
  x('romanian-deadlift-dumbbell', "Romanian Deadlift (Dumbbell)", 'hamstrings', 'dumbbell'),
  x('lying-leg-curl-machine', "Lying Leg Curl (Machine)", 'hamstrings', 'machine'),
  x('seated-leg-curl-machine', "Seated Leg Curl (Machine)", 'hamstrings', 'machine'),
  x('hip-thrust-barbell', "Hip Thrust (Barbell)", 'glutes', 'barbell'),
  x('standing-calf-raise-machine', "Standing Calf Raise (Machine)", 'calves', 'machine'),
  x('seated-calf-raise-machine', "Seated Calf Raise (Machine)", 'calves', 'machine'),
  x('calf-press-on-leg-press', "Calf Press on Leg Press", 'calves', 'machine'),
  x('plank', "Plank", 'abs', 'bodyweight'),
  x('crunch', "Crunch", 'abs', 'bodyweight'),
];
