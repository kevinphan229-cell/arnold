import { useMemo, useState } from 'react';
import { useSettings, useWorkouts, useWorkoutsLoaded } from '../lib/hooks';
import { useNav } from '../lib/nav';
import { Icon } from '../components/Icon';
import { dayKey, doneSets, isFinished, workoutDurationSec, workoutVolumeKg } from '../lib/stats';
import { fmtDuration, fmtNumber, kgTo } from '../lib/units';

const DOW = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function HistoryScreen() {
  const workouts = useWorkouts();
  const loaded = useWorkoutsLoaded();
  const settings = useSettings();
  const { open } = useNav();
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  });
  const [day, setDay] = useState<string | null>(null);

  const finished = useMemo(() => workouts.filter(isFinished), [workouts]);
  const byDay = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of finished) m.set(dayKey(w.startedAt), (m.get(dayKey(w.startedAt)) ?? 0) + 1);
    return m;
  }, [finished]);

  const m = new Date(month);
  const first = (m.getDay() + 6) % 7;
  const daysIn = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
  const todayKey = dayKey(Date.now());
  const shift = (n: number) => {
    setMonth(new Date(m.getFullYear(), m.getMonth() + n, 1).getTime());
    setDay(null);
  };
  const monthCount = finished.filter((w) => {
    const d = new Date(w.startedAt);
    return d.getFullYear() === m.getFullYear() && d.getMonth() === m.getMonth();
  }).length;

  const list = day ? finished.filter((w) => dayKey(w.startedAt) === day) : finished;
  const groups = useMemo(() => {
    const g: { label: string; items: typeof list }[] = [];
    for (const w of list) {
      const label = new Date(w.startedAt).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
      if (g[g.length - 1]?.label !== label) g.push({ label, items: [] });
      g[g.length - 1].items.push(w);
    }
    return g;
  }, [list]);

  return (
    <div className="screen">
      <header className="top">
        <div className="top-row">
          <h1 className="top-title">History</h1>
        </div>
        <div className="stats">
          <div>
            <div className="label">Workouts</div>
            <div className="value">{finished.length}</div>
          </div>
          <div>
            <div className="label">This month</div>
            <div className="value">{monthCount}</div>
          </div>
          <div>
            <div className="label">Hours</div>
            <div className="value">{Math.round(finished.reduce((a, w) => a + workoutDurationSec(w), 0) / 3600)}</div>
          </div>
        </div>
      </header>
      <div className="body">
        <div className="card">
          <div className="row" style={{ marginBottom: 8 }}>
            <button className="icon-btn ghost" aria-label="Previous month" onClick={() => shift(-1)}>
              <Icon name="back" />
            </button>
            <div className="grow" style={{ textAlign: 'center', fontWeight: 650 }}>
              {m.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
            </div>
            <button className="icon-btn ghost" aria-label="Next month" onClick={() => shift(1)} style={{ transform: 'rotate(180deg)' }}>
              <Icon name="back" />
            </button>
          </div>
          <div className="cal">
            {DOW.map((d, i) => (
              <div key={i} className="dow" aria-hidden="true">
                {d}
              </div>
            ))}
            {Array.from({ length: first }, (_, i) => (
              <div key={`b${i}`} />
            ))}
            {Array.from({ length: daysIn }, (_, i) => {
              const k = `${m.getFullYear()}-${m.getMonth() + 1}-${i + 1}`;
              const n = byDay.get(k) ?? 0;
              return (
                <button
                  key={k}
                  className={`${n ? 'has' : ''} ${k === todayKey ? 'today' : ''}`}
                  aria-pressed={day === k}
                  aria-label={`${m.toLocaleDateString('en-US', { month: 'long' })} ${i + 1}${n ? `, ${n} workout${n > 1 ? 's' : ''}` : ''}`}
                  disabled={!n}
                  style={!n ? { opacity: 1 } : undefined}
                  onClick={() => setDay(day === k ? null : k)}
                >
                  {i + 1}
                  {n > 0 && <span className="dot" />}
                </button>
              );
            })}
          </div>
        </div>

        {day && (
          <button className="btn small" onClick={() => setDay(null)} style={{ alignSelf: 'flex-start' }}>
            <Icon name="close" size={16} /> Showing one day · Show all
          </button>
        )}

        {groups.map((g) => (
          <div key={g.label} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="section-title">
              <span>{g.label}</span>
            </div>
            {g.items.map((w) => (
              <button key={w.id} className="card" style={{ textAlign: 'left' }} onClick={() => open({ t: 'workout', id: w.id })}>
                <div className="row">
                  <div
                    className="thumb"
                    style={{ flexDirection: 'column', gap: 0, fontWeight: 700, color: 'var(--text)' }}
                    aria-hidden="true"
                  >
                    <span style={{ fontSize: 10, color: 'var(--muted)', textTransform: 'uppercase' }}>
                      {new Date(w.startedAt).toLocaleDateString('en-US', { weekday: 'short' })}
                    </span>
                    <span style={{ fontSize: 17, lineHeight: 1 }}>{new Date(w.startedAt).getDate()}</span>
                  </div>
                  <div className="grow">
                    <div className="name ellipsis">{w.name}</div>
                    <div className="meta">
                      {fmtDuration(workoutDurationSec(w))} · {doneSets(w).length} sets ·{' '}
                      {fmtNumber(kgTo(workoutVolumeKg(w), settings.weightUnit))} {settings.weightUnit}
                    </div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        ))}

        {loaded && !finished.length && (
          <div className="card empty">
            <h3>No workouts yet</h3>
            <p>Finished workouts show up here. Tap one to view or edit it.</p>
          </div>
        )}
      </div>
    </div>
  );
}
