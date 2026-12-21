import { useState } from 'react';
import { Icon, kindIcon } from './Icon';
import { NumField, useUI } from './ui';
import { Sheet } from './Sheet';
import { ExercisePicker } from './ExercisePicker';
import {
  addSet,
  moveExercise,
  mutate,
  removeExercise,
  removeSet,
  replaceExercise,
  updateSet,
  type Holder,
} from '../lib/actions';
import { fmtClock, fmtDistance, fmtWeight, toKg, toKm } from '../lib/units';
import { unlockAudio } from '../lib/alerts';
import { KIND_LABEL, type Exercise, type SetEntry, type Settings, type WorkoutExercise } from '../lib/types';
import type { Suggestion } from '../lib/suggest';

type Mode = 'live' | 'edit' | 'template';

const num = (t: string) => {
  const v = parseFloat(t.replace(',', '.'));
  return Number.isFinite(v) && v >= 0 ? v : undefined;
};
const trimNum = (n: number | undefined, d = 2) => (n == null ? '' : String(Math.round(n * 10 ** d) / 10 ** d));

export function prevLabel(s: SetEntry | undefined, ex: Exercise, st: Settings) {
  if (!s) return '—';
  switch (ex.kind) {
    case 'weight':
      return s.weightKg != null || s.reps != null ? `${fmtWeight(s.weightKg ?? 0, st.weightUnit)} × ${s.reps ?? 0}` : '—';
    case 'reps':
      return s.reps != null ? `${s.weightKg ? `+${fmtWeight(s.weightKg, st.weightUnit)} × ` : ''}${s.reps} reps` : '—';
    case 'time':
      return s.durationSec != null ? fmtClock(s.durationSec) : '—';
    case 'cardio': {
      const parts = [];
      if (s.durationSec) parts.push(`${trimNum(s.durationSec / 60, 1)} min`);
      if (s.distanceKm) parts.push(`${fmtDistance(s.distanceKm, st.distanceUnit)} ${st.distanceUnit}`);
      return parts.join(' · ') || '—';
    }
  }
}

