import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { db } from './db';
import { DEFAULT_SETTINGS, type Exercise, type Settings, type Template, type Workout } from './types';

export function useSettings(): Settings {
  const row = useLiveQuery(() => db.settings.get('settings'), []);
  return useMemo(() => {
    if (!row) return DEFAULT_SETTINGS;
    const { key: _k, ...rest } = row;
    return { ...DEFAULT_SETTINGS, ...rest };
  }, [row]);
}

export function useExercises() {
  const list = useLiveQuery(() => db.exercises.orderBy('name').toArray(), []) ?? [];
  const map = useMemo(() => new Map<string, Exercise>(list.map((e) => [e.id, e])), [list]);
  return { list, map };
}

// Last results are cached so screens that mount later render instantly instead of
// flashing their empty state while IndexedDB answers.
let workoutCache: Workout[] | undefined;
let templateCache: Template[] | undefined;

export function useWorkouts(): Workout[] {
  const rows = useLiveQuery(() => db.workouts.orderBy('startedAt').reverse().toArray(), []);
  if (rows) workoutCache = rows;
  return rows ?? workoutCache ?? [];
}

/** False until the first workouts query has answered (use to avoid empty-state flashes). */
export function useWorkoutsLoaded() {
  const rows = useLiveQuery(() => db.workouts.count(), []);
  return rows !== undefined || workoutCache !== undefined;
}

export function useTemplates(): Template[] {
  const rows = useLiveQuery(() => db.templates.orderBy('updatedAt').reverse().toArray(), []);
  if (rows) templateCache = rows;
  return rows ?? templateCache ?? [];
}

export const useActiveWorkout = () =>
  useLiveQuery(async () => (await db.workouts.filter((w) => w.endedAt == null).first()) ?? null, []);

/** Re-renders every `ms` while `on`. */
export function useTick(ms = 1000, on = true) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms, on]);
  return now;
}

export function useResolvedTheme(pref: Settings['theme']) {
  const [sysDark, setSysDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const fn = (e: MediaQueryListEvent) => setSysDark(e.matches);
    mq.addEventListener('change', fn);
    return () => mq.removeEventListener('change', fn);
  }, []);
  return pref === 'system' ? (sysDark ? 'dark' : 'light') : pref;
}
