export type Group = 'push' | 'pull' | 'legs' | 'core' | 'other';

export type Muscle = 'chest' | 'shoulders' | 'triceps' | 'back' | 'biceps' | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'abs' | 'other';

export type Equipment = 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'bodyweight' | 'ezbar' | 'other';

export type Exercise = {
  id: string;
  name: string;
  /** The main muscle worked. The group (Push / Pull / Legs / Core) and colour follow from it. */
  muscle: Muscle;
  equipment: Equipment;
  /** Your standing cue, shown under the name every time ("Seat one down from top"). */
  cue: string;
  /** Rest after each set, in seconds. null = use the default from Setup. */
  restSec: number | null;
};

export type Routine = {
  id: string;
  name: string;
  exerciseIds: string[];
};

export type SetEntry = {
  /** Pounds. */
  weight: number;
  reps: number;
  done: boolean;
  /** When ✓ was tapped (ms). */
  doneAt?: number;
};

export type WorkoutExercise = {
  exerciseId: string;
  sets: SetEntry[];
};

export type Workout = {
  id: string;
  name: string;
  routineId: string | null;
  startedAt: number;
  /** null while it's still going. */
  finishedAt: number | null;
  /** Today's note: "Felt tired, didn't go well". */
  note: string;
  exercises: WorkoutExercise[];
  /** Added afterwards ("Add a past workout"). Counts for workouts, streaks and volume, never for PRs. */
  manual?: boolean;
};

/** The rest countdown under a set that was just ticked. */
export type Rest = {
  exerciseIndex: number;
  setIndex: number;
  endsAt: number;
  totalSec: number;
};

export type Reminder = {
  on: boolean;
  /** 0 = Sunday … 6 = Saturday. */
  days: number[];
  /** Minutes after midnight. */
  minute: number;
};

export type Settings = {
  restSec: number;
  playlistName: string;
  /** Workouts a week. */
  weeklyGoal: number;
  /** When the goal changed, so past weeks keep the goal they were judged by. week = Sunday "YYYY-MM-DD". */
  goalHistory: { week: string; goal: number }[];
  streakSaver: boolean;
  monthlyAlerts: boolean;
  reminder: Reminder;
};

/** Medals earned so far: { [medalId]: { tierIndex, dates: [ISO per tier] } }. Only used to spot new tiers. */
export type MedalRecord = Record<string, { tierIndex: number; dates: string[] }>;

export type Data = {
  version: 2;
  exercises: Exercise[];
  routines: Routine[];
  /** Finished workouts, newest first. */
  workouts: Workout[];
  /** The workout in progress, kept safe if the app closes. */
  active: Workout | null;
  rest: Rest | null;
  settings: Settings;
  medalRecord: MedalRecord;
};
