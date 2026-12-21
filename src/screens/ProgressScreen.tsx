import { useMemo, useState } from 'react';
import { useExercises, useSettings, useWorkouts, useWorkoutsLoaded } from '../lib/hooks';
import { Icon, kindIcon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { LineChart } from '../components/Chart';
import { computePRs, dayKey, isFinished, metricsFor, series, weekStart, weekStreak, PR_LABEL, type Metric, type PRType } from '../lib/stats';
import { fmtClock, fmtDistance, fmtNumber, fmtWeight, KM_PER_MI } from '../lib/units';
import { KIND_LABEL, type Settings } from '../lib/types';

const METRIC_LABEL: Record<Metric, string> = {
  e1rm: 'Est. 1RM',
  weight: 'Top weight',
  volume: 'Volume',
  reps: 'Top reps',
  duration: 'Time',
  distance: 'Distance',
  pace: 'Pace',
};

function formatter(metric: Metric, s: Settings, bodyweight: boolean) {
  switch (metric) {
    case 'e1rm':
    case 'weight':
      return (v: number) => `${fmtWeight(v, s.weightUnit)} ${s.weightUnit}`;
    case 'volume':
      return bodyweight ? (v: number) => `${fmtNumber(v)} reps` : (v: number) => `${fmtNumber(Number(fmtWeight(v, s.weightUnit)))} ${s.weightUnit}`;
    case 'reps':
      return (v: number) => `${v} reps`;
    case 'duration':
      return (v: number) => fmtClock(v);
    case 'distance':
      return (v: number) => `${fmtDistance(v, s.distanceUnit)} ${s.distanceUnit}`;
    case 'pace':
      return (v: number) => `${fmtClock(s.distanceUnit === 'mi' ? v * KM_PER_MI : v)} /${s.distanceUnit}`;
  }
}

export function ProgressScreen() {
  const workouts = useWorkouts();
  const loaded = useWorkoutsLoaded();
  const settings = useSettings();
  const { map } = useExercises();
  const [picked, setPicked] = useState<string | null>(null);
  const [metric, setMetric] = useState<Metric | null>(null);
  const [choosing, setChoosing] = useState(false);

  const finished = useMemo(() => workouts.filter(isFinished), [workouts]);
  // Exercises with history, most recently trained first.
  const trained = useMemo(() => {
    const seen = new Map<string, number>();
    for (const w of finished) for (const e of w.exercises) if (e.sets.some((s) => s.done) && !seen.has(e.exerciseId)) seen.set(e.exerciseId, w.startedAt);
    return [...seen.keys()].map((id) => map.get(id)).filter((e): e is NonNullable<typeof e> => !!e);
  }, [finished, map]);

  const ex = (picked && map.get(picked)) || trained[0];
  const metrics = ex ? metricsFor(ex.kind) : [];
  const m = metric && metrics.includes(metric) ? metric : metrics[0];
  const pts = ex && m ? series(ex.id, m, workouts) : [];
  const fmt = ex && m ? formatter(m, settings, ex.kind === 'reps') : (v: number) => String(v);

  const { best } = useMemo(() => computePRs(workouts, map), [workouts, map]);
  const bests = ex
    ? (['e1rm', 'weight', 'reps', 'distance', 'duration'] as PRType[])
        .map((t) => ({ t, v: best.get(`${ex.id}:${t}`) }))
        .filter((b): b is { t: PRType; v: number } => b.v != null && b.v > 0)
    : [];

  // Consistency: last 18 weeks, Monday-first columns.
  const days = useMemo(() => new Set(finished.map((w) => dayKey(w.startedAt))), [finished]);
  const weeks = 18;
  const startT = weekStart(Date.now()) - (weeks - 1) * 7 * 86_400_000;
  const cells = Array.from({ length: weeks * 7 }, (_, i) => {
    const d = new Date(startT);
    d.setDate(d.getDate() + i);
    return { k: dayKey(d.getTime()), future: d.getTime() > Date.now() };
  });

  return (
    <div className="screen">
      <header className="top">
        <div className="top-row">
          <h1 className="top-title">Progress</h1>
        </div>
        <div className="stats">
          <div>
            <div className="label">Streak</div>
            <div className="value">{weekStreak(workouts)} wks</div>
          </div>
          <div>
            <div className="label">Exercises</div>
            <div className="value">{trained.length}</div>
          </div>
          <div>
            <div className="label">Last 30d</div>
            <div className="value">{finished.filter((w) => w.startedAt > Date.now() - 30 * 86_400_000).length}</div>
          </div>
        </div>
      </header>
      <div className="body">
        {ex ? (
          <>
            <button className="card row" style={{ textAlign: 'left' }} onClick={() => setChoosing(true)} aria-label={`Exercise: ${ex.name}. Change`}>
              <div className={`thumb ${ex.kind === 'cardio' ? 'cardio' : ''}`}>
                <Icon name={kindIcon(ex.kind)} size={24} />
              </div>
              <div className="grow">
                <div className="name ellipsis">{ex.name}</div>
                <div className="meta">
                  {KIND_LABEL[ex.kind]} · {pts.length} session{pts.length === 1 ? '' : 's'}
                </div>
              </div>
              <span className="pill">Change</span>
            </button>
            <div className="chips" role="group" aria-label="Metric">
              {metrics.map((x) => (
                <button key={x} className="chip" aria-pressed={x === m} onClick={() => setMetric(x)}>
                  {METRIC_LABEL[x]}
                </button>
              ))}
            </div>
            <div className="card">
              <LineChart points={pts} fmt={fmt} label={`${ex.name} ${m ? METRIC_LABEL[m] : ''}`} />
              {m === 'pace' && <p className="meta">Lower is faster.</p>}
            </div>
            {bests.length > 0 && (
              <>
                <div className="section-title">
                  <span>Personal bests</span>
                </div>
                <div className="card list" style={{ padding: '4px 14px' }}>
                  {bests.map((b) => (
                    <div key={b.t} className="list-item" style={{ minHeight: 48 }}>
                      <span style={{ color: 'var(--accent)' }}>
                        <Icon name="trophy" size={18} />
                      </span>
                      <span className="grow">{PR_LABEL[b.t]}</span>
                      <span className="num" style={{ fontWeight: 650 }}>
                        {b.t === 'e1rm' || b.t === 'weight'
                          ? `${fmtWeight(b.v, settings.weightUnit)} ${settings.weightUnit}`
                          : b.t === 'reps'
                            ? `${b.v} reps`
                            : b.t === 'distance'
                              ? `${fmtDistance(b.v, settings.distanceUnit)} ${settings.distanceUnit}`
                              : fmtClock(b.v)}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        ) : (
          loaded && <div className="card empty">
            <h3>Nothing to chart yet</h3>
            <p>Finish a workout and your progress per exercise appears here.</p>
          </div>
        )}

        <div className="section-title">
          <span>Consistency</span>
        </div>
        <div className="card">
          <div className="heat" role="img" aria-label={`Training days over the last ${weeks} weeks: ${cells.filter((c) => days.has(c.k)).length}`}>
            {cells.map((c) => (
              <span key={c.k} className={days.has(c.k) ? 'on' : ''} style={c.future ? { opacity: 0.3 } : undefined} />
            ))}
          </div>
          <p className="meta" style={{ marginTop: 8 }}>
            Last {weeks} weeks · each square is a day
          </p>
        </div>
      </div>

      {choosing && (
        <Sheet title="Choose exercise" onClose={() => setChoosing(false)}>
          <div className="list">
            {trained.map((e) => (
              <button
                key={e.id}
                className="list-item"
                onClick={() => {
                  setPicked(e.id);
                  setMetric(null);
                  setChoosing(false);
                }}
              >
                <div className={`thumb ${e.kind === 'cardio' ? 'cardio' : ''}`} style={{ width: 40, height: 40, borderRadius: 12 }}>
                  <Icon name={kindIcon(e.kind)} />
                </div>
                <span className="grow" style={{ fontWeight: 600 }}>
                  {e.name}
                </span>
                {e.id === ex?.id && <Icon name="check" />}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </div>
  );
}
