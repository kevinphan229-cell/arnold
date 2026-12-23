import { describe, expect, it } from 'vitest';
import { dropWeight, insertDrops, labelText, matchPrevious, setLabels } from '../src/lib/sets';
import { suggestNext } from '../src/lib/suggest';
import { parsePastedPlan } from '../src/lib/plan';
import { describeWorkout } from '../src/lib/prompts';
import { DEFAULT_SETTINGS, type Exercise, type SetEntry } from '../src/lib/types';
import { KG_PER_LB } from '../src/lib/units';

const lb = (n: number) => n * KG_PER_LB;
const set = (id: string, kg?: number, reps?: number, drop = false): SetEntry => ({ id, weightKg: kg, reps, done: true, ...(drop ? { drop } : {}) });
const bench: Exercise = { id: 'bench', name: 'Bench Press', kind: 'weight', muscles: ['Chest'], equipment: 'Barbell' };

describe('set labels', () => {
  it('numbers regular sets and counts drops under them', () => {
    const sets = [set('a'), set('b'), set('c', 0, 0, true), set('d', 0, 0, true), set('e')];
    expect(setLabels(sets)).toEqual([
      { n: 1, d: 0 },
      { n: 2, d: 0 },
      { n: 2, d: 1 },
      { n: 2, d: 2 },
      { n: 3, d: 0 },
    ]);
    expect(labelText({ n: 2, d: 1 })).toBe('Set 2 drop 1');
  });
  it('treats a drop with nothing before it as a regular set', () => {
    expect(setLabels([set('a', 0, 0, true), set('b')])).toEqual([{ n: 1, d: 0 }, { n: 2, d: 0 }]);
  });
});

describe('matchPrevious', () => {
  const prev = [set('p1', 100, 8), set('p2', 100, 8), set('p3', 80, 6, true)];
  it('lines up regular sets and drops with last time', () => {
    const now = [set('a'), set('b'), set('c', undefined, undefined, true)];
    expect(matchPrevious(prev, now).map((s) => s?.id)).toEqual(['p1', 'p2', 'p3']);
  });
  it('does not let a new drop take a regular set from last time', () => {
    const now = [set('a'), set('d', undefined, undefined, true), set('b')];
    expect(matchPrevious(prev, now).map((s) => s?.id)).toEqual(['p1', undefined, 'p2']);
  });
  it('fills extra regular sets from the last regular set only with fallback', () => {
    const now = [set('a'), set('b'), set('c')];
    expect(matchPrevious(prev, now).map((s) => s?.id)).toEqual(['p1', 'p2', undefined]);
    expect(matchPrevious(prev, now, true).map((s) => s?.id)).toEqual(['p1', 'p2', 'p2']);
  });
});

describe('dropWeight', () => {
  it('takes about 20% off in loadable steps', () => {
    expect(Math.round(dropWeight(lb(135), 'lb') / KG_PER_LB)).toBe(110);
    expect(dropWeight(100, 'kg')).toBe(80);
  });
  it('is always lighter, never negative', () => {
    expect(Math.round(dropWeight(lb(10), 'lb') / KG_PER_LB)).toBe(5);
    expect(dropWeight(2.5, 'kg')).toBe(0);
  });
});

describe('drop sets elsewhere', () => {
  it('suggestions ignore drop sets', () => {
    const s = suggestNext(bench, [{ at: 1, sets: [set('a', lb(185), 8), set('b', lb(185), 8), set('c', lb(145), 5, true)] }], DEFAULT_SETTINGS)!;
    expect(s.tone).toBe('up');
    expect(s.target).toBe('190 lb × 8');
  });
  it('workout descriptions mark drop sets', () => {
    const w = { id: 'w', name: 'Push', startedAt: 0, endedAt: 1, exercises: [{ id: 'e', exerciseId: 'bench', sets: [set('a', lb(135), 8), set('b', lb(110), 6, true)] }] };
    expect(describeWorkout(w, new Map([['bench', bench]]), DEFAULT_SETTINGS)).toContain('135lb × 8 reps; drop 110lb × 6 reps');
  });
  it('pasted plans keep drop sets', () => {
    const p = parsePastedPlan('{"name":"X","exercises":[{"name":"Bench Press","kind":"weight","sets":[{"weight":135,"reps":8},{"weight":105,"reps":8,"drop":true}]}]}');
    expect(p.exercises[0].sets.map((s) => !!s.drop)).toEqual([false, true]);
  });
});

describe('insertDrops', () => {
  let k = 0;
  const make = (f: Partial<SetEntry>): SetEntry => ({ id: `n${k++}`, done: false, ...f });
  const open = (id: string, kg: number): SetEntry => ({ id, weightKg: kg, reps: 8, done: false });
  const shape = (sets: SetEntry[]) => sets.map((s) => (s.drop ? `d${s.weightKg}` : s.id)).join(' ');

  it('adds one drop under every regular set', () => {
    const sets = [open('a', 100), open('b', 100), open('c', 100), open('d', 100)];
    expect(shape(insertDrops(sets, 'kg', make))).toBe('a d80 b d80 c d80 d d80');
  });
  it('a second tap adds a second drop to each chain, lighter again', () => {
    const once = insertDrops([open('a', 100), open('b', 90)], 'kg', make);
    expect(shape(insertDrops(once, 'kg', make))).toBe('a d80 d65 b d72.5 d57.5');
  });
  it('skips sets already done mid-workout', () => {
    const sets = [{ ...open('a', 100), done: true }, open('b', 100)];
    expect(shape(insertDrops(sets, 'kg', make))).toBe('a b d80');
  });
  it('adds to every set when all are done (editing history)', () => {
    const sets = [{ ...open('a', 100), done: true }, { ...open('b', 100), done: true }];
    expect(shape(insertDrops(sets, 'kg', make))).toBe('a d80 b d80');
  });
  it('adds to just one set when asked', () => {
    const sets = [open('a', 100), open('b', 100)];
    expect(shape(insertDrops(sets, 'kg', make, ['a']))).toBe('a d80 b');
  });
});
