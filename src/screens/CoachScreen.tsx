import { lazy, Suspense, useRef, useState } from 'react';
import { useExercises, useSettings, useWorkouts } from '../lib/hooks';
import { useNav } from '../lib/nav';
import { Markdown, Seg, useUI } from '../components/ui';
import { Icon, kindIcon } from '../components/Icon';
import { ClaudeHandoff } from '../components/ClaudeHandoff';
import { db } from '../lib/db';
import { planPrompt, questionPrompt, reviewPrompt, historyContext } from '../lib/prompts';
import { parsePastedPlan, type GeneratedWorkout } from '../lib/plan';
import { readText } from '../lib/clipboard';
import { getActiveWorkout, materialize, startWorkout } from '../lib/actions';
import { uid } from '../lib/id';

// The paid in-app API coach (and the Claude SDK) loads only for people who added a key.
const loadApi = () => import('../lib/coach');
const ChatPanel = lazy(() => import('./ChatScreen').then((m) => ({ default: m.ChatPanel })));

type Mode = 'build' | 'review' | 'ask';

const IDEAS = [
  '45-min upper body, dumbbells only',
  'Leg day focused on strength',
  '20-minute HIIT, no equipment',
  'Easy recovery cardio + mobility',
  'Full body for a hotel gym',
];

export function CoachScreen() {
  const settings = useSettings();
  const [mode, setMode] = useState<Mode>('build');
  const hasKey = !!settings.anthropicKey;
  return (
    <div className="screen">
      <header className="top">
        <div className="top-row">
          <h1 className="top-title">Coach</h1>
          <span className="sub" style={{ fontSize: 12 }}>
            {hasKey ? 'Claude app or in-app' : 'Free with the Claude app'}
          </span>
        </div>
        <Seg
          label="Coach mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'build', label: 'Build' },
            { value: 'review', label: 'Review' },
            { value: 'ask', label: 'Ask' },
          ]}
        />
      </header>
      <div className="body">
        {mode === 'build' ? <Build /> : mode === 'review' ? <Review /> : <Ask />}
      </div>
    </div>
  );
}

function useCtx() {
  const settings = useSettings();
  const workouts = useWorkouts();
  const { list, map } = useExercises();
  return { settings, workouts, list, map, ctx: { settings, workouts, exercises: map } };
}

function Steps({ children }: { children: React.ReactNode }) {
  return <ol style={{ margin: 0, paddingLeft: 20, fontSize: 14 }} className="muted">{children}</ol>;
}

