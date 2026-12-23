import { db } from './db';
import { uid } from './id';
import { scheduleSync } from './gist';
import { toKg, toKm } from './units';
import { insertDrops } from './sets';
import { moveBlock, normalizeGroups } from './supersets';
import type { GeneratedWorkout } from './coach';
import type { Exercise, SetEntry, Settings, Template, Workout, WorkoutExercise } from './types';

export type Holder = 'workouts' | 'templates';

/** Read-modify-write on a workout or template's exercise list. */
export async function mutate(holder: Holder, id: string, fn: (exs: WorkoutExercise[]) => WorkoutExercise[] | void) {
  await db.transaction('rw', db[holder], async () => {
    const item = await db[holder].get(id);
    if (!item) return;
    const copy = structuredClone(item.exercises);
    const out = fn(copy) ?? copy;
    const patch: Partial<Workout & Template> = { exercises: out };
    if (holder === 'templates') patch.updatedAt = Date.now();
    await db[holder].update(id, patch);
  });
}

export const newSet = (from?: Partial<SetEntry>): SetEntry => ({
  id: uid(),
  weightKg: from?.weightKg,
  reps: from?.reps,
  durationSec: from?.durationSec,
  distanceKm: from?.distanceKm,
  done: false,
  ...(from?.drop ? { drop: true } : {}),
});

const defaultSetCount = (e: Exercise) => (e.kind === 'cardio' ? 1 : 3);

export const addExercises = (holder: Holder, id: string, exercises: Exercise[], asSuperset = false) =>
  mutate(holder, id, (exs) => {
    const group = asSuperset && exercises.length > 1 ? uid() : undefined;
    for (const e of exercises) {
      exs.push({ id: uid(), exerciseId: e.id, sets: Array.from({ length: defaultSetCount(e) }, () => newSet()), ...(group ? { group } : {}) });
    }
  });

export const updateSet = (holder: Holder, id: string, weId: string, setId: string, patch: Partial<SetEntry>) =>
  mutate(holder, id, (exs) => {
    const s = exs.find((e) => e.id === weId)?.sets.find((x) => x.id === setId);
    if (s) Object.assign(s, patch);
  });

export const addSet = (holder: Holder, id: string, weId: string) =>
  mutate(holder, id, (exs) => {
    const we = exs.find((e) => e.id === weId);
    if (!we) return;
    // Copy the last regular set, not a lighter drop set.
    const last = [...we.sets].reverse().find((s) => !s.drop) ?? we.sets[we.sets.length - 1];
    we.sets.push(newSet({ ...last, drop: false }));
  });

/**
 * Adds drop sets about 20% lighter: one after `afterSetId` (after any drops already
 * chained to it), or with no id, one under each regular set still to do.
 */
export const addDropSet = (holder: Holder, id: string, weId: string, unit: Settings['weightUnit'], afterSetId?: string) =>
  mutate(holder, id, (exs) => {
    const we = exs.find((e) => e.id === weId);
    if (we) we.sets = insertDrops(we.sets, unit, newSet, afterSetId ? [afterSetId] : undefined);
  });

export const setDrop = (holder: Holder, id: string, weId: string, setId: string, drop: boolean) =>
  mutate(holder, id, (exs) => {
    const s = exs.find((e) => e.id === weId)?.sets.find((x) => x.id === setId);
    if (s) s.drop = drop || undefined;
  });

export const removeSet = (holder: Holder, id: string, weId: string, setId: string) =>
  mutate(holder, id, (exs) => {
    const we = exs.find((e) => e.id === weId);
    if (we) we.sets = we.sets.filter((s) => s.id !== setId);
  });

export const removeExercise = (holder: Holder, id: string, weId: string) =>
  mutate(holder, id, (exs) => normalizeGroups(exs.filter((e) => e.id !== weId)));

/** Moves the exercise, or its whole superset, up or down past the next block. */
export const moveExercise = (holder: Holder, id: string, weId: string, dir: -1 | 1) =>
  mutate(holder, id, (exs) => moveBlock(exs, weId, dir));

export const replaceExercise = (holder: Holder, id: string, weId: string, exerciseId: string) =>
  mutate(holder, id, (exs) => {
    const we = exs.find((e) => e.id === weId);
    if (we) {
      we.exerciseId = exerciseId;
      we.sets = we.sets.map((s) => ({ ...newSet(), done: false, id: s.id }));
    }
  });

const defaultName = () => {
  const h = new Date().getHours();
  return h < 11 ? 'Morning Workout' : h < 17 ? 'Afternoon Workout' : 'Evening Workout';
};

export const getActiveWorkout = () => db.workouts.filter((w) => w.endedAt == null).first();

