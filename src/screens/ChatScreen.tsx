import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { useExercises, useSettings, useWorkouts } from '../lib/hooks';
import { useNav } from '../lib/nav';
import { Markdown } from '../components/ui';
import { Icon } from '../components/Icon';
import { describeWorkout, historyContext, questionPrompt } from '../lib/prompts';
import { ClaudeHandoff } from '../components/ClaudeHandoff';
import type { ChatMessage } from '../lib/coach';

/** Full-screen chat, opened from a live workout. */
export function ChatScreen({ workoutId }: { workoutId?: string }) {
  const { close } = useNav();
  return (
    <div className="overlay-inner" style={{ paddingBottom: 0 }}>
      <header className="top">
        <div className="top-row">
          <button className="icon-btn outline" aria-label="Back" onClick={close}>
            <Icon name="back" />
          </button>
          <div className="top-center">
            <h1>Coach</h1>
            <div className="sub">{workoutId ? 'Includes your current workout' : 'Ask anything'}</div>
          </div>
          <span style={{ width: 44 }} />
        </div>
      </header>
      <div className="body">
        <ChatPanel workoutId={workoutId} />
      </div>
    </div>
  );
}

const SUGGEST_WORKOUT = ['The bench is taken. What can I swap in?', 'How much should I add next set?', 'My shoulder feels tight. Adjust?'];
const SUGGEST = ['How do I break a plateau?', 'How many sets per muscle per week?', 'What should I eat after training?'];

// Chat persists for the session (survives switching tabs).
let memory: ChatMessage[] = [];

export function ChatPanel({ workoutId }: { workoutId?: string }) {
  const settings = useSettings();
  const workouts = useWorkouts();
  const { map } = useExercises();
  const current = useLiveQuery(() => (workoutId ? db.workouts.get(workoutId) : undefined), [workoutId]);
  const [msgs, setMsgs] = useState<ChatMessage[]>(memory);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    memory = msgs;
    end.current?.scrollIntoView({ block: 'end' });
  }, [msgs]);

  if (!settings.anthropicKey) return <FreeAsk workoutId={workoutId} />;

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    setErr('');
    const next: ChatMessage[] = [...msgs, { role: 'user', content: text.trim() }];
    setMsgs([...next, { role: 'assistant', content: '' }]);
    setDraft('');
    setBusy(true);
    const ctx =
      historyContext(workouts, map, settings, 10) + (current ? `\n\nCurrent workout in progress:\n${describeWorkout(current, map, settings)}` : '');
    const api = await import('../lib/coach');
    try {
      const reply = await api.streamChat(next, ctx, settings, (t) => setMsgs([...next, { role: 'assistant', content: t }]), { effort: 'low' });
      setMsgs([...next, { role: 'assistant', content: reply }]);
    } catch (e) {
      setErr(api.friendlyError(e));
      setMsgs(next.slice(0, -1));
      setDraft(text);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, paddingBottom: 90 }}>
      {!msgs.length && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <p className="muted">Ask about technique, programming, swaps or recovery. The coach can see your recent training.</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(workoutId ? SUGGEST_WORKOUT : SUGGEST).map((s) => (
              <button key={s} className="btn small" style={{ justifyContent: 'flex-start' }} onClick={() => send(s)}>
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
      {msgs.map((m, i) => (
        <div key={i} className={`bubble ${m.role}`}>
          {m.role === 'assistant' ? m.content ? <Markdown text={m.content} /> : <span className="muted">Thinking…</span> : m.content}
        </div>
      ))}
      {err && <p className="error">{err}</p>}
      {msgs.length > 0 && !busy && (
        <button className="btn ghost small" style={{ alignSelf: 'center' }} onClick={() => setMsgs([])}>
          New conversation
        </button>
      )}
      <div ref={end} />
      <form
        className="fab-row"
        style={{ bottom: workoutId ? 'calc(16px + env(safe-area-inset-bottom))' : 'calc(92px + env(safe-area-inset-bottom))' }}
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        <label className="sr-only" htmlFor="chat-input">
          Message the coach
        </label>
        <input
          id="chat-input"
          className="input"
          style={{ borderRadius: 28, minHeight: 56, background: 'var(--surface)', boxShadow: 'var(--shadow)' }}
          placeholder="Message the coach"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          autoComplete="off"
        />
        <button className="fab-round" style={{ background: 'var(--accent)', color: 'var(--on-accent)', border: 0 }} disabled={busy || !draft.trim()} aria-label="Send">
          <Icon name="send" />
        </button>
      </form>
    </div>
  );
}

/** No API key: hand the question (with the live workout) to the Claude app. */
function FreeAsk({ workoutId }: { workoutId?: string }) {
  const settings = useSettings();
  const workouts = useWorkouts();
  const { map } = useExercises();
  const current = useLiveQuery(() => (workoutId ? db.workouts.get(workoutId) : undefined), [workoutId]);
  const [q, setQ] = useState('');
  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <label className="field">
        <span className="label">Your question</span>
        <textarea className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about this workout, a swap, technique…" />
      </label>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {(workoutId ? SUGGEST_WORKOUT : SUGGEST).map((s) => (
          <button key={s} className="btn small" style={{ justifyContent: 'flex-start' }} onClick={() => setQ(s)}>
            {s}
          </button>
        ))}
      </div>
      <ClaudeHandoff
        build={() => questionPrompt(q, { workouts, exercises: map, settings }, current ?? undefined)}
        disabled={!q.trim()}
        label="Copy question for Claude"
      />
      <p className="meta">{current ? 'Your current workout and recent training are included.' : 'Your recent training is included.'}</p>
    </div>
  );
}
