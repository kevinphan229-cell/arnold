import { useState } from 'react';
import type { Point } from '../lib/stats';

/** Simple responsive line chart. `fmt` formats a raw value for labels. */
export function LineChart({ points, fmt, height = 200, label }: { points: Point[]; fmt: (v: number) => string; height?: number; label: string }) {
  const [sel, setSel] = useState<number | null>(null);
  if (points.length === 0) return <p className="empty">No data yet.</p>;
  const W = 340;
  const H = height;
  const pad = { l: 8, r: 8, t: 16, b: 24 };
  const vs = points.map((p) => p.v);
  let lo = Math.min(...vs);
  let hi = Math.max(...vs);
  if (hi === lo) {
    hi += Math.abs(hi) * 0.1 || 1;
    lo -= Math.abs(lo) * 0.1 || 1;
  }
  const span = hi - lo;
  lo -= span * 0.12;
  hi += span * 0.12;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const x = (t: number, i: number) =>
    pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : t1 === t0 ? (i / (points.length - 1)) * (W - pad.l - pad.r) : ((t - t0) / (t1 - t0)) * (W - pad.l - pad.r));
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo)) * (H - pad.t - pad.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t, i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const s = sel ?? points.length - 1;
  const sp = points[s];
  const date = (t: number) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const grid = [0.25, 0.5, 0.75].map((f) => pad.t + f * (H - pad.t - pad.b));

  return (
    <div>
      <div className="row" style={{ alignItems: 'baseline', marginBottom: 4 }}>
        <div className="num" style={{ fontSize: 24, fontWeight: 700 }}>
          {fmt(sp.v)}
        </div>
        <div className="muted" style={{ fontSize: 13 }}>
          {date(sp.t)}
        </div>
      </div>
      <svg
        className="chart"
        viewBox={`0 0 ${W} ${H}`}
        width="100%"
        role="img"
        aria-label={`${label}: ${points.length} sessions, latest ${fmt(points[points.length - 1].v)}, best ${fmt(Math.max(...vs))}`}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - r.left) / r.width) * W;
          let best = 0;
          points.forEach((p, i) => {
            if (Math.abs(x(p.t, i) - px) < Math.abs(x(points[best].t, best) - px)) best = i;
          });
          setSel(best);
        }}
        onPointerLeave={() => setSel(null)}
        style={{ touchAction: 'pan-y', display: 'block' }}
      >
        {grid.map((gy) => (
          <line key={gy} x1={pad.l} x2={W - pad.r} y1={gy} y2={gy} stroke="var(--line)" strokeWidth="1" />
        ))}
        <path d={d} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <circle key={i} cx={x(p.t, i)} cy={y(p.v)} r={i === s ? 5 : 3} fill={i === s ? 'var(--accent)' : 'var(--surface)'} stroke="var(--accent)" strokeWidth="2" />
        ))}
        <line x1={x(sp.t, s)} x2={x(sp.t, s)} y1={pad.t} y2={H - pad.b} stroke="var(--accent)" strokeOpacity="0.35" strokeDasharray="3 3" />
        <text x={pad.l} y={H - 6}>
          {date(t0)}
        </text>
        {points.length > 1 && (
          <text x={W - pad.r} y={H - 6} textAnchor="end">
            {date(t1)}
          </text>
        )}
      </svg>
    </div>
  );
}
