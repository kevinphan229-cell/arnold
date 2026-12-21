import { describe, expect, it } from 'vitest';
import { computePRs, e1rm, previousSets, series, weekStart, weekStreak, workoutVolumeKg } from '../src/lib/stats';
import type { Exercise, Workout } from '../src/lib/types';

const bench: Exercise = { id: 'bench', name: 'Bench Press', kind: 'weight', muscles: ['Chest'] };
const run: Exercise = { id: 'run', name: 'Running', kind: 'cardio', muscles: ['Cardio'] };
const ex = new Map([bench, run].map((e) => [e.id, e]));
const DAY = 86_400_000;

let n = 0;
function w(daysAgo: number, sets: { kg?: number; reps?: number; done?: boolean; sec?: number; km?: number; ex?: string }[], finished = true): Workout {
  const t = new Date(2026, 11, 21, 12).getTime() - daysAgo * DAY;
  return {
    id: `w${n++}`,
    name: 'W',
    startedAt: t,
    endedAt: finished ? t + 3600_000 : undefined,
    exercises: [
      {
        id: 'we',
        exerciseId: sets[0]?.ex ?? 'bench',
        sets: sets.map((s, i) => ({ id: `s${i}`, weightKg: s.kg, reps: s.reps, durationSec: s.sec, distanceKm: s.km, done: s.done ?? true })),
      },
    ],
  };
}

describe('e1rm', () => {
  it('uses Epley and returns weight for singles', () => {
    expect(e1rm(100, 1)).toBe(100);
    expect(e1rm(100, 10)).toBeCloseTo(133.33, 1);
  });
});

describe('volume', () => {
  it('counts only done sets with weight and reps', () => {
    const x = w(0, [{ kg: 100, reps: 5 }, { kg: 100, reps: 5, done: false }, { reps: 10 }]);
    expect(workoutVolumeKg(x)).toBe(500);
  });
});

describe('previousSets', () => {
  it('returns the most recent finished workout for the exercise, skipping the current one', () => {
    const old = w(7, [{ kg: 80, reps: 8 }]);
    const recent = w(2, [{ kg: 85, reps: 8 }, { kg: 85, reps: 7 }]);
    const live = w(0, [{ kg: 90, reps: 5 }], false);
    const prev = previousSets('bench', [old, recent, live], live.id);
    expect(prev.map((s) => s.weightKg)).toEqual([85, 85]);
  });
  it('is empty with no history', () => {
    expect(previousSets('bench', [])).toEqual([]);
  });
});

describe('computePRs', () => {
  it('does not count the first session, then flags improvements', () => {
    const a = w(10, [{ kg: 100, reps: 5 }]);
    const b = w(5, [{ kg: 100, reps: 5 }]); // ties: no PR
    const c = w(1, [{ kg: 105, reps: 5 }]); // heavier: weight + e1rm PR
    const { events } = computePRs([c, a, b], ex);
    expect(events.map((e) => [e.workoutId, e.type]).sort()).toEqual([
      [c.id, 'e1rm'],
      [c.id, 'weight'],
    ]);
  });
  it('tracks cardio distance', () => {
    const a = w(3, [{ ex: 'run', sec: 1800, km: 5 }]);
    const b = w(1, [{ ex: 'run', sec: 1700, km: 5.5 }]);
    const { events } = computePRs([a, b], ex);
    expect(events.find((e) => e.type === 'distance')?.value).toBe(5.5);
  });
});

describe('weekStreak', () => {
  const now = new Date(2026, 11, 23, 12).getTime(); // a Wednesday
  it('counts consecutive weeks including this one', () => {
    const ws = [0, 7, 14].map((d) => ({ ...w(0, [{ kg: 1, reps: 1 }]), startedAt: now - d * DAY }));
    expect(weekStreak(ws, now)).toBe(3);
  });
  it("doesn't break the streak just because this week is empty", () => {
    const ws = [7, 14].map((d) => ({ ...w(0, [{ kg: 1, reps: 1 }]), startedAt: now - d * DAY }));
    expect(weekStreak(ws, now)).toBe(2);
  });
  it('stops at a gap', () => {
    const ws = [0, 21].map((d) => ({ ...w(0, [{ kg: 1, reps: 1 }]), startedAt: now - d * DAY }));
    expect(weekStreak(ws, now)).toBe(1);
  });
  it('weeks start on Monday', () => {
    expect(new Date(weekStart(now)).getDay()).toBe(1);
  });
});

describe('series', () => {
  it('gives one point per finished workout', () => {
    const a = w(3, [{ kg: 100, reps: 5 }, { kg: 110, reps: 3 }]);
    const b = w(1, [{ kg: 105, reps: 5 }]);
    expect(series('bench', 'weight', [b, a]).map((p) => p.v)).toEqual([110, 105]);
    expect(series('bench', 'volume', [a]).map((p) => p.v)).toEqual([830]);
  });
  it('computes pace in seconds per km', () => {
    const a = w(1, [{ ex: 'run', sec: 1500, km: 5 }]);
    expect(series('run', 'pace', [a])[0].v).toBe(300);
  });
});
