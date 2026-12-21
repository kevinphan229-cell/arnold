import type { Exercise, ExerciseKind, SetEntry, Workout } from './types';

/** Estimated one-rep max (Epley). */
export const e1rm = (kg: number, reps: number) => (reps <= 1 ? kg : kg * (1 + reps / 30));

export const isFinished = (w: Workout) => w.endedAt != null;

export const doneSets = (w: Workout) => w.exercises.flatMap((e) => e.sets.filter((s) => s.done));

export const setVolumeKg = (s: SetEntry) => (s.done && s.weightKg && s.reps ? s.weightKg * s.reps : 0);

export const workoutVolumeKg = (w: Workout) =>
  w.exercises.reduce((sum, e) => sum + e.sets.reduce((a, s) => a + setVolumeKg(s), 0), 0);

export const workoutDurationSec = (w: Workout, now = Date.now()) =>
  Math.max(0, ((w.endedAt ?? now) - w.startedAt) / 1000);

/** Sets from the most recent finished workout (other than `excludeId`) that logged this exercise. */
export function previousSets(exerciseId: string, workouts: Workout[], excludeId?: string): SetEntry[] {
  let best: Workout | undefined;
  for (const w of workouts) {
    if (!isFinished(w) || w.id === excludeId) continue;
    if (!w.exercises.some((e) => e.exerciseId === exerciseId && e.sets.some((s) => s.done))) continue;
    if (!best || w.startedAt > best.startedAt) best = w;
  }
  if (!best) return [];
  return best.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter((s) => s.done));
}

// ---------- personal records ----------

export type PRType = 'e1rm' | 'weight' | 'reps' | 'duration' | 'distance';
export const PR_LABEL: Record<PRType, string> = {
  e1rm: 'Est. 1RM',
  weight: 'Heaviest',
  reps: 'Most reps',
  duration: 'Longest',
  distance: 'Farthest',
};

export interface PR {
  exerciseId: string;
  type: PRType;
  value: number; // kg, reps, seconds or km
  workoutId: string;
  at: number;
}

const prTypesFor = (kind: ExerciseKind): PRType[] =>
  kind === 'weight' ? ['e1rm', 'weight'] : kind === 'reps' ? ['reps'] : kind === 'cardio' ? ['distance', 'duration'] : ['duration'];

const setValue = (s: SetEntry, type: PRType): number => {
  switch (type) {
    case 'e1rm':
      return s.weightKg && s.reps ? e1rm(s.weightKg, s.reps) : 0;
    case 'weight':
      return s.weightKg && s.reps ? s.weightKg : 0;
    case 'reps':
      return s.reps ?? 0;
    case 'duration':
      return s.durationSec ?? 0;
    case 'distance':
      return s.distanceKm ?? 0;
  }
};

/**
 * Walks finished workouts in order and returns every time a record was beaten.
 * The first time an exercise is logged sets a baseline and is not counted as a PR.
 */
export function computePRs(workouts: Workout[], exercises: Map<string, Exercise>) {
  const best = new Map<string, number>(); // `${exerciseId}:${type}` → value
  const events: PR[] = [];
  const sorted = workouts.filter(isFinished).sort((a, b) => a.startedAt - b.startedAt);
  for (const w of sorted) {
    const workoutBest = new Map<string, number>();
    for (const we of w.exercises) {
      const ex = exercises.get(we.exerciseId);
      if (!ex) continue;
      for (const type of prTypesFor(ex.kind)) {
        for (const s of we.sets) {
          if (!s.done) continue;
          const v = setValue(s, type);
          const k = `${we.exerciseId}:${type}`;
          if (v > (workoutBest.get(k) ?? 0)) workoutBest.set(k, v);
        }
      }
    }
    for (const [k, v] of workoutBest) {
      const prev = best.get(k);
      if (prev != null && v > prev + 1e-9) {
        const [exerciseId, type] = k.split(':') as [string, PRType];
        events.push({ exerciseId, type, value: v, workoutId: w.id, at: w.startedAt });
      }
      if (prev == null || v > prev) best.set(k, v);
    }
  }
  return { events, best };
}

// ---------- streaks ----------

/** Monday 00:00 local time of the week containing `t`. */
export function weekStart(t: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

const prevWeek = (ws: number) => {
  const d = new Date(ws);
  d.setDate(d.getDate() - 7);
  return d.getTime();
};

/**
 * Consecutive weeks with at least one finished workout. The current week counts
 * if it has a workout, but an empty current week doesn't break the streak yet.
 */
export function weekStreak(workouts: Workout[], now = Date.now()) {
  const weeks = new Set(workouts.filter(isFinished).map((w) => weekStart(w.startedAt)));
  let ws = weekStart(now);
  if (!weeks.has(ws)) ws = prevWeek(ws);
  let n = 0;
  while (weeks.has(ws)) {
    n++;
    ws = prevWeek(ws);
  }
  return n;
}

export const dayKey = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

// ---------- charts ----------

export type Metric = 'e1rm' | 'weight' | 'volume' | 'reps' | 'duration' | 'distance' | 'pace';

export const metricsFor = (kind: ExerciseKind): Metric[] =>
  kind === 'weight'
    ? ['e1rm', 'weight', 'volume']
    : kind === 'reps'
      ? ['reps', 'volume']
      : kind === 'cardio'
        ? ['distance', 'duration', 'pace']
        : ['duration'];

export interface Point {
  t: number;
  v: number;
  workoutId: string;
}

/** One point per workout for an exercise. Raw units: kg, km, seconds; pace in sec/km. */
export function series(exerciseId: string, metric: Metric, workouts: Workout[]): Point[] {
  const pts: Point[] = [];
  for (const w of workouts.filter(isFinished).sort((a, b) => a.startedAt - b.startedAt)) {
    const sets = w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter((s) => s.done));
    if (!sets.length) continue;
    let v = 0;
    switch (metric) {
      case 'e1rm':
        v = Math.max(...sets.map((s) => (s.weightKg && s.reps ? e1rm(s.weightKg, s.reps) : 0)));
        break;
      case 'weight':
        v = Math.max(...sets.map((s) => (s.reps ? (s.weightKg ?? 0) : 0)));
        break;
      case 'volume':
        // For bodyweight moves, volume = total reps.
        v = sets.reduce((a, s) => a + (s.weightKg ? s.weightKg * (s.reps ?? 0) : (s.reps ?? 0)), 0);
        break;
      case 'reps':
        v = Math.max(...sets.map((s) => s.reps ?? 0));
        break;
      case 'duration':
        v = sets.reduce((a, s) => a + (s.durationSec ?? 0), 0);
        break;
      case 'distance':
        v = sets.reduce((a, s) => a + (s.distanceKm ?? 0), 0);
        break;
      case 'pace': {
        const d = sets.reduce((a, s) => a + (s.distanceKm ?? 0), 0);
        const t = sets.reduce((a, s) => a + (s.durationSec ?? 0), 0);
        v = d > 0 && t > 0 ? t / d : 0;
        break;
      }
    }
    if (v > 0) pts.push({ t: w.startedAt, v, workoutId: w.id });
  }
  return pts;
}
