import { describe, expect, it } from 'vitest';
import { insights, isPlateau, roundLoad, sessionsFor, suggestNext, type Session } from '../src/lib/suggest';
import { parsePastedPlan } from '../src/lib/plan';
import { PROGRAMS, programExerciseIds } from '../src/data/programs';
import { BUILTIN_EXERCISES } from '../src/data/exercises';
import { DEFAULT_SETTINGS, type Exercise, type Workout } from '../src/lib/types';
import { KG_PER_LB } from '../src/lib/units';

const lb = (n: number) => n * KG_PER_LB;
const bench: Exercise = { id: 'bench', name: 'Bench Press', kind: 'weight', muscles: ['Chest'], equipment: 'Barbell' };
const squat: Exercise = { id: 'squat', name: 'Back Squat', kind: 'weight', muscles: ['Quads'], equipment: 'Barbell' };
const pushup: Exercise = { id: 'pu', name: 'Push-up', kind: 'reps', muscles: ['Chest'] };
const run: Exercise = { id: 'run', name: 'Running', kind: 'cardio', muscles: ['Cardio'] };
const S = DEFAULT_SETTINGS; // lb, mi

const sess = (at: number, sets: [number | undefined, number | undefined][]): Session => ({
  at,
  sets: sets.map(([kg, reps], i) => ({ id: `${at}-${i}`, weightKg: kg, reps, done: true })),
});

describe('suggestNext', () => {
  it('adds 5 lb when every set was completed', () => {
    const s = suggestNext(bench, [sess(1, [[lb(185), 8], [lb(185), 8], [lb(185), 8]])], S)!;
    expect(s.tone).toBe('up');
    expect(s.target).toBe('190 lb × 8');
  });
  it('adds 10 lb on big lower-body lifts', () => {
    expect(suggestNext(squat, [sess(1, [[lb(225), 5]])], S)!.target).toBe('235 lb × 5');
  });
  it('uses kg steps for kg users', () => {
    expect(suggestNext(bench, [sess(1, [[80, 8]])], { ...S, weightUnit: 'kg' })!.target).toBe('82.5 kg × 8');
  });
  it('holds when reps dropped off', () => {
    const s = suggestNext(bench, [sess(1, [[lb(185), 8], [lb(185), 6]])], S)!;
    expect(s.tone).toBe('hold');
    expect(s.target).toBe('185 lb × 8');
  });
  it('suggests a deload after a 3-session plateau', () => {
    const hist = [sess(4, [[lb(185), 8]]), sess(3, [[lb(185), 7]]), sess(2, [[lb(185), 8]]), sess(1, [[lb(185), 8]])];
    expect(isPlateau(hist)).toBe(true);
    const s = suggestNext(bench, hist, S)!;
    expect(s.tone).toBe('deload');
    expect(s.target).toBe('165 lb × 8');
  });
  it('is not a plateau when progressing', () => {
    expect(isPlateau([sess(4, [[lb(195), 8]]), sess(3, [[lb(190), 8]]), sess(2, [[lb(185), 8]]), sess(1, [[lb(180), 8]])])).toBe(false);
  });
  it('adds a rep for bodyweight moves', () => {
    expect(suggestNext(pushup, [sess(1, [[undefined, 12], [undefined, 12]])], S)!.target).toBe('13 reps per set');
  });
  it('suggests 10% farther for cardio', () => {
    const s: Session = { at: 1, sets: [{ id: 'a', distanceKm: 2 * 1.609344, durationSec: 1200, done: true }] };
    expect(suggestNext(run, [s], S)!.target).toBe('2.2 mi');
  });
  it('returns nothing without history', () => {
    expect(suggestNext(bench, [], S)).toBeUndefined();
  });
  it('rounds loads to plates', () => {
    expect(roundLoad(lb(167.3), 'lb') / KG_PER_LB).toBeCloseTo(165, 5);
    expect(roundLoad(81, 'kg')).toBe(80);
  });
});

describe('insights', () => {
  const DAY = 86_400_000;
  const now = Date.UTC(2026, 11, 21);
  const mk = (daysAgo: number, exerciseId: string, kg: number, reps: number): Workout => ({
    id: `${exerciseId}${daysAgo}`,
    name: 'W',
    startedAt: now - daysAgo * DAY,
    endedAt: now - daysAgo * DAY + 1,
    exercises: [{ id: 'e', exerciseId, sets: [{ id: 's', weightKg: kg, reps, done: true }] }],
  });
  const map = new Map([bench, squat].map((e) => [e.id, e]));
  it('flags stalled lifts and neglected muscle groups', () => {
    const ws = [mk(2, 'bench', 80, 8), mk(5, 'bench', 80, 8), mk(8, 'bench', 80, 7), mk(11, 'bench', 80, 8), mk(20, 'squat', 100, 5)];
    const ins = insights(ws, map, now);
    expect(ins.some((i) => i.kind === 'plateau' && i.exerciseId === 'bench')).toBe(true);
    expect(ins.some((i) => i.kind === 'balance' && i.title.startsWith('Legs'))).toBe(true);
    expect(sessionsFor('bench', ws)).toHaveLength(4);
  });
});

describe('parsePastedPlan', () => {
  const reply = `Here's a solid session!

\`\`\`json
{ "name": "Leg Day", "summary": "Strength focus",
  "exercises": [
    { "name": "Back Squat", "kind": "weight", "muscles": ["Quads"], "note": null,
      "sets": [{ "weight": 225, "reps": 5, "duration_sec": null, "distance": null }] },
    { "name": "Plank", "kind": "time", "muscles": ["Core"], "sets": [{ "duration_sec": "45" }] }
  ] }
\`\`\`
Have fun.`;
  it('reads a fenced JSON block from a chat reply', () => {
    const p = parsePastedPlan(reply);
    expect(p.name).toBe('Leg Day');
    expect(p.exercises[0].sets[0]).toEqual({ weight: 225, reps: 5, duration_sec: null, distance: null, drop: null });
    expect(p.exercises[1].sets[0].duration_sec).toBe(45); // strings and missing fields are tolerated
  });
  it('reads bare JSON too', () => {
    expect(parsePastedPlan('{"name":"X","exercises":[{"name":"Burpee","kind":"reps","sets":[{"reps":10}]}]}').exercises[0].sets[0].reps).toBe(10);
  });
  it('explains what went wrong', () => {
    expect(() => parsePastedPlan('Sure, do some squats!')).toThrow(/Couldn't find a workout/);
    expect(() => parsePastedPlan('```json\n{"name": "X", "exercises": [\n```')).toThrow(/cut off/);
    expect(() => parsePastedPlan('{"foo": 1}')).toThrow(/doesn't look like/);
  });
});

describe('programs', () => {
  it('only uses exercises from the built-in library', () => {
    const ids = new Set(BUILTIN_EXERCISES.map((e) => e.id));
    for (const p of PROGRAMS) for (const id of programExerciseIds(p)) expect(ids.has(id), `${p.name}: ${id}`).toBe(true);
  });
});
