import { describe, expect, it } from 'vitest';
import { afterSet, blocks, canMove, linkWithNext, moveBlock, normalizeGroups, supersetLabels, unlink, upNext } from '../src/lib/supersets';
import { parsePastedPlan } from '../src/lib/plan';
import { describeWorkout } from '../src/lib/prompts';
import { DEFAULT_SETTINGS, type Exercise, type SetEntry, type WorkoutExercise } from '../src/lib/types';

const sets = (id: string, n: number, done = 0, drops: number[] = []): SetEntry[] => {
  const out: SetEntry[] = [];
  for (let i = 0; i < n; i++) {
    out.push({ id: `${id}${i + 1}`, weightKg: 20, reps: 10, done: i < done });
    if (drops.includes(i + 1)) out.push({ id: `${id}${i + 1}d`, weightKg: 15, done: false, drop: true });
  }
  return out;
};
const ex = (id: string, group?: string, s: SetEntry[] = sets(id, 3)): WorkoutExercise => ({ id, exerciseId: id, sets: s, ...(group ? { group } : {}) });
const ids = (exs: WorkoutExercise[]) => exs.map((e) => e.id + (e.group ? `:${e.group}` : '')).join(' ');
const letters = (exs: WorkoutExercise[]) => [...supersetLabels(exs).entries()].map(([k, v]) => `${k}=${v}`).join(' ');

describe('grouping', () => {
  it('labels consecutive exercises with the same tag A1, A2 and the next group B', () => {
    const exs = [ex('a', 'g'), ex('b', 'g'), ex('c'), ex('d', 'h'), ex('e', 'h'), ex('f', 'h')];
    expect(blocks(exs).map((b) => b.letter ?? '-').join('')).toBe('A-B');
    expect(letters(exs)).toBe('a=A1 b=A2 d=B1 e=B2 f=B3');
  });
  it('clears lone tags and splits a group broken into two runs', () => {
    const exs = normalizeGroups([ex('a', 'g'), ex('b'), ex('c', 'g'), ex('d', 'g')]);
    expect(exs[0].group).toBeUndefined();
    expect(exs[2].group).toBe('g');
  });
});

describe('editing supersets', () => {
  it('links an exercise with the next one, then grows it to a tri-set', () => {
    let exs = linkWithNext([ex('a'), ex('b'), ex('c')], 'a');
    expect(letters(exs)).toBe('a=A1 b=A2');
    exs = linkWithNext(exs, 'b');
    expect(letters(exs)).toBe('a=A1 b=A2 c=A3');
  });
  it('joins two supersets into one', () => {
    const exs = linkWithNext([ex('a', 'g'), ex('b', 'g'), ex('c', 'h'), ex('d', 'h')], 'b');
    expect(letters(exs)).toBe('a=A1 b=A2 c=A3 d=A4');
  });
  it('unlinking a 2-exercise superset leaves two regular exercises', () => {
    const exs = unlink([ex('a', 'g'), ex('b', 'g')], 'b');
    expect(ids(exs)).toBe('a b');
  });
  it('unlinking the middle of a tri-set moves it below the superset', () => {
    const exs = unlink([ex('a', 'g'), ex('b', 'g'), ex('c', 'g'), ex('d')], 'b');
    expect(ids(exs)).toBe('a:g c:g b d');
  });
  it('moves a whole superset past its neighbour', () => {
    const exs = [ex('x'), ex('a', 'g'), ex('b', 'g'), ex('y')];
    expect(ids(moveBlock(exs, 'b', -1))).toBe('a:g b:g x y');
    expect(ids(moveBlock(exs, 'a', 1))).toBe('x y a:g b:g');
    expect(canMove(exs, 'a')).toEqual({ up: true, down: true });
    expect(canMove([ex('a', 'g'), ex('b', 'g')], 'b')).toEqual({ up: false, down: false });
  });
});

describe('rounds', () => {
  it('outlines A1 set 1, then A2 set 1, then A1 set 2', () => {
    expect([...upNext([ex('a', 'g'), ex('b', 'g')])]).toEqual(['a1']);
    expect([...upNext([ex('a', 'g', sets('a', 3, 1)), ex('b', 'g')])]).toEqual(['b1']);
    expect([...upNext([ex('a', 'g', sets('a', 3, 1)), ex('b', 'g', sets('b', 3, 1))])]).toEqual(['a2']);
  });
  it('outlines nothing for regular exercises or a finished superset', () => {
    expect(upNext([ex('a'), ex('b')]).size).toBe(0);
    expect(upNext([ex('a', 'g', sets('a', 1, 1)), ex('b', 'g', sets('b', 1, 1))]).size).toBe(0);
  });
  it('skips an exercise with fewer sets in later rounds', () => {
    const exs = [ex('a', 'g', sets('a', 3, 2)), ex('b', 'g', sets('b', 2, 2))];
    expect([...upNext(exs)]).toEqual(['a3']);
    expect(afterSet(exs, 'a', 'a3')).toBe('rest');
  });
  it('no rest mid-round, rest after the round', () => {
    const exs = [ex('a', 'g'), ex('b', 'g')];
    expect(afterSet(exs, 'a', 'a1')).toBe('superset');
    expect(afterSet(exs, 'b', 'b1')).toBe('rest');
    expect(afterSet([ex('a'), ex('b')], 'a', 'a1')).toBe('rest');
  });
  it('drop sets stay with their set inside a round', () => {
    const exs = [ex('a', 'g', sets('a', 2, 0, [1])), ex('b', 'g')];
    expect(afterSet(exs, 'a', 'a1')).toBe('none'); // drop comes next
    expect(afterSet(exs, 'a', 'a1d')).toBe('superset'); // then the partner
    const started = [ex('a', 'g', sets('a', 2, 1, [1])), ex('b', 'g')];
    expect([...upNext(started)]).toEqual(['a1d']);
  });
});

describe('coach', () => {
  const ref = (id: string, name: string): Exercise => ({ id, name, kind: 'weight', muscles: ['Arms'] });
  it('marks supersets in workout descriptions', () => {
    const w = { id: 'w', name: 'Arms', startedAt: 0, endedAt: 1, exercises: [ex('a', 'g', sets('a', 1, 1)), ex('b', 'g', sets('b', 1, 1))] };
    const text = describeWorkout(w, new Map([['a', ref('a', 'Curl')], ['b', ref('b', 'Pushdown')]]), DEFAULT_SETTINGS);
    expect(text).toContain('[superset A1] Curl');
    expect(text).toContain('[superset A2] Pushdown');
  });
  it('reads superset letters from a pasted plan', () => {
    const p = parsePastedPlan(
      '{"name":"Arms","exercises":[{"name":"Curl","superset":"A","sets":[]},{"name":"Pushdown","superset":"a","sets":[]},{"name":"Plank","sets":[]}]}',
    );
    expect(p.exercises.map((e) => e.superset)).toEqual(['A', 'a', null]);
  });
});
