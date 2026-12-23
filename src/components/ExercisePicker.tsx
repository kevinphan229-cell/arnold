import { useMemo, useState } from 'react';
import { Sheet } from './Sheet';
import { Icon, kindIcon } from './Icon';
import { createCustomExercise } from '../lib/actions';
import { useExercises } from '../lib/hooks';
import { KIND_LABEL, type Exercise, type ExerciseKind } from '../lib/types';

const KINDS: (ExerciseKind | 'all')[] = ['all', 'weight', 'reps', 'cardio', 'time'];

export function ExercisePicker({
  onPick,
  onClose,
  multi = true,
  title = 'Add exercises',
}: {
  /** `superset` is true when the user tapped "Add as superset". */
  onPick: (exs: Exercise[], opts?: { superset: boolean }) => void;
  onClose: () => void;
  multi?: boolean;
  title?: string;
}) {
  const { list } = useExercises();
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<ExerciseKind | 'all'>('all');
  const [picked, setPicked] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    return list.filter(
      (e) =>
        (kind === 'all' || e.kind === kind) &&
        (!s || e.name.toLowerCase().includes(s) || e.muscles.some((m) => m.toLowerCase().includes(s))),
    );
  }, [list, q, kind]);

  const toggle = (e: Exercise) => {
    if (!multi) return onPick([e]);
    setPicked((p) => (p.includes(e.id) ? p.filter((x) => x !== e.id) : [...p, e.id]));
  };
  const commit = (superset = false) =>
    onPick(picked.map((id) => list.find((e) => e.id === id)!).filter(Boolean), { superset });

  if (creating)
    return (
      <CreateExercise
        initialName={q}
        onCancel={() => setCreating(false)}
        onCreated={(e) => (multi ? (setPicked((p) => [...p, e.id]), setCreating(false), setQ('')) : onPick([e]))}
      />
    );

  return (
    <Sheet
      title={title}
      onClose={onClose}
      footer={
        multi && (
          <div className="row" style={{ gap: 8 }}>
            {picked.length > 1 && (
              <button className="btn" style={{ flex: 1 }} onClick={() => commit(true)}>
                Add as superset
              </button>
            )}
            <button className="btn primary" style={{ flex: 1 }} disabled={!picked.length} onClick={() => commit()}>
              {picked.length ? `Add ${picked.length} exercise${picked.length > 1 ? 's' : ''}` : 'Select exercises'}
            </button>
          </div>
        )
      }
    >
      <div className="row" style={{ gap: 8 }}>
        <label className="sr-only" htmlFor="ex-search">
          Search exercises
        </label>
        <input
          id="ex-search"
          className="input"
          placeholder="Search by name or muscle"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          autoComplete="off"
        />
      </div>
      <div className="chips" role="group" aria-label="Filter by type">
        {KINDS.map((k) => (
          <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
            {k === 'all' ? 'All' : KIND_LABEL[k]}
          </button>
        ))}
      </div>
      <button className="btn ghost" style={{ justifyContent: 'flex-start', padding: 0 }} onClick={() => setCreating(true)}>
        <Icon name="plus" /> {q.trim() ? `Create “${q.trim()}”` : 'Create custom exercise'}
      </button>
      <div className="list">
        {filtered.map((e) => {
          const on = picked.includes(e.id);
          return (
            <button key={e.id} className="list-item" onClick={() => toggle(e)} aria-pressed={multi ? on : undefined}>
              <div className={`thumb ${e.kind === 'cardio' ? 'cardio' : ''}`} style={{ width: 40, height: 40, borderRadius: 12 }}>
                <Icon name={kindIcon(e.kind)} />
              </div>
              <div className="grow">
                <div style={{ fontWeight: 600 }}>{e.name}</div>
                <div className="meta">
                  {KIND_LABEL[e.kind]} · {e.muscles.join(', ')}
                  {e.custom ? ' · Custom' : ''}
                </div>
              </div>
              {multi && (
                <span className="check" aria-pressed={on} style={{ width: 32, height: 32 }}>
                  {on && <Icon name="check" size={16} stroke={2.6} />}
                </span>
              )}
            </button>
          );
        })}
        {!filtered.length && <p className="empty">No exercises match. Create a custom one above.</p>}
      </div>
    </Sheet>
  );
}

function CreateExercise({
  initialName,
  onCancel,
  onCreated,
}: {
  initialName: string;
  onCancel: () => void;
  onCreated: (e: Exercise) => void;
}) {
  const [name, setName] = useState(initialName.trim());
  const [kind, setKind] = useState<ExerciseKind>('weight');
  const [muscles, setMuscles] = useState('');
  const save = async () => {
    const e = await createCustomExercise({
      name: name.trim(),
      kind,
      muscles: muscles.split(',').map((m) => m.trim()).filter(Boolean).length
        ? muscles.split(',').map((m) => m.trim()).filter(Boolean)
        : ['Other'],
    });
    onCreated(e);
  };
  return (
    <Sheet
      title="New exercise"
      onClose={onCancel}
      footer={
        <button className="btn primary block" disabled={!name.trim()} onClick={save}>
          Create exercise
        </button>
      }
    >
      <label className="field">
        <span className="label">Name</span>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </label>
      <div className="field">
        <span className="label">How it's logged</span>
        <div className="chips" role="group" aria-label="Exercise type">
          {(Object.keys(KIND_LABEL) as ExerciseKind[]).map((k) => (
            <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>
              {KIND_LABEL[k]}
            </button>
          ))}
        </div>
        <span className="meta">
          {kind === 'weight'
            ? 'Weight × reps'
            : kind === 'reps'
              ? 'Reps only'
              : kind === 'cardio'
                ? 'Time + distance'
                : 'Time only (holds, mobility)'}
        </span>
      </div>
      <label className="field">
        <span className="label">Muscles (comma separated)</span>
        <input className="input" value={muscles} onChange={(e) => setMuscles(e.target.value)} placeholder="Chest, Triceps" />
      </label>
    </Sheet>
  );
}
