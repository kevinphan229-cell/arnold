// Supersets: exercises next to each other that share a `group` tag are done in
// rounds (A1 set 1, A2 set 1, rest, A1 set 2, ...). Pure helpers, no database.

import { uid } from './id';
import { isDrop } from './sets';
import type { WorkoutExercise } from './types';

export interface Block {
  /** Index of the first exercise in the block. */
  start: number;
  /** Exercises in the block, in order (one for a regular exercise). */
  items: WorkoutExercise[];
  /** "A", "B", ... for supersets; undefined for a single exercise. */
  letter?: string;
}

/** Splits the list into supersets (runs of 2+ with the same group) and single exercises. */
export function blocks(exs: WorkoutExercise[]): Block[] {
  const out: Block[] = [];
  let letter = 0;
  for (let i = 0; i < exs.length; ) {
    const g = exs[i].group;
    let j = i + 1;
    if (g) while (j < exs.length && exs[j].group === g) j++;
    const items = exs.slice(i, j);
    out.push({ start: i, items, letter: items.length > 1 ? String.fromCharCode(65 + (letter++ % 26)) : undefined });
    i = j;
  }
  return out;
}

/** "A1", "A2", ... for each exercise in a superset, keyed by exercise id. */
export function supersetLabels(exs: WorkoutExercise[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const b of blocks(exs)) if (b.letter) b.items.forEach((e, k) => m.set(e.id, `${b.letter}${k + 1}`));
  return m;
}

/**
 * Cleans up tags: a group must be one run of 2+ exercises. Lone tags are cleared,
 * and a group split into separate runs gets a fresh tag for each later run.
 */
export function normalizeGroups(exs: WorkoutExercise[]): WorkoutExercise[] {
  const seen = new Set<string>();
  for (let i = 0; i < exs.length; ) {
    const g = exs[i].group;
    let j = i + 1;
    if (g) while (j < exs.length && exs[j].group === g) j++;
    if (g) {
      if (j - i < 2) delete exs[i].group;
      else if (seen.has(g)) {
        const fresh = uid();
        for (let k = i; k < j; k++) exs[k].group = fresh;
        seen.add(fresh);
      } else seen.add(g);
    }
    i = j;
  }
  return exs;
}

/** Links an exercise with the one below it (joining whole supersets if either is in one). */
export function linkWithNext(exs: WorkoutExercise[], weId: string): WorkoutExercise[] {
  const i = exs.findIndex((e) => e.id === weId);
  const next = exs[i + 1];
  if (i < 0 || !next) return exs;
  const g = exs[i].group ?? next.group ?? uid();
  const old = next.group;
  for (let k = i + 1; k < exs.length; k++) {
    if (k === i + 1 || (old && exs[k].group === old)) exs[k].group = g;
    else break;
  }
  exs[i].group = g;
  return normalizeGroups(exs);
}

/** Takes an exercise out of its superset. A middle one moves to just below the superset. */
export function unlink(exs: WorkoutExercise[], weId: string): WorkoutExercise[] {
  const i = exs.findIndex((e) => e.id === weId);
  if (i < 0 || !exs[i].group) return exs;
  const b = blocks(exs).find((x) => i >= x.start && i < x.start + x.items.length)!;
  const [we] = exs.splice(i, 1);
  delete we.group;
  const isFirst = i === b.start;
  exs.splice(isFirst ? b.start : b.start + b.items.length - 1, 0, we);
  return normalizeGroups(exs);
}

/** Moves the exercise's whole block (superset or single) past the neighbouring block. */
export function moveBlock(exs: WorkoutExercise[], weId: string, dir: -1 | 1): WorkoutExercise[] {
  const bs = blocks(exs);
  const bi = bs.findIndex((b) => b.items.some((e) => e.id === weId));
  const bj = bi + dir;
  if (bi < 0 || bj < 0 || bj >= bs.length) return exs;
  [bs[bi], bs[bj]] = [bs[bj], bs[bi]];
  return bs.flatMap((b) => b.items);
}

export function canMove(exs: WorkoutExercise[], weId: string) {
  const bs = blocks(exs);
  const bi = bs.findIndex((b) => b.items.some((e) => e.id === weId));
  return { up: bi > 0, down: bi >= 0 && bi < bs.length - 1 };
}

// ---------- rounds ----------

/** A regular set and the drop sets after it, as indexes into `sets`. */
function units(we: WorkoutExercise): number[][] {
  const out: number[][] = [];
  we.sets.forEach((_, i) => (isDrop(we.sets, i) && out.length ? out[out.length - 1].push(i) : out.push([i])));
  return out;
}

/** The superset's sets in the order they're done: round by round, exercise by exercise. */
function sequence(items: WorkoutExercise[]) {
  const us = items.map(units);
  const rounds = Math.max(0, ...us.map((u) => u.length));
  const seq: { we: WorkoutExercise; set: number; round: number; member: number }[] = [];
  for (let r = 0; r < rounds; r++)
    us.forEach((u, m) => u[r]?.forEach((set) => seq.push({ we: items[m], set, round: r, member: m })));
  return seq;
}

/** For each superset, the id of the first set not yet done, in round order. */
export function upNext(exs: WorkoutExercise[]): Set<string> {
  const out = new Set<string>();
  for (const b of blocks(exs)) {
    if (!b.letter) continue;
    const s = sequence(b.items).find((x) => !x.we.sets[x.set].done);
    if (s) out.add(s.we.sets[s.set].id);
  }
  return out;
}

/**
 * What should happen after checking off a set:
 * - 'none': a drop set comes next in the same exercise, so keep going;
 * - 'superset': another exercise in the superset still has this round to do;
 * - 'rest': the round (or a regular exercise's set) is finished.
 */
export function afterSet(exs: WorkoutExercise[], weId: string, setId: string): 'none' | 'superset' | 'rest' {
  const we = exs.find((e) => e.id === weId);
  if (!we) return 'rest';
  const i = we.sets.findIndex((s) => s.id === setId);
  const next = we.sets[i + 1];
  if (next && isDrop(we.sets, i + 1) && !next.done) return 'none';
  const b = blocks(exs).find((x) => x.items.includes(we));
  if (!b?.letter) return 'rest';
  const seq = sequence(b.items);
  const me = seq.find((x) => x.we === we && x.set === i);
  if (!me) return 'rest';
  // Anyone later in this round with a set still to do?
  const pending = seq.some((x) => x.round === me.round && x.member > me.member && !x.we.sets[x.set].done);
  return pending ? 'superset' : 'rest';
}
