/** How an exercise is logged. */
export type ExerciseKind =
  | 'weight' // weight × reps (barbell, dumbbell, machine)
  | 'reps' // bodyweight reps
  | 'cardio' // duration + distance
  | 'time'; // duration only (planks, holds, mobility)

export const KIND_LABEL: Record<ExerciseKind, string> = {
  weight: 'Strength',
  reps: 'Bodyweight',
  cardio: 'Cardio',
  time: 'Timed',
};

export interface Exercise {
  id: string;
  name: string;
  kind: ExerciseKind;
  muscles: string[];
  equipment?: string;
  custom?: boolean;
}

/** One set. Weight is stored in kg, distance in km, duration in seconds. */
export interface SetEntry {
  id: string;
  weightKg?: number;
  reps?: number;
  durationSec?: number;
  distanceKm?: number;
  done: boolean;
  /** Drop set: done right after the set before it, with less weight and no rest. */
  drop?: boolean;
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  sets: SetEntry[];
  note?: string;
  /** Exercises next to each other with the same tag form a superset. */
  group?: string;
}

export interface Workout {
  id: string;
  name: string;
  startedAt: number;
  endedAt?: number; // undefined while in progress
  exercises: WorkoutExercise[];
  templateId?: string;
  note?: string;
}

export interface Template {
  id: string;
  name: string;
  exercises: WorkoutExercise[]; // sets hold target values; `done` is unused
  updatedAt: number;
}

export type ThemePref = 'system' | 'dark' | 'light';

export interface Settings {
  theme: ThemePref;
  weightUnit: 'lb' | 'kg';
  distanceUnit: 'mi' | 'km';
  restSec: number;
  /** Pause between exercises in a superset round; 0 means go straight on. */
  supersetRestSec: number;
  restSound: boolean;
  anthropicKey: string;
  model: string;
  githubToken: string;
  gistId: string;
  lastBackupAt: number;
  lastSyncAt: number;
  lastSyncError: string;
  backupReminderDays: number;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  weightUnit: 'lb',
  distanceUnit: 'mi',
  restSec: 90,
  supersetRestSec: 0,
  restSound: true,
  anthropicKey: '',
  model: 'claude-opus-5-5',
  githubToken: '',
  gistId: '',
  lastBackupAt: 0,
  lastSyncAt: 0,
  lastSyncError: '',
  backupReminderDays: 7,
};