export async function startWorkout(opts: { template?: Template; name?: string; exercises?: WorkoutExercise[] } = {}) {
  const active = await db.workouts.filter((w) => w.endedAt == null).first();
  if (active) return active.id;
  const src = opts.exercises ?? opts.template?.exercises ?? [];
  const w: Workout = {
    id: uid(),
    name: opts.name ?? opts.template?.name ?? defaultName(),
    startedAt: Date.now(),
    templateId: opts.template?.id,
    exercises: src.map((e) => ({ id: uid(), exerciseId: e.exerciseId, note: e.note, group: e.group, sets: e.sets.map((s) => newSet(s)) })),
  };
  await db.workouts.add(w);
  return w.id;
}

export async function finishWorkout(id: string, dropIncomplete: boolean) {
  await db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(id);
    if (!w) return;
    let exercises = w.exercises;
    if (dropIncomplete) {
      exercises = normalizeGroups(exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length));
    }
    await db.workouts.update(id, { endedAt: Date.now(), exercises });
  });
  scheduleSync(3000);
}

export const discardWorkout = (id: string) => db.workouts.delete(id);
export const deleteWorkout = (id: string) => db.workouts.delete(id);

/** Copies a workout's exercises (with the values used) into a template. */
export async function saveAsTemplate(w: Workout, templateId?: string) {
  const exercises = w.exercises
    .map((e) => ({
      id: uid(),
      exerciseId: e.exerciseId,
      note: e.note,
      group: e.group,
      sets: (e.sets.some((s) => s.done) ? e.sets.filter((s) => s.done) : e.sets).map((s) => newSet(s)),
    }))
    .filter((e) => e.sets.length);
  normalizeGroups(exercises);
  if (templateId) {
    await db.templates.update(templateId, { exercises, updatedAt: Date.now() });
    return templateId;
  }
  const t: Template = { id: uid(), name: w.name, exercises, updatedAt: Date.now() };
  await db.templates.add(t);
  return t.id;
}

export async function newTemplate(name = 'New Template') {
  const t: Template = { id: uid(), name, exercises: [], updatedAt: Date.now() };
  await db.templates.add(t);
  return t.id;
}

export async function createCustomExercise(e: Omit<Exercise, 'id' | 'custom'>) {
  const ex: Exercise = { ...e, id: 'c-' + uid(), custom: true };
  await db.exercises.add(ex);
  return ex;
}

/** Turns a coach-generated plan into workout exercises, creating custom exercises for unknown names. */
export async function materialize(g: GeneratedWorkout, library: Exercise[], s: Settings): Promise<WorkoutExercise[]> {
  const byName = new Map(library.map((e) => [e.name.toLowerCase(), e]));
  const out: WorkoutExercise[] = [];
  const groupIds = new Map<string, string>(); // plan's superset letter -> our tag
  const groupFor = (letter: string) => {
    const k = letter.toUpperCase();
    if (!groupIds.has(k)) groupIds.set(k, uid());
    return groupIds.get(k)!;
  };
  for (const ge of g.exercises) {
    let ex = byName.get(ge.name.toLowerCase());
    if (!ex) {
      ex = await createCustomExercise({ name: ge.name, kind: ge.kind, muscles: ge.muscles.length ? ge.muscles : ['Other'] });
      byName.set(ex.name.toLowerCase(), ex);
    }
    out.push({
      id: uid(),
      exerciseId: ex.id,
      note: ge.note ?? undefined,
      ...(ge.superset ? { group: groupFor(ge.superset) } : {}),
      sets: (ge.sets.length ? ge.sets : [{ weight: null, reps: null, duration_sec: null, distance: null, drop: null }]).map((gs) =>
        newSet({
          weightKg: gs.weight ? toKg(gs.weight, s.weightUnit) : undefined,
          reps: gs.reps ?? undefined,
          durationSec: gs.duration_sec ?? undefined,
          distanceKm: gs.distance ? toKm(gs.distance, s.distanceUnit) : undefined,
          drop: !!gs.drop,
        }),
      ),
    });
  }
  return normalizeGroups(out);
}

/** Adds each day of a starter program as a template. */
export async function addProgram(p: import('../data/programs').Program) {
  const { slug } = await import('../data/exercises');
  const now = Date.now();
  const templates: Template[] = p.days.map((d, i) => ({
    id: uid(),
    name: d.name,
    updatedAt: now + (p.days.length - i), // keeps day order in the newest-first list
    exercises: d.items.map(([name, sets, target, unit = 'reps']) => ({
      id: uid(),
      exerciseId: slug(name),
      sets: Array.from({ length: sets }, () =>
        newSet(unit === 'reps' ? { reps: target } : unit === 'sec' ? { durationSec: target } : { durationSec: target * 60 }),
      ),
    })),
  }));
  await db.templates.bulkAdd(templates);
  return templates.length;
}
