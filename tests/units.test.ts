import { describe, expect, it } from 'vitest';
import { fmtClock, fmtDistance, fmtWeight, parseClock, toKg, toKm } from '../src/lib/units';

describe('units', () => {
  it('round-trips lb through kg without drift', () => {
    for (const lb of [45, 135, 185, 202.5, 315]) expect(fmtWeight(toKg(lb, 'lb'), 'lb')).toBe(String(lb));
  });
  it('formats kg', () => {
    expect(fmtWeight(82.5, 'kg')).toBe('82.5');
    expect(fmtWeight(undefined, 'kg')).toBe('');
  });
  it('round-trips miles', () => {
    expect(fmtDistance(toKm(3.1, 'mi'), 'mi')).toBe('3.1');
  });
  it('formats clocks', () => {
    expect(fmtClock(75)).toBe('1:15');
    expect(fmtClock(3725)).toBe('1:02:05');
    expect(fmtClock(-3)).toBe('0:00');
  });
  it('parses clocks', () => {
    expect(parseClock('1:30')).toBe(90);
    expect(parseClock('20', 'min')).toBe(1200);
    expect(parseClock('abc')).toBeUndefined();
  });
});
