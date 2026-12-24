export type Group = 'push' | 'pull' | 'legs' | 'core' | 'cardio' | 'other';

export type Muscle = 'chest' | 'shoulders' | 'triceps' | 'back' | 'biceps' | 'quads' | 'hamstrings' | 'glutes' | 'calves' | 'abs' | 'cardio' | 'other';

export type Equipment = 'barbell' | 'dumbbell' | 'cable' | 'machine' | 'bodyweight' | 'ezbar' | 'other'
  // Cardio machines
  | 'treadmill' | 'bike' | 'elliptical' | 'stairs' | 'rowing' | 'outdoors';

/** What a cardio exercise logs besides time. */
export type Track = { distance: boolean; level: boolean; calories: boolean };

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
  /** Cardio only: which fields it logs besides time. */
  track?: Track;
  /** Rep range for "Try today" (default 8–12) and how much weight goes on when you move up (default 5 lb). */
  repMin?: number;
  repMax?: number;
  step?: number;
  /** How the weight works. Bodyweight logs reps only; assisted logs the machine's help as a
   *  negative weight, so less help is a higher number (and a record). Default 'weights'. */
  kind?: WeightKind;
  /** Setup notes ("Seat 4", "Bench angle 3"), shown in the exercise's menu. */
  notes?: SetupNote[];
  /** The plateau coach's last word on this exercise: what you chose, and when. */
  coach?: CoachState;
};

/** Plateau coach: a lighter week, a swap, or keep going as planned. */
export type CoachChoice = 'light' | 'swap' | 'keep';
export type CoachState = { choice: CoachChoice; at: number };

export type WeightKind = 'weights' | 'bodyweight' | 'assisted';

/** One saved setting. A number gets − and + buttons; anything else is a word you type. */
export type SetupNote = { label: string; value: string };

/** How an exercise felt, asked after its last set. Skipping counts as 'right'. */
export type Feel = 'easy' | 'right' | 'pushed' | 'much';

export type Routine = {
  id: string;
  name: string;
  exerciseIds: string[];
};

export type SetEntry = {
  /** Pounds. */
  weight: number;
  reps: number;
  /** Cardio rounds: time in seconds, miles, level / incline / floors, calories. Strength sets leave these out. */
  seconds?: number;
  miles?: number;
  level?: number;
  calories?: number;
  done: boolean;
  /** When ✓ was tapped (ms). */
  doneAt?: number;
};

/** Why an exercise was skipped (optional). */
export type SkipReason = 'sore' | 'injury' | 'equipment' | 'time';

/** "Skip today" on an exercise: why, a note, and how many sets it had when you skipped it. */
export type Skip = {
  reason?: SkipReason;
  /** "Left forearm, sore since Tuesday's pull day". */
  note?: string;
  /** Sets on the card when you skipped it, done ones included ("2 of 3 sets"). */
  planned: number;
  /** While the workout is going: the sets that were taken off, so Undo can put them back. */
  blank?: SetEntry[];
};

export type WorkoutExercise = {
  exerciseId: string;
  sets: SetEntry[];
  /** Your answer to "How was it?". Missing = not asked or skipped (counts as Just right). */
  feel?: Feel;
  /** Skipped today after some sets (a short session), or while the workout is going. */
  skip?: Skip;
};

/** An exercise skipped with no sets done, kept on the saved workout for Finish, History and the Sheet. */
export type SkippedExercise = { exerciseId: string; reason?: SkipReason; note?: string; planned: number };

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
  /** "Off day" switched on: targets match last time, and nothing that day lowers the plan. */
  offDay?: boolean;
  /** A ride or walk tracked with GPS (Round 20). Such a workout has no exercises. */
  outdoor?: Outdoor;
  /** Exercises skipped with nothing done (Round 22). Partly done ones stay in exercises with `skip`. */
  skipped?: SkippedExercise[];
};

export type OutdoorKind = 'ride' | 'walk';

/** One saved point of a ride or walk: lat, lng, seconds from the start, altitude (ft), speed (mph). */
export type TrackPoint = [number, number, number, number, number];

/** A finished ride or walk. Distances in miles, times in seconds. */
export type Outdoor = {
  kind: OutdoorKind;
  miles: number;
  movingSec: number;
  totalSec: number;
  climbFt: number;
  /** The highest point, or null without altitude. */
  highFt: number | null;
  avgMph: number;
  topMph: number;
  /** Walks and runs: steps, and average steps per minute while moving. */
  steps?: number;
  cadence?: number;
  /** Estimated from your weight in Setup, if it's set. */
  calories?: number;
  /** Apple Weather at the start. */
  weather?: { tempF: number; windMph: number; condition: string };
  /** The route, about one point every 10 m. */
  track: TrackPoint[];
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
  /** "Getting back in" switched on in Setup (ms). null = only after 3+ weeks off. */
  comebackSince: number | null;
  /** When a backup was last saved (ms), or null. */
  lastBackupAt: number | null;
  /** Lift's key for the push server (empty = off). Never in backups or the sheet. */
  pushKey: string;
  /** A random id for this phone on the push server. */
  pushDevice: string;
  /** Save a backup to iCloud Drive › Lift after workouts. */
  icloudBackup: boolean;
  /** When the last iCloud backup was saved (ms), or null. */
  lastIcloudAt: number | null;
  /** Already asked to restore from iCloud on this (new, empty) phone. */
  icloudOffered: boolean;
  /** Your weight (lb), for calories on rides, walks and cardio; null = not set. */
  weightLb: number | null;
  /** When the weight was last set or confirmed (ms). */
  weightAt: number | null;
};

/** Medals earned so far: { [medalId]: { tierIndex, dates: [ISO per tier] } }. Only used to spot new tiers. */
export type MedalRecord = Record<string, { tierIndex: number; dates: string[] }>;

export type SyncState = {
  /** The Google Sheet's web app link (from the script's Deploy). Empty = off. */
  url: string;
  /** Workouts waiting to be sent (offline, or the sheet was busy). */
  pending: string[];
  /** Workouts deleted in the app, waiting to be taken out of the sheet. */
  removed: string[];
  lastSentAt: number | null;
  lastError: string | null;
  /** Secret this phone sends with every update; the sheet locks to it on first contact. */
  key?: string;
};

export type Data = {
  version: 3;
  exercises: Exercise[];
  routines: Routine[];
  /** Finished workouts, newest first. */
  workouts: Workout[];
  /** The workout in progress, kept safe if the app closes. */
  active: Workout | null;
  rest: Rest | null;
  settings: Settings;
  medalRecord: MedalRecord;
  sync: SyncState;
};
