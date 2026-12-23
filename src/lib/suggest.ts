// Rule-based coaching: next-session targets, plateau detection and training-balance
// nudges. Runs on the device with no AI and no network.

import { e1rm, isFinished } from './stats';
import { KG_PER_LB, KM_PER_MI } from './units';
import type { Exercise, SetEntry, Settings, Workout } from './types';

export interface Session {
  at: number;
  sets: SetEntry[]; // done sets only
}

/** Finished sessions that logged this exercise, newest first. */
export function sessionsFor(exerciseId: string, workouts: Workout[], excludeId?: string): Session[] {
  return workouts
    .filter((w) => isFinished(w) && w.id !== excludeId)
    .map((w) => ({
      at: w.startedAt,
      sets: w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets.filter((s) => s.done)),
    }))
    .filter((s) => s.sets.length)
    .sort((a, b) => b.at - a.at);
}

const BIG_LOWER = /squat|deadlift|leg press|hip thrust/i;

/** Smallest sensible jump for this lift, in kg. */
export function incrementKg(ex: Exercise, unit: Settings['weightUnit']) {
  const big = BIG_LOWER.test(ex.name) && !/goblet|split|pistol|jump|bodyweight/i.test(ex.name);
  return unit === 'kg' ? (big ? 5 : 2.5) : (big ? 10 : 5) * KG_PER_LB;
}

/** Rounds kg to what's loadable in the user's unit (5 lb or 2.5 kg steps). */
export function roundLoad(kg: number, unit: Settings['weightUnit']) {
  const step = unit === 'kg' ? 2.5 : 5 * KG_PER_LB;
  return Math.max(step, Math.round(kg / step) * step);
}

const bestE1rm = (s: Session) => Math.max(0, ...s.sets.map((x) => (x.weightKg && x.reps ? e1rm(x.weightKg, x.reps) : 0)));

/** True when the last 3 sessions haven't beaten the best before them. */
export function isPlateau(sessions: Session[]) {
  if (sessions.length < 4) return false;
  const recent = Math.max(...sessions.slice(0, 3).map(bestE1rm));
  const before = Math.max(...sessions.slice(3).map(bestE1rm));
  return before > 0 && recent <= before * 1.005;
}

export interface Suggestion {
  tone: 'up' | 'hold' | 'deload';
  /** Short target, e.g. "190 lb × 8". */
  target: string;
  why: string;
  /** Values to put into the sets that aren't done yet. */
  apply: Partial<SetEntry>;
}

const fmtW = (kg: number, unit: Settings['weightUnit']) => {
  const v = unit === 'kg' ? kg : kg / KG_PER_LB;
  return `${Math.round(v * 10) / 10} ${unit}`;
};

