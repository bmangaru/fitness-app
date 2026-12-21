export type Group = 'push' | 'pull' | 'legs' | 'core' | 'other';

export type Exercise = {
  id: string;
  name: string;
  group: Group;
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
};

/** The rest countdown under a set that was just ticked. */
export type Rest = {
  exerciseIndex: number;
  setIndex: number;
  endsAt: number;
  totalSec: number;
};

export type Settings = {
  restSec: number;
  playlistName: string;
};

export type Data = {
  version: 1;
  exercises: Exercise[];
  routines: Routine[];
  /** Finished workouts, newest first. */
  workouts: Workout[];
  /** The workout in progress, kept safe if the app closes. */
  active: Workout | null;
  rest: Rest | null;
  settings: Settings;
};
