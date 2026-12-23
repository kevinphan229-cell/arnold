import { useState } from 'react';
import { Icon, kindIcon } from './Icon';
import { NumField, useUI } from './ui';
import { Sheet } from './Sheet';
import { ExercisePicker } from './ExercisePicker';
import {
  addDropSet,
  addSet,
  setDrop,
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
import { dropWeight, isDrop, labelText, matchPrevious, setLabels } from '../lib/sets';
import { linkWithNext, unlink } from '../lib/supersets';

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
  canMoveUp,
  canMoveDown,
  onSetDone,
  suggestion,
  ssLabel,
  canLinkNext,
  upNextSetId,
}: {
  holder: Holder;
  holderId: string;
  we: WorkoutExercise;
  exercise: Exercise;
  settings: Settings;
  previous: SetEntry[];
  mode: Mode;
  canMoveUp: boolean;
  canMoveDown: boolean;
  /** Called after a set is checked off. */
  onSetDone?: (setId: string) => void;
  suggestion?: Suggestion;
  /** "A1", "A2", ... when this exercise is in a superset. */
  ssLabel?: string;
  /** Whether "Superset with next exercise" makes sense here. */
  canLinkNext?: boolean;
  /** The set to outline as up next in a superset. */
  upNextSetId?: string;
}) {
  const { confirm } = useUI();
  const [menu, setMenu] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [editingNote, setEditingNote] = useState(false);
  const [openSet, setOpenSet] = useState<number | null>(null);
  const k = exercise.kind;
  const labels = setLabels(we.sets);
  const prevExact = matchPrevious(previous, we.sets);
  const prevFill = matchPrevious(previous, we.sets, true);
  const canDrop = k === 'weight';
  const drops = labels.filter((l) => l.d).length;
  const regular = we.sets.length - drops;
  const wu = settings.weightUnit;
  const du = settings.distanceUnit;
  const up = (s: SetEntry, patch: Partial<SetEntry>) => updateSet(holder, holderId, we.id, s.id, patch);

  const toggle = async (s: SetEntry, i: number) => {
    unlockAudio();
    if (s.done) return up(s, { done: false });
    // Fill blanks from last time, like a placeholder you accept by checking.
    const p = prevFill[i];
    const patch: Partial<SetEntry> = { done: true };
    if (p) {
      if (s.weightKg == null && p.weightKg != null && (k === 'weight' || k === 'reps')) patch.weightKg = p.weightKg;
      if (s.reps == null && p.reps != null) patch.reps = p.reps;
      if (s.durationSec == null && p.durationSec != null) patch.durationSec = p.durationSec;
      if (s.distanceKm == null && p.distanceKm != null) patch.distanceKm = p.distanceKm;
    }
    await up(s, patch);
    onSetDone?.(s.id);
  };

  const copyPrev = (s: SetEntry, p?: SetEntry) =>
    p && up(s, { weightKg: p.weightKg, reps: p.reps, durationSec: p.durationSec, distanceKm: p.distanceKm });

  const delSet = async (s: SetEntry, i: number) => {
    const name = isDrop(we.sets, i) ? 'this drop set' : `set ${labels[i].n}`;
    if (mode === 'template' || (await confirm({ title: `Remove ${name}?`, confirm: 'Remove', danger: true })))
      await removeSet(holder, holderId, we.id, s.id);
  };

  const applySuggestion = async () => {
    if (!suggestion) return;
    const todo = we.sets.filter((x, i) => !x.done && !isDrop(we.sets, i));
    await mutate(holder, holderId, (exs) => {
      const x = exs.find((e) => e.id === we.id);
      if (!x) return;
      // Cardio targets are totals: put them on the first open set only.
      const targets = k === 'cardio' ? todo.slice(0, 1) : todo;
      let chain: number | undefined; // weight of the set a drop follows
      x.sets.forEach((set, i) => {
        if (isDrop(x.sets, i)) {
          // Keep drops about 20% under the new weight of the set before them.
          if (!set.done && chain != null && suggestion.apply.weightKg != null) set.weightKg = dropWeight(chain, settings.weightUnit);
          chain = set.weightKg;
          return;
        }
        if (targets.some((t) => t.id === set.id)) Object.assign(set, suggestion.apply);
        chain = set.weightKg;
      });
    });
  };
  const canApply =
    !!suggestion && Object.keys(suggestion.apply).length > 0 && we.sets.some((x, i) => !x.done && !isDrop(we.sets, i));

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
          <h2 className="name ellipsis">
            {ssLabel && <span className="ss-label">{ssLabel}</span>}
            {exercise.name}
          </h2>
          <div className="meta">
            <span className={`tag ${k === 'cardio' ? 'cardio' : ''}`}>{KIND_LABEL[k]}</span> · {regular} set
            {regular === 1 ? '' : 's'}
            {drops ? ` + ${drops} drop${drops === 1 ? '' : 's'}` : ''}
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
        const p = prevExact[i];
        const drop = isDrop(we.sets, i);
        const n = labelText(labels[i]).slice(4); // "2" or "2 drop 1", used in labels below
        const next = s.id === upNextSetId && mode === 'live';
        return (
          <div
            key={s.id}
            className={`set-grid set-row k-${k} ${drop ? 'drop' : ''} ${s.done && mode !== 'template' ? 'done' : ''} ${next ? 'upnext' : ''}`}
            aria-current={next ? 'step' : undefined}
          >
            <button className="set-num" aria-label={`Set ${n} options`} onClick={() => setOpenSet(i)}>
              {drop ? 'D' : labels[i].n}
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

      <div className="row add-set-row">
        <button className="btn ghost small" onClick={() => addSet(holder, holderId, we.id)}>
          <Icon name="plus" size={16} /> Add set
        </button>
        {canDrop && we.sets.length > 0 && (
          <button className="btn ghost small" aria-label="Add a drop set under each set" onClick={() => addDropSet(holder, holderId, we.id, wu)}>
            <Icon name="plus" size={16} /> Drop sets
          </button>
        )}
      </div>

      {openSet != null && we.sets[openSet] && (
        <Sheet
          title={isDrop(we.sets, openSet) ? `Drop set after set ${labels[openSet].n}` : `Set ${labels[openSet].n}`}
          onClose={() => setOpenSet(null)}
        >
          <div className="list">
            {canDrop && (
              <MenuItem
                icon="plus"
                label={isDrop(we.sets, openSet) ? 'Add another drop' : 'Add drop set'}
                onClick={() => {
                  const s = we.sets[openSet];
                  setOpenSet(null);
                  void addDropSet(holder, holderId, we.id, wu, s.id);
                }}
              />
            )}
            {canDrop && openSet > 0 && (
              <MenuItem
                icon="reset"
                label={isDrop(we.sets, openSet) ? 'Make it a regular set' : 'Make it a drop set'}
                onClick={() => {
                  const s = we.sets[openSet];
                  setOpenSet(null);
                  void setDrop(holder, holderId, we.id, s.id, !isDrop(we.sets, openSet));
                }}
              />
            )}
            <MenuItem
              icon="trash"
              label="Remove set"
              danger
              onClick={() => {
                const i = openSet;
                setOpenSet(null);
                void delSet(we.sets[i], i);
              }}
            />
          </div>
          {canDrop && (
            <p className="meta" style={{ padding: '10px 6px 0' }}>
              A drop set follows the set before it straight away, with less weight and no rest.
            </p>
          )}
        </Sheet>
      )}

      {menu && (
        <Sheet title={exercise.name} onClose={() => setMenu(false)}>
          <div className="list">
            <MenuItem icon="edit" label={we.note ? 'Edit note' : 'Add note'} onClick={() => (setMenu(false), setEditingNote(true))} />
            <MenuItem icon="copy" label="Replace exercise" onClick={() => (setMenu(false), setReplacing(true))} />
            {canLinkNext && (
              <MenuItem
                icon="link"
                label="Superset with next exercise"
                onClick={() => (setMenu(false), mutate(holder, holderId, (exs) => linkWithNext(exs, we.id)))}
              />
            )}
            {ssLabel && (
              <MenuItem
                icon="unlink"
                label="Remove from superset"
                onClick={() => (setMenu(false), mutate(holder, holderId, (exs) => unlink(exs, we.id)))}
              />
            )}
            {canMoveUp && (
              <MenuItem
                icon="back"
                label={ssLabel ? 'Move superset up' : 'Move up'}
                onClick={() => (setMenu(false), moveExercise(holder, holderId, we.id, -1))}
              />
            )}
            {canMoveDown && (
              <MenuItem
                icon="back"
                label={ssLabel ? 'Move superset down' : 'Move down'}
                flip
                onClick={() => (setMenu(false), moveExercise(holder, holderId, we.id, 1))}
              />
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