export function suggestNext(ex: Exercise, sessions: Session[], s: Settings): Suggestion | undefined {
  const last = sessions[0];
  if (!last) return undefined;
  const u = s.weightUnit;

  if (ex.kind === 'weight') {
    const loaded = last.sets.filter((x) => x.weightKg && x.reps && !x.drop);
    if (!loaded.length) return undefined;
    const top = Math.max(...loaded.map((x) => x.weightKg!));
    const working = loaded.filter((x) => Math.abs(x.weightKg! - top) < 0.01);
    const target = working[0].reps!;
    if (isPlateau(sessions)) {
      const w = roundLoad(top * 0.9, u);
      return {
        tone: 'deload',
        target: `${fmtW(w, u)} × ${target}`,
        why: 'No progress in 3 sessions. A lighter week (about 10% off) helps you come back stronger.',
        apply: { weightKg: w, reps: target },
      };
    }
    if (working.every((x) => x.reps! >= target)) {
      const w = roundLoad(top + incrementKg(ex, u), u);
      return {
        tone: 'up',
        target: `${fmtW(w, u)} × ${target}`,
        why: `You hit all ${working.length} set${working.length > 1 ? 's' : ''} of ${target} at ${fmtW(top, u)} last time.`,
        apply: { weightKg: w, reps: target },
      };
    }
    return {
      tone: 'hold',
      target: `${fmtW(top, u)} × ${target}`,
      why: 'Reps dropped off last time. Match every set before adding weight.',
      apply: { weightKg: top, reps: target },
    };
  }

  if (ex.kind === 'reps') {
    const reps = last.sets.filter((x) => !x.drop).map((x) => x.reps ?? 0).filter((r) => r > 0);
    if (!reps.length) return undefined;
    const first = reps[0];
    if (first >= 20)
      return { tone: 'up', target: 'Make it harder', why: '20+ reps per set: add weight or move to a harder variation.', apply: {} };
    if (reps.every((r) => r >= first))
      return { tone: 'up', target: `${first + 1} reps per set`, why: `You hit ${first} on every set last time.`, apply: { reps: first + 1 } };
    return { tone: 'hold', target: `${first} reps per set`, why: 'Match every set before adding reps.', apply: { reps: first } };
  }

  if (ex.kind === 'cardio') {
    const dist = last.sets.reduce((a, x) => a + (x.distanceKm ?? 0), 0);
    const dur = last.sets.reduce((a, x) => a + (x.durationSec ?? 0), 0);
    if (dist > 0) {
      const unitDist = s.distanceUnit === 'mi' ? dist / KM_PER_MI : dist;
      const next = Math.round(unitDist * 1.1 * 10) / 10;
      const nextKm = s.distanceUnit === 'mi' ? next * KM_PER_MI : next;
      return {
        tone: 'up',
        target: `${next} ${s.distanceUnit}`,
        why: `About 10% farther than last time (${Math.round(unitDist * 100) / 100} ${s.distanceUnit}), or the same distance a little faster.`,
        apply: { distanceKm: nextKm },
      };
    }
    if (dur > 0) {
      const next = Math.round(dur / 60) + 2;
      return { tone: 'up', target: `${next} min`, why: 'Add a couple of minutes to last time.', apply: { durationSec: next * 60 } };
    }
    return undefined;
  }

  // Timed holds
  const best = Math.max(0, ...last.sets.map((x) => x.durationSec ?? 0));
  if (!best) return undefined;
  const next = best + Math.max(5, Math.round((best * 0.1) / 5) * 5);
  return { tone: 'up', target: `${next} sec`, why: `Last time your best was ${best} sec.`, apply: { durationSec: next } };
}

// ---------- insights ----------

const GROUPS: Record<string, string[]> = {
  Chest: ['Chest'],
  Back: ['Back', 'Lower Back', 'Traps'],
  Legs: ['Quads', 'Glutes', 'Hamstrings', 'Calves'],
  Shoulders: ['Shoulders'],
  Arms: ['Biceps', 'Triceps', 'Forearms'],
  Core: ['Core', 'Obliques'],
  Cardio: ['Cardio'],
};

export interface Insight {
  kind: 'plateau' | 'balance';
  title: string;
  detail: string;
  exerciseId?: string;
}

const DAY = 86_400_000;

export function insights(workouts: Workout[], exercises: Map<string, Exercise>, now = Date.now()): Insight[] {
  const finished = workouts.filter(isFinished);
  const out: Insight[] = [];

  // Stalled lifts trained in the last month.
  const ids = new Set<string>();
  for (const w of finished) if (now - w.startedAt < 30 * DAY) for (const e of w.exercises) ids.add(e.exerciseId);
  for (const id of ids) {
    const ex = exercises.get(id);
    if (!ex || ex.kind !== 'weight') continue;
    if (isPlateau(sessionsFor(id, finished)))
      out.push({
        kind: 'plateau',
        exerciseId: id,
        title: `${ex.name} has stalled`,
        detail: 'No new best in 3 sessions. Try a deload week, a rep-range change, or a variation.',
      });
  }

  // Muscle groups you usually train but haven't lately.
  if (finished.length >= 4) {
    const lastHit = new Map<string, number>();
    for (const w of finished)
      for (const e of w.exercises) {
        const ex = exercises.get(e.exerciseId);
        if (!ex || !e.sets.some((s) => s.done)) continue;
        for (const [g, ms] of Object.entries(GROUPS))
          if (ex.muscles.some((m) => ms.includes(m))) lastHit.set(g, Math.max(lastHit.get(g) ?? 0, w.startedAt));
      }
    const stale = [...lastHit.entries()]
      .map(([g, t]) => ({ g, days: Math.floor((now - t) / DAY) }))
      .filter((x) => x.days >= 10 && x.days <= 60)
      .sort((a, b) => b.days - a.days);
    for (const x of stale.slice(0, 2))
      out.push({ kind: 'balance', title: `${x.g}: ${x.days} days since last trained`, detail: `Work some ${x.g.toLowerCase()} into your next session to keep things balanced.` });
  }
  return out.slice(0, 4);
}