function Build() {
  const { settings, workouts, list, ctx } = useCtx();
  const [req, setReq] = useState('');
  const [reply, setReply] = useState('');
  const [plan, setPlan] = useState<GeneratedWorkout | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const { toast } = useUI();

  const importReply = (text = reply) => {
    setErr('');
    try {
      setPlan(parsePastedPlan(text));
    } catch (e) {
      setPlan(null);
      setErr((e as Error).message);
    }
  };
  const pasteFromClipboard = async () => {
    const t = await readText();
    if (t == null) return toast('Long-press the box below and choose Paste.');
    setReply(t);
    importReply(t);
  };
  const buildInApp = async () => {
    setBusy(true);
    setErr('');
    setPlan(null);
    const api = await loadApi();
    try {
      setPlan(await api.generateWorkout(req.trim(), { workouts, exercises: list, settings }));
    } catch (e) {
      setErr(api.friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="label">1 · What do you want to train?</div>
        <label className="sr-only" htmlFor="build-req">
          What do you want to train?
        </label>
        <textarea
          id="build-req"
          className="input"
          value={req}
          onChange={(e) => setReq(e.target.value)}
          placeholder="e.g. 45-min push day, I only have dumbbells up to 50 lb"
        />
        <div className="chips">
          {IDEAS.map((i) => (
            <button key={i} className="chip" onClick={() => setReq(i)}>
              {i}
            </button>
          ))}
        </div>
        <ClaudeHandoff build={() => planPrompt(req, ctx)} />
        <p className="meta">The prompt includes your recent training so Claude can pick the right weights.</p>
        {settings.anthropicKey && (
          <button className="btn" disabled={busy} onClick={buildInApp}>
            <Icon name="spark" size={18} /> {busy ? 'Building…' : 'Build in app instead (uses API key)'}
          </button>
        )}
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="label">2 · Bring the workout back</div>
        <Steps>
          <li>In Claude, copy its whole reply.</li>
          <li>Paste it here and tap Import.</li>
        </Steps>
        <label className="sr-only" htmlFor="build-reply">
          Claude's reply
        </label>
        <textarea
          id="build-reply"
          className="input"
          style={{ minHeight: 80, fontSize: 14 }}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          placeholder="Paste Claude's reply here"
        />
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" style={{ flex: 1 }} onClick={pasteFromClipboard}>
            Paste
          </button>
          <button className="btn primary" style={{ flex: 1 }} disabled={!reply.trim()} onClick={() => importReply()}>
            Import workout
          </button>
        </div>
        {err && <p className="error">{err}</p>}
      </div>

      {plan && <PlanPreview plan={plan} onDone={() => (setPlan(null), setReply(''))} />}
    </>
  );
}

function PlanPreview({ plan, onDone }: { plan: GeneratedWorkout; onDone: () => void }) {
  const { settings, list } = useCtx();
  const { open } = useNav();
  const { toast } = useUI();
  const start = async () => {
    const active = await getActiveWorkout();
    if (active) {
      toast('Finish or discard your current workout first');
      return open({ t: 'workout', id: active.id });
    }
    const exercises = await materialize(plan, list, settings);
    const id = await startWorkout({ name: plan.name, exercises });
    onDone();
    open({ t: 'workout', id });
  };
  const save = async () => {
    const exercises = await materialize(plan, list, settings);
    await db.templates.add({ id: uid(), name: plan.name, exercises, updatedAt: Date.now() });
    toast('Saved to templates');
    onDone();
  };
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3 style={{ fontSize: 18 }}>{plan.name}</h3>
      {plan.summary && <p className="muted">{plan.summary}</p>}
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
                  {!known && <span className="meta"> · new exercise</span>}
                </div>
                <div className="meta">
                  {e.superset ? `Superset ${e.superset.toUpperCase()} · ` : ''}
                  {e.sets.filter((x) => !x.drop).length} × {describeSet(e.sets[0], settings.weightUnit, settings.distanceUnit)}
                  {e.sets.some((x) => x.drop) ? ` + ${e.sets.filter((x) => x.drop).length} drop` : ''}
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
  const { settings, workouts, map, ctx } = useCtx();
  const [focus, setFocus] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const abort = useRef<AbortController | null>(null);
  const hasData = workouts.some((w) => w.endedAt);

  const inApp = async () => {
    setBusy(true);
    setErr('');
    setText('');
    abort.current = new AbortController();
    const api = await loadApi();
    try {
      await api.streamChat(
        [{ role: 'user', content: reviewPrompt(focus, ctx) }],
        historyContext(workouts, map, settings, 5),
        settings,
        setText,
        { effort: 'high', signal: abort.current.signal },
      );
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setErr(api.friendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <p className="muted">Get a progress review of your last 40 workouts and personal bests: what's working, what's stalled, and what to change.</p>
        <label className="field">
          <span className="label">Anything specific? (optional)</span>
          <input className="input" value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="e.g. Why has my bench stalled?" />
        </label>
        <ClaudeHandoff build={() => reviewPrompt(focus, ctx)} disabled={!hasData} />
        {!hasData && <p className="meta">Log a workout first so there's something to review.</p>}
        {settings.anthropicKey &&
          (busy ? (
            <button className="btn" onClick={() => abort.current?.abort()}>
              Stop
            </button>
          ) : (
            <button className="btn" onClick={inApp} disabled={!hasData}>
              <Icon name="spark" size={18} /> Review in app instead (uses API key)
            </button>
          ))}
        {err && <p className="error">{err}</p>}
      </div>
      {(text || busy) && <div className="card">{text ? <Markdown text={text} /> : <p className="muted">Thinking…</p>}</div>}
    </>
  );
}

const QUESTIONS = ['How do I break a plateau?', 'How many sets per muscle per week?', 'What should I eat after training?', 'Is my training balanced?'];

function Ask() {
  const { settings, ctx } = useCtx();
  const [q, setQ] = useState('');
  const [inApp, setInApp] = useState(false);
  if (inApp)
    return (
      <>
        <button className="btn small" style={{ alignSelf: 'flex-start' }} onClick={() => setInApp(false)}>
          <Icon name="back" size={16} /> Use the Claude app instead
        </button>
        <Suspense fallback={<p className="empty">Loading…</p>}>
          <ChatPanel />
        </Suspense>
      </>
    );
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <label className="field">
        <span className="label">Your question</span>
        <textarea className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about technique, programming, recovery…" />
      </label>
      <div className="chips">
        {QUESTIONS.map((x) => (
          <button key={x} className="chip" onClick={() => setQ(x)}>
            {x}
          </button>
        ))}
      </div>
      <ClaudeHandoff build={() => questionPrompt(q, ctx)} disabled={!q.trim()} label="Copy question for Claude" />
      <p className="meta">Your recent training is included so Claude's answer fits you.</p>
      {settings.anthropicKey && (
        <button className="btn" onClick={() => setInApp(true)}>
          <Icon name="spark" size={18} /> Chat in app instead (uses API key)
        </button>
      )}
    </div>
  );
}
