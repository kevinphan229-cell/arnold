// Interval timer schedule: a flat list of phases built from a preset.

export type IntervalMode = 'tabata' | 'emom' | 'amrap' | 'custom';

export interface IntervalConfig {
  mode: IntervalMode;
  work: number; // seconds
  rest: number; // seconds
  rounds: number;
  minutes: number; // EMOM / AMRAP length
}

export interface Phase {
  kind: 'prep' | 'work' | 'rest';
  sec: number;
  round: number;
  rounds: number;
}

export const PRESETS: Record<IntervalMode, IntervalConfig> = {
  tabata: { mode: 'tabata', work: 20, rest: 10, rounds: 8, minutes: 0 },
  emom: { mode: 'emom', work: 60, rest: 0, rounds: 10, minutes: 10 },
  amrap: { mode: 'amrap', work: 0, rest: 0, rounds: 1, minutes: 12 },
  custom: { mode: 'custom', work: 40, rest: 20, rounds: 6, minutes: 0 },
};

export function buildPhases(c: IntervalConfig, prep = 10): Phase[] {
  const out: Phase[] = [];
  if (prep > 0) out.push({ kind: 'prep', sec: prep, round: 0, rounds: 0 });
  if (c.mode === 'amrap') {
    out.push({ kind: 'work', sec: c.minutes * 60, round: 1, rounds: 1 });
    return out;
  }
  if (c.mode === 'emom') {
    for (let i = 1; i <= c.minutes; i++) out.push({ kind: 'work', sec: 60, round: i, rounds: c.minutes });
    return out;
  }
  for (let i = 1; i <= c.rounds; i++) {
    out.push({ kind: 'work', sec: c.work, round: i, rounds: c.rounds });
    if (c.rest > 0 && i < c.rounds) out.push({ kind: 'rest', sec: c.rest, round: i, rounds: c.rounds });
  }
  return out;
}

export const totalSec = (phases: Phase[]) => phases.reduce((a, p) => a + p.sec, 0);

/** Which phase is running after `elapsed` seconds, and how long is left in it. */
export function locate(phases: Phase[], elapsed: number) {
  let t = elapsed;
  for (let i = 0; i < phases.length; i++) {
    if (t < phases[i].sec) return { index: i, phase: phases[i], left: phases[i].sec - t };
    t -= phases[i].sec;
  }
  return null; // finished
}
