import Dexie, { type EntityTable } from 'dexie';
import { BUILTIN_EXERCISES } from '../data/exercises';
import { DEFAULT_SETTINGS, type Exercise, type Settings, type Template, type Workout } from './types';

interface SettingsRow extends Partial<Settings> {
  key: 'settings';
}

export class ArnoldDB extends Dexie {
  exercises!: EntityTable<Exercise, 'id'>;
  workouts!: EntityTable<Workout, 'id'>;
  templates!: EntityTable<Template, 'id'>;
  settings!: EntityTable<SettingsRow, 'key'>;

  constructor(name = 'arnold') {
    super(name);
    this.version(1).stores({
      exercises: 'id, name, kind',
      workouts: 'id, startedAt, endedAt',
      templates: 'id, name, updatedAt',
      settings: 'key',
    });
  }
}

export const db = new ArnoldDB();

/** Adds any built-in exercises that are missing (new ones ship with app updates). */
export async function ensureSeed(database: ArnoldDB = db) {
  const existing = new Set(await database.exercises.toCollection().primaryKeys());
  const missing = BUILTIN_EXERCISES.filter((e) => !existing.has(e.id));
  if (missing.length) await database.exercises.bulkAdd(missing);
}

export async function getSettings(database: ArnoldDB = db): Promise<Settings> {
  const row = await database.settings.get('settings');
  const { key: _key, ...rest } = row ?? { key: 'settings' as const };
  return { ...DEFAULT_SETTINGS, ...rest };
}

export async function updateSettings(patch: Partial<Settings>, database: ArnoldDB = db) {
  const current = await getSettings(database);
  await database.settings.put({ key: 'settings', ...current, ...patch });
}

/** Ask the browser not to evict our storage under pressure. */
export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

// ---- change tracking (drives auto-sync) ----
type Listener = () => void;
const listeners = new Set<Listener>();
export const onDataChange = (fn: Listener) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const notify = () => queueMicrotask(() => listeners.forEach((fn) => fn()));
for (const table of [db.exercises, db.workouts, db.templates]) {
  table.hook('creating', notify);
  table.hook('updating', notify);
  table.hook('deleting', notify);
}
