import { useEffect, useMemo, useRef, useState } from 'react';
import { useNav } from '../lib/nav';
import { useSettings, useTick } from '../lib/hooks';
import { Icon } from '../components/Icon';
import { Seg } from '../components/ui';
import { beep, keepAwake, unlockAudio, vibrate } from '../lib/alerts';
import { buildPhases, locate, PRESETS, totalSec, type IntervalConfig, type IntervalMode } from '../lib/intervals';
import { fmtClock } from '../lib/units';

const MODE_HELP: Record<IntervalMode, string> = {
  tabata: 'Work hard, rest briefly, repeat. Classic Tabata is 8 × 20s on / 10s off.',
  emom: 'Every minute on the minute: do your reps, rest for what’s left of the minute.',
  amrap: 'As many rounds as possible before the clock runs out. Tap +1 each round.',
  custom: 'Set your own work, rest and rounds.',
};

export function TimerScreen() {
  const { close } = useNav();
  const settings = useSettings();
  const [cfg, setCfg] = useState<IntervalConfig>(PRESETS.tabata);
  // Running state: started timestamp, and seconds already elapsed before the last pause.
  const [run, setRun] = useState<{ startedAt: number | null; base: number } | null>(null);
  const [rounds, setRounds] = useState(0);
  const phases = useMemo(() => buildPhases(cfg), [cfg]);
  const now = useTick(200, !!run?.startedAt);
  const elapsed = run ? run.base + (run.startedAt ? (now - run.startedAt) / 1000 : 0) : 0;
  const pos = run ? locate(phases, elapsed) : null;
  const finished = run && !pos;
  const last = useRef<{ index: number; sec: number }>({ index: -1, sec: -1 });

  // Cues: beep at each phase change and in the last 3 seconds.
  useEffect(() => {
    if (!run?.startedAt) return;
    if (!pos) {
      vibrate([300, 120, 300, 120, 300]);
      if (settings.restSound) [0, 250, 500].forEach((d) => setTimeout(() => beep(1046, 220), d));
      setRun((r) => (r ? { startedAt: null, base: totalSec(phases) } : r));
      return;
    }
    const sec = Math.ceil(pos.left);
    if (pos.index !== last.current.index) {
      vibrate(pos.phase.kind === 'work' ? 300 : 150);
      if (settings.restSound) beep(pos.phase.kind === 'work' ? 1046 : 660, 300);
    } else if (sec !== last.current.sec && sec <= 3 && sec >= 1) {
      if (settings.restSound) beep(880, 120);
    }
    last.current = { index: pos.index, sec };
  });

  useEffect(() => {
    void keepAwake(!!run?.startedAt);
  }, [run?.startedAt]);
  useEffect(() => () => void keepAwake(false), []);

  const setMode = (m: IntervalMode) => {
    setCfg(PRESETS[m]);
    setRun(null);
    setRounds(0);
  };
  const start = () => {
    unlockAudio();
    last.current = { index: -1, sec: -1 };
    setRun({ startedAt: Date.now(), base: 0 });
    setRounds(0);
  };
  const pause = () => setRun((r) => (r?.startedAt ? { startedAt: null, base: r.base + (Date.now() - r.startedAt) / 1000 } : r));
  const resume = () => {
    unlockAudio();
    setRun((r) => (r && !r.startedAt ? { ...r, startedAt: Date.now() } : r));
  };

  const phase = pos?.phase;
  const phaseLabel = finished ? 'Done' : !run ? 'Ready' : phase?.kind === 'prep' ? 'Get ready' : phase?.kind === 'rest' ? 'Rest' : 'Work';
  const clock = finished ? 0 : run ? Math.ceil(pos?.left ?? 0) : totalSec(phases) - (phases[0]?.kind === 'prep' ? phases[0].sec : 0);

  const field = (key: 'work' | 'rest' | 'rounds' | 'minutes', label: string, step: number, min: number) => (
    <div className="field" style={{ flex: 1 }}>
      <span className="label">{label}</span>
      <div className="row" style={{ gap: 6 }}>
        <button className="icon-btn" aria-label={`Less ${label}`} onClick={() => setCfg((c) => ({ ...c, [key]: Math.max(min, c[key] - step) }))}>
          <Icon name="minus" />
        </button>
        <div className="grow num" style={{ textAlign: 'center', fontWeight: 650, fontSize: 17 }} aria-live="polite">
          {key === 'work' || key === 'rest' ? fmtClock(cfg[key]) : cfg[key]}
        </div>
        <button className="icon-btn" aria-label={`More ${label}`} onClick={() => setCfg((c) => ({ ...c, [key]: c[key] + step }))}>
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="overlay-inner">
      <header className="top">
        <div className="top-row">
          <button className="icon-btn outline" aria-label="Back" onClick={close}>
            <Icon name="back" />
          </button>
          <div className="top-center">
            <h1>Interval timer</h1>
            <div className="sub">{fmtClock(totalSec(phases))} total incl. 10s countdown</div>
          </div>
          <span style={{ width: 44 }} />
        </div>
        <Seg
          label="Timer mode"
          value={cfg.mode}
          onChange={setMode}
          options={[
            { value: 'tabata', label: 'Tabata' },
            { value: 'emom', label: 'EMOM' },
            { value: 'amrap', label: 'AMRAP' },
            { value: 'custom', label: 'Custom' },
          ]}
        />
      </header>
      <div className="body">
        <div className="card timer-face" role="timer" aria-live="off">
          <div className={`timer-phase ${phase?.kind === 'rest' || phase?.kind === 'prep' ? 'phase-rest' : 'phase-work'}`}>{phaseLabel}</div>
          <div className="timer-clock">{fmtClock(clock)}</div>
          <div className="muted num">
            {cfg.mode === 'amrap'
              ? `Rounds: ${rounds}`
              : phase && phase.round
                ? `Round ${phase.round} of ${phase.rounds}`
                : `${phases.filter((p) => p.kind === 'work').length} rounds`}
          </div>
          <div className="row" style={{ marginTop: 12, gap: 10 }}>
            {run && (
              <button className="icon-btn" style={{ width: 56, height: 56, borderRadius: 28 }} aria-label="Reset" onClick={() => setRun(null)}>
                <Icon name="reset" />
              </button>
            )}
            {!run || finished ? (
              <button className="btn primary" style={{ minWidth: 160, minHeight: 56, borderRadius: 28 }} onClick={start}>
                <Icon name="play" size={18} /> {finished ? 'Again' : 'Start'}
              </button>
            ) : run.startedAt ? (
              <button className="btn solid" style={{ minWidth: 160, minHeight: 56, borderRadius: 28 }} onClick={pause}>
                <Icon name="pause" size={18} /> Pause
              </button>
            ) : (
              <button className="btn primary" style={{ minWidth: 160, minHeight: 56, borderRadius: 28 }} onClick={resume}>
                <Icon name="play" size={18} /> Resume
              </button>
            )}
            {cfg.mode === 'amrap' && run && !finished && (
              <button className="icon-btn accent" style={{ width: 56, height: 56, borderRadius: 28, fontWeight: 700 }} aria-label="Add a round" onClick={() => setRounds((r) => r + 1)}>
                +1
              </button>
            )}
          </div>
        </div>

        {!run && (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <p className="muted">{MODE_HELP[cfg.mode]}</p>
            {(cfg.mode === 'tabata' || cfg.mode === 'custom') && (
              <>
                <div className="row" style={{ gap: 12 }}>
                  {field('work', 'Work', 5, 5)}
                  {field('rest', 'Rest', 5, 0)}
                </div>
                {field('rounds', 'Rounds', 1, 1)}
              </>
            )}
            {(cfg.mode === 'emom' || cfg.mode === 'amrap') && field('minutes', 'Minutes', 1, 1)}
          </div>
        )}
      </div>
    </div>
  );
}
