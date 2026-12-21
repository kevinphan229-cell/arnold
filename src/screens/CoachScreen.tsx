import { useRef, useState } from 'react';
import { useExercises, useSettings, useWorkouts } from '../lib/hooks';
import { useNav } from '../lib/nav';
import { Markdown, Seg, useUI } from '../components/ui';
import { Icon, kindIcon } from '../components/Icon';
import { db } from '../lib/db';
import { friendlyError, generateWorkout, historyContext, streamChat, type GeneratedWorkout } from '../lib/coach';
import { getActiveWorkout, materialize, startWorkout } from '../lib/actions';
import { uid } from '../lib/id';
import { ChatPanel } from './ChatScreen';

type Mode = 'generate' | 'review' | 'chat';

const IDEAS = [
  '45-min upper body, dumbbells only',
  'Leg day focused on strength',
  '20-minute HIIT, no equipment',
  'Easy recovery cardio + mobility',
  'Full body for a hotel gym',
];

export function CoachScreen() {
  const settings = useSettings();
  const { open } = useNav();
  const [mode, setMode] = useState<Mode>('generate');

  return (
    <div className="screen">
      <header className="top">
        <div className="top-row">
          <h1 className="top-title">Coach</h1>
          <span className="sub" style={{ fontSize: 12 }}>
            Powered by Claude
          </span>
        </div>
        <Seg
          label="Coach mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'generate', label: 'Build' },
            { value: 'review', label: 'Review' },
            { value: 'chat', label: 'Chat' },
          ]}
        />
      </header>
      <div className="body">
        {!settings.anthropicKey ? (
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ color: 'var(--accent)' }}>
              <Icon name="spark" size={32} stroke={1.8} />
            </div>
            <h3 style={{ fontSize: 18 }}>Set up your coach</h3>
            <p className="muted">
              The coach uses Claude with your own Anthropic API key. The key stays on this phone and requests go straight to
              Anthropic. You pay Anthropic for what you use.
            </p>
            <button className="btn primary" onClick={() => open({ t: 'settings' })}>
              Add API key in Settings
            </button>
          </div>
        ) : mode === 'generate' ? (
          <Generate />
        ) : mode === 'review' ? (
          <Review />
        ) : (
          <ChatPanel />
        )}
      </div>
    </div>
  );
}

function Generate() {
  const settings = useSettings();
  const workouts = useWorkouts();
  const { list } = useExercises();
  const { open } = useNav();
  const { toast } = useUI();
  const [req, setReq] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [plan, setPlan] = useState<GeneratedWorkout | null>(null);

  const go = async () => {
    setBusy(true);
    setErr('');
    setPlan(null);
    try {
      setPlan(await generateWorkout(req.trim(), { workouts, exercises: list, settings }));
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  const start = async () => {
    if (!plan) return;
    const active = await getActiveWorkout();
    if (active) {
      toast('Finish or discard your current workout first');
      return open({ t: 'workout', id: active.id });
    }
    const exercises = await materialize(plan, list, settings);
    const id = await startWorkout({ name: plan.name, exercises });
    open({ t: 'workout', id });
  };
  const save = async () => {
    if (!plan) return;
    const exercises = await materialize(plan, list, settings);
    await db.templates.add({ id: uid(), name: plan.name, exercises, updatedAt: Date.now() });
    toast('Saved to templates');
  };

  return (
    <>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <label className="field">
          <span className="label">What do you want to train?</span>
          <textarea
            className="input"
            value={req}
            onChange={(e) => setReq(e.target.value)}
            placeholder="e.g. 45-min push day, I only have dumbbells up to 50 lb"
          />
        </label>
        <div className="chips">
          {IDEAS.map((i) => (
            <button key={i} className="chip" onClick={() => setReq(i)}>
              {i}
            </button>
          ))}
        </div>
        <button className="btn primary" disabled={!req.trim() || busy} onClick={go}>
          <Icon name="spark" size={18} /> {busy ? 'Building your workout…' : 'Build workout'}
        </button>
        {err && <p className="error">{err}</p>}
      </div>
      {plan && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <h3 style={{ fontSize: 18 }}>{plan.name}</h3>
          <p className="muted">{plan.summary}</p>
          <div className="list">
            {plan.exercises.map((e, i) => {
              const known = list.find((x) => x.name.toLowerCase() === e.name.toLowerCase());
              return (
                <div key={i} className="list-item">
                  <div className={`thumb ${e.kind === 'cardio' ? 'cardio' : ''}`} style={{ width: 40, height: 40, borderRadius: 12 }}>
                    <Icon name={kindIcon(e.kind)} />
                  </div>
                  <div className="grow">
                    <div style={{ fontWeight: 600 }}>
                      {e.name}
                      {!known && <span className="meta"> · new</span>}
                    </div>
                    <div className="meta">
                      {e.sets.length} × {describeSet(e.sets[0], settings.weightUnit, settings.distanceUnit)}
                      {e.note ? ` · ${e.note}` : ''}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="row" style={{ gap: 8 }}>
            <button className="btn" style={{ flex: 1 }} onClick={save}>
              Save template
            </button>
            <button className="btn primary" style={{ flex: 1 }} onClick={start}>
              <Icon name="play" size={16} /> Start now
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function describeSet(s: GeneratedWorkout['exercises'][number]['sets'][number] | undefined, wu: string, du: string) {
  if (!s) return '—';
  const parts: string[] = [];
  if (s.reps) parts.push(`${s.reps} reps`);
  if (s.weight) parts.push(`${s.weight} ${wu}`);
  if (s.duration_sec) parts.push(s.duration_sec >= 120 ? `${Math.round(s.duration_sec / 60)} min` : `${s.duration_sec}s`);
  if (s.distance) parts.push(`${s.distance} ${du}`);
  return parts.join(' @ ') || 'as prescribed';
}

function Review() {
  const settings = useSettings();
  const workouts = useWorkouts();
  const { map } = useExercises();
  const [focus, setFocus] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const abort = useRef<AbortController | null>(null);

  const go = async () => {
    setBusy(true);
    setErr('');
    setText('');
    abort.current = new AbortController();
    try {
      await streamChat(
        [
          {
            role: 'user',
            content: `Review my recent training.${focus.trim() ? ` I especially want to know: ${focus.trim()}` : ''}
Cover: consistency, progress on key lifts and cardio, plateaus, muscle-group balance, and 3 specific changes for the next 2–4 weeks. Keep it under 350 words.`,
          },
        ],
        historyContext(workouts, map, settings, 40),
        settings,
        setText,
        { effort: 'high', signal: abort.current.signal },
      );
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p className="muted">The coach reads your last 40 workouts and personal bests, then gives you a progress review.</p>
        <label className="field">
          <span className="label">Anything specific? (optional)</span>
          <input className="input" value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="e.g. Why has my bench stalled?" />
        </label>
        {busy ? (
          <button className="btn" onClick={() => abort.current?.abort()}>
            Stop
          </button>
        ) : (
          <button className="btn primary" onClick={go} disabled={!workouts.some((w) => w.endedAt)}>
            <Icon name="spark" size={18} /> Review my progress
          </button>
        )}
        {!workouts.some((w) => w.endedAt) && <p className="meta">Log a workout first so there's something to review.</p>}
        {err && <p className="error">{err}</p>}
      </div>
      {(text || busy) && <div className="card">{text ? <Markdown text={text} /> : <p className="muted">Thinking…</p>}</div>}
    </>
  );
}
