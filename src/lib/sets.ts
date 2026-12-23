// Helpers for numbering sets and lining them up with last time, with drop sets.

import { KG_PER_LB } from './units';
import type { SetEntry, Settings } from './types';

export interface SetLabel {
  /** Number of the regular set this belongs to (1-based). */
  n: number;
  /** 0 for a regular set, 1.. for the drops after it. */
  d: number;
}

/** A drop set needs a set before it; a leading "drop" counts as a regular set. */
export const isDrop = (sets: SetEntry[], i: number) => !!sets[i]?.drop && i > 0;

export function setLabels(sets: SetEntry[]): SetLabel[] {
  let n = 0;
  let d = 0;
  return sets.map((_, i) => {
    if (isDrop(sets, i)) d++;
    else {
      n++;
      d = 0;
    }
    return { n, d };
  });
}

/** Text used in labels, e.g. "Set 2" or "Set 2 drop 1". */
export const labelText = (l: SetLabel) => (l.d ? `Set ${l.n} drop ${l.d}` : `Set ${l.n}`);

/**
 * Last time's set for each current set: regular sets match regular sets by number,
 * drops match the same drop of the same set. With `fallback`, extra regular sets
 * get the last regular set from last time.
 */
export function matchPrevious(previous: SetEntry[], sets: SetEntry[], fallback = false): (SetEntry | undefined)[] {
  const prevLabels = setLabels(previous);
  const byKey = new Map(previous.map((s, i) => [`${prevLabels[i].n}.${prevLabels[i].d}`, s]));
  const lastRegular = [...previous].reverse().find((_, j) => !isDrop(previous, previous.length - 1 - j));
  return setLabels(sets).map((l) => byKey.get(`${l.n}.${l.d}`) ?? (l.d || !fallback ? undefined : lastRegular));
}

/** About 20% lighter, rounded to a loadable weight and always lighter than before. */
export function dropWeight(kg: number, unit: Settings['weightUnit']) {
  const step = unit === 'kg' ? 2.5 : 5 * KG_PER_LB;
  const w = Math.round((kg * 0.8) / step) * step;
  return Math.max(0, Math.min(w, kg - step));
}
