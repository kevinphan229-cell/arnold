import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { ArnoldDB, ensureSeed, getSettings, updateSettings } from '../src/lib/db';
import { makeBackup, parseBackup, restoreBackup } from '../src/lib/backup';
import { BUILTIN_EXERCISES } from '../src/data/exercises';

describe('backup', () => {
  it('round-trips data and never exports secrets', async () => {
    const a = new ArnoldDB('a');
    await ensureSeed(a);
    await a.exercises.add({ id: 'c-1', name: 'Sled Push', kind: 'time', muscles: ['Legs'], custom: true });
    await a.workouts.add({ id: 'w1', name: 'Legs', startedAt: 1, endedAt: 2, exercises: [] });
    await a.templates.add({ id: 't1', name: 'Legs', exercises: [], updatedAt: 1 });
    await updateSettings({ weightUnit: 'kg', anthropicKey: 'sk-ant-secret', githubToken: 'ghp_secret' }, a);

    const b = await makeBackup(a);
    const text = JSON.stringify(b);
    expect(text).not.toContain('secret');
    expect(b.exercises.map((e) => e.id)).toEqual(['c-1']); // built-ins are not exported

    const c = new ArnoldDB('c');
    await ensureSeed(c);
    await updateSettings({ anthropicKey: 'keep-me' }, c);
    await c.workouts.add({ id: 'old', name: 'Old', startedAt: 0, exercises: [] });
    await restoreBackup(parseBackup(text), c);

    expect((await c.workouts.toArray()).map((w) => w.id)).toEqual(['w1']);
    expect(await c.templates.count()).toBe(1);
    expect(await c.exercises.count()).toBe(BUILTIN_EXERCISES.length + 1);
    const s = await getSettings(c);
    expect(s.weightUnit).toBe('kg');
    expect(s.anthropicKey).toBe('keep-me'); // restore keeps this device's secrets
  });

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('nope')).toThrow(/valid JSON/);
    expect(() => parseBackup('{"hello":1}')).toThrow(/Arnold backup/);
  });

  it('seeding is idempotent and adds new built-ins', async () => {
    const d = new ArnoldDB('d');
    await ensureSeed(d);
    await d.exercises.delete(BUILTIN_EXERCISES[0].id);
    await ensureSeed(d);
    expect(await d.exercises.count()).toBe(BUILTIN_EXERCISES.length);
  });

  it('built-in exercise ids are unique', () => {
    expect(new Set(BUILTIN_EXERCISES.map((e) => e.id)).size).toBe(BUILTIN_EXERCISES.length);
  });
});
