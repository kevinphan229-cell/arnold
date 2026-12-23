import { db, getSettings, updateSettings, type ArnoldDB } from './db';
import type { Exercise, Settings, Template, Workout } from './types';

export const BACKUP_FILE = 'arnold-backup.json';

/** Settings that are safe and useful to carry in a backup (no secrets). */
const PORTABLE_SETTINGS = ['theme', 'weightUnit', 'distanceUnit', 'restSec', 'supersetRestSec', 'restSound', 'model', 'backupReminderDays'] as const;

export interface Backup {
  app: 'arnold';
  version: 1;
  exportedAt: number;
  exercises: Exercise[]; // custom exercises only; built-ins ship with the app
  workouts: Workout[];
  templates: Template[];
  settings: Partial<Settings>;
}

export async function makeBackup(database: ArnoldDB = db): Promise<Backup> {
  const [exercises, workouts, templates, settings] = await Promise.all([
    database.exercises.filter((e) => !!e.custom).toArray(),
    database.workouts.toArray(),
    database.templates.toArray(),
    getSettings(database),
  ]);
  const portable: Partial<Settings> = {};
  for (const k of PORTABLE_SETTINGS) (portable as Record<string, unknown>)[k] = settings[k];
  return { app: 'arnold', version: 1, exportedAt: Date.now(), exercises, workouts, templates, settings: portable };
}

export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  const b = data as Partial<Backup>;
  if (!b || b.app !== 'arnold' || !Array.isArray(b.workouts) || !Array.isArray(b.templates)) {
    throw new Error("That file isn't an Arnold backup.");
  }
  return { exercises: [], settings: {}, ...b } as Backup;
}

/** Replaces all workouts, templates and custom exercises with the backup's. Keeps secrets. */
export async function restoreBackup(b: Backup, database: ArnoldDB = db) {
  await database.transaction('rw', [database.exercises, database.workouts, database.templates, database.settings], async () => {
    await database.workouts.clear();
    await database.templates.clear();
    await database.exercises.filter((e) => !!e.custom).delete();
    await database.workouts.bulkPut(b.workouts);
    await database.templates.bulkPut(b.templates);
    await database.exercises.bulkPut(b.exercises.map((e) => ({ ...e, custom: true })));
    const safe: Partial<Settings> = {};
    for (const k of PORTABLE_SETTINGS) if (k in b.settings) (safe as Record<string, unknown>)[k] = b.settings[k];
    await updateSettings(safe, database);
  });
}

export const backupSummary = (b: Backup) =>
  `${b.workouts.length} workouts, ${b.templates.length} templates, ${b.exercises.length} custom exercises`;

/** Saves the backup as a file (share sheet on phones when available, else a download). */
export async function exportToFile() {
  const b = await makeBackup();
  const text = JSON.stringify(b);
  const date = new Date().toISOString().slice(0, 10);
  const name = `arnold-backup-${date}.json`;
  const file = new File([text], name, { type: 'application/json' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  let saved = false;
  if (nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: 'Arnold backup' });
      saved = true;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
    }
  }
  if (!saved) {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  await updateSettings({ lastBackupAt: Date.now() });
  return true;
}