export function ExerciseCard({
  holder,
  holderId,
  we,
  exercise,
  settings,
  previous,
  mode,
  index,
  count,
  onSetDone,
  suggestion,
}: {
  holder: Holder;
  holderId: string;
  we: WorkoutExercise;
  exercise: Exercise;
  settings: Settings;
  previous: SetEntry[];
  mode: Mode;
  index: number;
  count: number;
  onSetDone?: () => void;
  suggestion?: Suggestion;
}) {
  const { confirm } = useUI();
  const [menu, setMenu] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const k = exercise.kind;
  const wu = settings.weightUnit;
  const du = settings.distanceUnit;
  const up = (s: SetEntry, patch: Partial<SetEntry>) => updateSet(holder, holderId, we.id, s.id, patch);

  const toggle = async (s: SetEntry, i: number) => {
    unlockAudio();
    if (s.done) return up(s, { done: false });
    // Fill blanks from last time, like a placeholder you accept by checking.
    const p = previous[i] ?? previous[previous.length - 1];
    const patch: Partial<SetEntry> = { done: true };
    if (p) {
      if (s.weightKg == null && p.weightKg != null && (k === 'weight' || k === 'reps')) patch.weightKg = p.weightKg;
      if (s.reps == null && p.reps != null) patch.reps = p.reps;
      if (s.durationSec == null && p.durationSec != null) patch.durationSec = p.durationSec;
      if (s.distanceKm == null && p.distanceKm != null) patch.distanceKm = p.distanceKm;
    }
    await up(s, patch);
    onSetDone?.();
  };

  const copyPrev = (s: SetEntry, p?: SetEntry) =>
    p && up(s, { weightKg: p.weightKg, reps: p.reps, durationSec: p.durationSec, distanceKm: p.distanceKm });

  const delSet = async (s: SetEntry, i: number) => {
    if (mode === 'template' || (await confirm({ title: `Remove set ${i + 1}?`, confirm: 'Remove', danger: true })))
      await removeSet(holder, holderId, we.id, s.id);
  };

  const applySuggestion = async () => {
    if (!suggestion) return;
    const todo = we.sets.filter((x) => !x.done);
    await mutate(holder, holderId, (exs) => {
      const x = exs.find((e) => e.id === we.id);
      if (!x) return;
      // Cardio targets are totals: put them on the first open set only.
      const targets = k === 'cardio' ? todo.slice(0, 1) : todo;
      for (const set of x.sets) if (targets.some((t) => t.id === set.id)) Object.assign(set, suggestion.apply);
    });
  };
  const canApply = !!suggestion && Object.keys(suggestion.apply).length > 0 && we.sets.some((x) => !x.done);

  const cols =
    k === 'weight'
      ? [wu, 'Reps']
      : k === 'reps'
        ? ['Reps']
        : k === 'time'
          ? ['Sec']
          : ['Min', du];

  return (
    <section className="ex-card" aria-label={exercise.name}>
      <div className="row" style={{ marginBottom: 6 }}>
        <div className={`thumb ${k === 'cardio' ? 'cardio' : ''}`}>
          <Icon name={kindIcon(k)} size={24} />
        </div>
        <div className="grow">
          <h2 className="name ellipsis">{exercise.name}</h2>
          <div className="meta">
            <span className={`tag ${k === 'cardio' ? 'cardio' : ''}`}>{KIND_LABEL[k]}</span> · {we.sets.length} set
            {we.sets.length === 1 ? '' : 's'}
          </div>
        </div>
        <button className="icon-btn" aria-label={`${exercise.name} options`} onClick={() => setMenu(true)}>
          <Icon name="dots" />
        </button>
      </div>

      {suggestion && mode === 'live' && (
        <div className={`suggest ${suggestion.tone}`}>
          <span className="suggest-icon" aria-hidden="true">
            <Icon name={suggestion.tone === 'deload' ? 'pause' : suggestion.tone === 'hold' ? 'reset' : 'chart'} size={16} />
          </span>
          <div className="grow">
            <div className="suggest-target">
              {suggestion.tone === 'deload' ? 'Deload: ' : suggestion.tone === 'hold' ? 'Repeat: ' : 'Next: '}
              {suggestion.target}
            </div>
            <div className="meta">{suggestion.why}</div>
          </div>
          {canApply && (
            <button className="pill" style={{ height: 36 }} onClick={applySuggestion} aria-label={`Use suggestion ${suggestion.target}`}>
              Use
            </button>
          )}
        </div>
      )}

      {(we.note || editingNote) &&
        (editingNote ? (
          <textarea
            className="input"
            style={{ minHeight: 60 }}
            aria-label="Exercise note"
            defaultValue={we.note}
            autoFocus
            onBlur={async (e) => {
              const note = e.target.value.trim() || undefined;
              await mutate(holder, holderId, (exs) => {
                const x = exs.find((x) => x.id === we.id);
                if (x) x.note = note;
              });
              setEditingNote(false);
            }}
          />
        ) : (
          <button className="meta" style={{ textAlign: 'left', padding: '0 6px 4px' }} onClick={() => setEditingNote(true)}>
            {we.note}
          </button>
        ))}

      <div className={`set-grid set-head k-${k}`} aria-hidden="true">
        <div style={{ textAlign: 'center' }}>Set</div>
        <div>Previous</div>
        {cols.map((c) => (
          <div key={c} style={{ textAlign: 'center' }}>
            {c}
          </div>
        ))}
        <div />
      </div>

      {we.sets.map((s, i) => {
        const p = previous[i];
        const n = i + 1;
        return (
          <div key={s.id} className={`set-grid set-row k-${k} ${s.done && mode !== 'template' ? 'done' : ''}`}>
            <button className="set-num" aria-label={`Remove set ${n}`} onClick={() => delSet(s, i)}>
              {n}
            </button>
            <button className="prev ellipsis" onClick={() => copyPrev(s, p)} aria-label={`Use previous: ${prevLabel(p, exercise, settings)}`}>
              {prevLabel(p, exercise, settings)}
            </button>
            {(k === 'weight') && (
              <NumField
                label={`Set ${n} weight in ${wu}`}
                value={fmtWeight(s.weightKg, wu)}
                placeholder={p?.weightKg != null ? fmtWeight(p.weightKg, wu) : wu}
                onCommit={(t) => up(s, { weightKg: num(t) != null ? toKg(num(t)!, wu) : undefined })}
              />
            )}
            {(k === 'weight' || k === 'reps') && (
              <NumField
                label={`Set ${n} reps`}
                decimal={false}
                value={s.reps != null ? String(s.reps) : ''}
                placeholder={p?.reps != null ? String(p.reps) : 'reps'}
                onCommit={(t) => up(s, { reps: num(t) != null ? Math.round(num(t)!) : undefined })}
              />
            )}
            {k === 'time' && (
              <NumField
                label={`Set ${n} seconds`}
                decimal={false}
                value={s.durationSec != null ? String(s.durationSec) : ''}
                placeholder={p?.durationSec != null ? String(p.durationSec) : 'sec'}
                onCommit={(t) => up(s, { durationSec: num(t) != null ? Math.round(num(t)!) : undefined })}
              />
            )}
            {k === 'cardio' && (
              <>
                <NumField
                  label={`Set ${n} minutes`}
                  value={trimNum(s.durationSec != null ? s.durationSec / 60 : undefined, 1)}
                  placeholder={p?.durationSec ? trimNum(p.durationSec / 60, 1) : 'min'}
                  onCommit={(t) => up(s, { durationSec: num(t) != null ? Math.round(num(t)! * 60) : undefined })}
                />
                <NumField
                  label={`Set ${n} distance in ${du}`}
                  value={fmtDistance(s.distanceKm, du)}
                  placeholder={p?.distanceKm ? fmtDistance(p.distanceKm, du) : du}
                  onCommit={(t) => up(s, { distanceKm: num(t) != null ? toKm(num(t)!, du) : undefined })}
                />
              </>
            )}
            {mode === 'template' ? (
              <button className="check del" style={{ borderColor: 'transparent' }} aria-label={`Remove set ${n}`} onClick={() => delSet(s, i)}>
                <Icon name="minus" size={18} />
              </button>
            ) : (
              <button
                className="check"
                aria-pressed={s.done}
                aria-label={s.done ? `Set ${n} done` : `Mark set ${n} done`}
                onClick={() => toggle(s, i)}
              >
                <Icon name="check" size={18} stroke={s.done ? 2.6 : 2.2} />
              </button>
            )}
          </div>
        );
      })}

      <button className="btn ghost small" onClick={() => addSet(holder, holderId, we.id)}>
        <Icon name="plus" size={16} /> Add set
      </button>

      {menu && (
        <Sheet title={exercise.name} onClose={() => setMenu(false)}>
          <div className="list">
            <MenuItem icon="edit" label={we.note ? 'Edit note' : 'Add note'} onClick={() => (setMenu(false), setEditingNote(true))} />
            <MenuItem icon="copy" label="Replace exercise" onClick={() => (setMenu(false), setReplacing(true))} />
            {index > 0 && <MenuItem icon="back" label="Move up" onClick={() => (setMenu(false), moveExercise(holder, holderId, we.id, -1))} />}
            {index < count - 1 && (
              <MenuItem icon="back" label="Move down" flip onClick={() => (setMenu(false), moveExercise(holder, holderId, we.id, 1))} />
            )}
            <MenuItem
              icon="trash"
              label="Remove exercise"
              danger
              onClick={async () => {
                setMenu(false);
                if (await confirm({ title: `Remove ${exercise.name}?`, confirm: 'Remove', danger: true }))
                  await removeExercise(holder, holderId, we.id);
              }}
            />
          </div>
        </Sheet>
      )}
      {replacing && (
        <ExercisePicker
          multi={false}
          title="Replace with"
          onClose={() => setReplacing(false)}
          onPick={([e]) => {
            setReplacing(false);
            if (e) void replaceExercise(holder, holderId, we.id, e.id);
          }}
        />
      )}
    </section>
  );
}

export function MenuItem({
  icon,
  label,
  onClick,
  danger,
  flip,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  label: string;
  onClick: () => void;
  danger?: boolean;
  flip?: boolean;
}) {
  return (
    <button className="list-item" onClick={onClick} style={danger ? { color: 'var(--danger)' } : undefined}>
      <span style={{ display: 'inline-flex', transform: flip ? 'rotate(-90deg)' : icon === 'back' ? 'rotate(90deg)' : undefined }}>
        <Icon name={icon} />
      </span>
      <span style={{ fontWeight: 600 }}>{label}</span>
    </button>
  );
}
