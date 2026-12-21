import type { Settings } from './types';

export const KG_PER_LB = 0.45359237;
export const KM_PER_MI = 1.609344;

const trim = (n: number, digits = 1) => {
  const f = Math.round(n * 10 ** digits) / 10 ** digits;
  return Number.isInteger(f) ? String(f) : f.toFixed(digits).replace(/0+$/, '');
};

export const kgTo = (kg: number, unit: Settings['weightUnit']) => (unit === 'kg' ? kg : kg / KG_PER_LB);
export const toKg = (v: number, unit: Settings['weightUnit']) => (unit === 'kg' ? v : v * KG_PER_LB);
export const kmTo = (km: number, unit: Settings['distanceUnit']) => (unit === 'km' ? km : km / KM_PER_MI);
export const toKm = (v: number, unit: Settings['distanceUnit']) => (unit === 'km' ? v : v * KM_PER_MI);

/** Weight in the user's unit, rounded for display ("185", "82.5"). */
export const fmtWeight = (kg: number | undefined, unit: Settings['weightUnit']) =>
  kg == null ? '' : trim(kgTo(kg, unit));

export const fmtDistance = (km: number | undefined, unit: Settings['distanceUnit']) =>
  km == null ? '' : trim(kmTo(km, unit), 2);

/** 75 → "1:15", 3725 → "1:02:05" */
export function fmtClock(sec: number) {
  sec = Math.max(0, Math.round(sec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** "1:30" / "90" / "1:02:05" → seconds. Plain numbers are minutes for cardio-style input. */
export function parseClock(text: string, plainNumberIs: 'sec' | 'min' = 'sec'): number | undefined {
  const t = text.trim();
  if (!t) return undefined;
  if (/^\d+(\.\d+)?$/.test(t)) return Math.round(parseFloat(t) * (plainNumberIs === 'min' ? 60 : 1));
  const parts = t.split(':').map((p) => parseInt(p, 10));
  if (parts.some((p) => Number.isNaN(p))) return undefined;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

export function fmtDuration(sec: number) {
  const m = Math.round(sec / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

export const fmtNumber = (n: number) => Math.round(n).toLocaleString('en-US');

/** Pace in seconds per distance unit. */
export const pace = (durationSec: number, km: number, unit: Settings['distanceUnit']) =>
  km > 0 ? durationSec / kmTo(km, unit) : undefined;
