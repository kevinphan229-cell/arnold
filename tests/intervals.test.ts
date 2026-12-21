import { describe, expect, it } from 'vitest';
import { buildPhases, locate, PRESETS, totalSec } from '../src/lib/intervals';

describe('interval timer', () => {
  it('tabata is 8 × 20/10 with no trailing rest, plus prep', () => {
    const p = buildPhases(PRESETS.tabata);
    expect(p.filter((x) => x.kind === 'work')).toHaveLength(8);
    expect(p.filter((x) => x.kind === 'rest')).toHaveLength(7);
    expect(totalSec(p)).toBe(10 + 8 * 20 + 7 * 10);
  });
  it('emom has one minute per round', () => {
    const p = buildPhases({ ...PRESETS.emom, minutes: 5 }, 0);
    expect(p.map((x) => x.sec)).toEqual([60, 60, 60, 60, 60]);
  });
  it('locates the running phase', () => {
    const p = buildPhases(PRESETS.tabata);
    expect(locate(p, 5)?.phase.kind).toBe('prep');
    expect(locate(p, 12)?.phase.kind).toBe('work');
    expect(locate(p, 12)?.left).toBe(18);
    expect(locate(p, 31)?.phase.kind).toBe('rest');
    expect(locate(p, totalSec(p))).toBeNull();
  });
});
