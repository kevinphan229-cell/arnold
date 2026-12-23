import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { useExercises, useSettings, useTick, useWorkouts } from '../lib/hooks';
import { useNav } from '../lib/nav';
import { useRest } from '../lib/rest';
import { useUI } from '../components/ui';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { ExerciseCard, MenuItem } from '../components/ExerciseCard';
import { ExercisePicker } from '../components/ExercisePicker';
import { ExerciseList } from '../components/ExerciseList';
import { afterSet } from '../lib/supersets';
import { addExercises, deleteWorkout, discardWorkout, finishWorkout, saveAsTemplate } from '../lib/actions';
import { computePRs, doneSets, previousSets, workoutDurationSec, workoutVolumeKg, PR_LABEL } from '../lib/stats';
import { fmtClock, fmtDistance, fmtDuration, fmtNumber, fmtWeight, kgTo } from '../lib/units';
import { keepAwake } from '../lib/alerts';
import { sessionsFor, suggestNext } from '../lib/suggest';
import type { Workout } from '../lib/types';

export function WorkoutScreen({ id }: { id: string }) {
  const workout = useLiveQuery(() => db.workouts.get(id), [id]);
  const { close } = useNav();
  if (workout === undefined) return null;
  if (!workout) {
    return (
      <div className="empty" style={{ paddingTop: 80 }}>
        <h3>Workout not found</h3>
        <button className="btn" onClick={close}>
          Go back
        </button>
      </div>
    );
  }
  return <WorkoutView w={workout} />;
}

function WorkoutView({ w }: { w: Workout }) {
  const live = w.endedAt == null;
  const settings = useSettings();
  const { map } = useExercises();
  const workouts = useWorkouts();
  const { open, close } = useNav();
  const { confirm, toast } = useUI();
  const rest = useRest();
  const now = useTick(1000, live);
  const [picking, setPicking] = useState(false);
  const [menu, setMenu] = useState(false);
  const [summary, setSummary] = useState(false);
  const [renaming, setRenaming] = useState(false);

  useEffect(() => {
    if (!live) return;
    void keepAwake(true);
    return () => void keepAwake(false);
  }, [live]);

  /** Drop set or superset partner next: keep going (or a short pause). Otherwise, rest. */
  const afterSetDone = (weId: string, setId: string) => {
    const next = afterSet(w.exercises, weId, setId);
    if (next === 'rest') rest.start(settings.restSec);
    else if (next === 'superset' && settings.supersetRestSec > 0) rest.start(settings.supersetRestSec);
    else rest.stop();
  };

  const sets = w.exercises.flatMap((e) => e.sets);
  const done = sets.filter((s) => s.done).length;
  const volume = kgTo(workoutVolumeKg(w), settings.weightUnit);

  const finish = async () => {
    const incomplete = sets.length - done;
    if (!done) {
      if (await confirm({ title: 'No sets checked off', message: 'Check off at least one set, or discard this workout.', confirm: 'Discard workout', danger: true })) {
        rest.stop();
        await discardWorkout(w.id);
        close();
      }
      return;
    }
    if (
      !(await confirm({
        title: 'Finish workout?',
        message: incomplete ? `${incomplete} unchecked set${incomplete > 1 ? 's' : ''} will be removed.` : 'Nice work.',
        confirm: 'Finish',
      }))
    )
      return;
    rest.stop();
    await finishWorkout(w.id, true);
    setSummary(true);
  };

  return (
    <div className="overlay-inner">
      <header className="top">
        <div className="top-row">
          <button className="icon-btn outline" aria-label="Back" onClick={close}>
            <Icon name="back" />
          </button>
          <button className="top-center" onClick={() => setRenaming(true)} aria-label="Rename workout">
            <span className="t">{w.name}</span>
            <div className="sub">
              {live
                ? `In progress · ${fmtClock(workoutDurationSec(w, now))}`
                : new Date(w.startedAt).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
            </div>
          </button>
          {live ? (
            <button className="icon-btn accent" aria-label="Finish workout" onClick={finish}>
              <Icon name="check" size={22} stroke={2.6} />
            </button>
          ) : (
            <button className="icon-btn outline" aria-label="Workout options" onClick={() => setMenu(true)}>
              <Icon name="dots" />
            </button>
          )}
        </div>
        <div className="stats">
          <div>
            <div className="label">Time</div>
            <div className="value">{live ? fmtClock(workoutDurationSec(w, now)) : fmtDuration(workoutDurationSec(w))}</div>
          </div>
          <div>
            <div className="label">Volume</div>
            <div className="value">
              {fmtNumber(volume)} {settings.weightUnit}
            </div>
          </div>
          <div>
            <div className="label">Sets</div>
            <div className="value">{live ? `${done} / ${sets.length}` : done}</div>
          </div>
        </div>
      </header>

      <div className="body">
        {live && <RestCard />}
        {live && (
          <div className="row" style={{ gap: 8 }}>
            <button className="btn small" style={{ flex: 1 }} onClick={() => open({ t: 'timer' })}>
              <Icon name="timer" size={18} /> Interval timer
            </button>
            <button className="btn small" style={{ flex: 1 }} onClick={() => setMenu(true)}>
              <Icon name="dots" size={18} /> More
            </button>
          </div>
        )}

        <ExerciseList
          exercises={w.exercises}
          pauseSec={settings.supersetRestSec}
          render={(we, x) => {
            const ex = map.get(we.exerciseId);
            if (!ex) return null;
            return (
              <ExerciseCard
                key={we.id}
                holder="workouts"
                holderId={w.id}
                we={we}
                exercise={ex}
                settings={settings}
                previous={previousSets(we.exerciseId, workouts, w.id)}
                mode={live ? 'live' : 'edit'}
                {...x}
                onSetDone={live ? (setId) => afterSetDone(we.id, setId) : undefined}
                suggestion={live ? suggestNext(ex, sessionsFor(we.exerciseId, workouts, w.id), settings) : undefined}
              />
            );
          }}
        />

        {!w.exercises.length && (
          <div className="card empty">
            <h3>Empty workout</h3>
            <p>Add your first exercise to get going.</p>
          </div>
        )}
      </div>

      <div className="fab-row">
        <button className="fab" onClick={() => setPicking(true)}>
          <Icon name="plus" /> Add Exercise
        </button>
        <button className="fab-round" aria-label="Ask the coach" onClick={() => open({ t: 'chat', workoutId: w.id })}>
          <Icon name="spark" size={24} stroke={1.8} />
        </button>
      </div>

      {picking && (
        <ExercisePicker
          onClose={() => setPicking(false)}
          onPick={(exs, opts) => {
            setPicking(false);
            void addExercises('workouts', w.id, exs, opts?.superset);
          }}
        />
      )}

      {renaming && <RenameSheet name={w.name} onClose={() => setRenaming(false)} onSave={(name) => db.workouts.update(w.id, { name })} />}

      {menu && (
        <Sheet title={w.name} onClose={() => setMenu(false)}>
          <div className="list">
            <MenuItem icon="edit" label="Rename" onClick={() => (setMenu(false), setRenaming(true))} />
            <MenuItem
              icon="copy"
              label="Save as template"
              onClick={async () => {
                setMenu(false);
                await saveAsTemplate(w);
                toast('Saved as template');
              }}
            />
            {live ? (
              <MenuItem
                icon="trash"
                label="Discard workout"
                danger
                onClick={async () => {
                  setMenu(false);
                  if (await confirm({ title: 'Discard this workout?', message: 'Everything logged in it will be deleted.', confirm: 'Discard', danger: true })) {
                    rest.stop();
                    await discardWorkout(w.id);
                    close();
                  }
                }}
              />
            ) : (
              <MenuItem
                icon="trash"
                label="Delete workout"
                danger
                onClick={async () => {
                  setMenu(false);
                  if (await confirm({ title: 'Delete this workout?', message: "This can't be undone.", confirm: 'Delete', danger: true })) {
                    await deleteWorkout(w.id);
                    close();
                  }
                }}
              />
            )}
          </div>
        </Sheet>
      )}

      {summary && <SummarySheet w={w} onClose={() => (setSummary(false), close())} />}
    </div>
  );
}

function RestCard() {
  const { rest, add, stop } = useRest();
  const now = useTick(250, !!rest);
  if (!rest) return null;
  const left = Math.max(0, (rest.endsAt - now) / 1000);
  return (
    <div className="rest-card" role="timer" aria-label="Rest timer">
      <div className="row">
        <div className="icon-btn" style={{ width: 40, height: 40, color: 'var(--accent)' }} aria-hidden="true">
          <Icon name="clock" />
        </div>
        <div className="grow">
          <div className="label">Rest</div>
          <div className="num" style={{ fontSize: 22, fontWeight: 700 }}>
            {fmtClock(Math.ceil(left))}
          </div>
        </div>
        <button className="pill" onClick={() => add(-15)} aria-label="Subtract 15 seconds">
          −15
        </button>
        <button className="pill" onClick={() => add(15)} aria-label="Add 15 seconds">
          +15
        </button>
        <button className="pill" onClick={stop}>
          Skip
        </button>
      </div>
      <div className="bar">
        <div style={{ width: `${(left / rest.total) * 100}%` }} />
      </div>
    </div>
  );
}

function RenameSheet({ name, onClose, onSave }: { name: string; onClose: () => void; onSave: (n: string) => unknown }) {
  const [v, setV] = useState(name);
  return (
    <Sheet
      title="Rename"
      onClose={onClose}
      footer={
        <button className="btn primary block" disabled={!v.trim()} onClick={() => (onSave(v.trim()), onClose())}>
          Save
        </button>
      }
    >
      <label className="field">
        <span className="label">Name</span>
        <input className="input" value={v} onChange={(e) => setV(e.target.value)} autoFocus />
      </label>
    </Sheet>
  );
}

function SummarySheet({ w: initial, onClose }: { w: Workout; onClose: () => void }) {
  const w = useLiveQuery(() => db.workouts.get(initial.id), [initial.id]) ?? initial;
  const settings = useSettings();
  const { map } = useExercises();
  const workouts = useWorkouts();
  const { toast } = useUI();
  const prs = computePRs(workouts, map).events.filter((p) => p.workoutId === w.id);
  const template = useLiveQuery(() => (w.templateId ? db.templates.get(w.templateId) : undefined), [w.templateId]);
  const fmtPR = (type: string, v: number) =>
    type === 'e1rm' || type === 'weight'
      ? `${fmtWeight(v, settings.weightUnit)} ${settings.weightUnit}`
      : type === 'reps'
        ? `${v} reps`
        : type === 'distance'
          ? `${fmtDistance(v, settings.distanceUnit)} ${settings.distanceUnit}`
          : fmtClock(v);
  return (
    <Sheet
      title="Workout complete"
      onClose={onClose}
      footer={
        <button className="btn primary block" onClick={onClose}>
          Done
        </button>
      }
    >
      <div className="card" style={{ textAlign: 'center' }}>
        <div style={{ color: 'var(--accent)' }}>
          <Icon name="trophy" size={36} />
        </div>
        <h3 style={{ fontSize: 20, marginTop: 6 }}>{w.name}</h3>
        <p className="muted">
          {fmtDuration(workoutDurationSec(w))} · {doneSets(w).length} sets ·{' '}
          {fmtNumber(kgTo(workoutVolumeKg(w), settings.weightUnit))} {settings.weightUnit}
        </p>
      </div>
      {prs.length > 0 && (
        <div className="card">
          <div className="label" style={{ marginBottom: 6 }}>
            New personal records
          </div>
          <div className="list">
            {prs.map((p, i) => (
              <div key={i} className="list-item" style={{ minHeight: 44 }}>
                <span style={{ color: 'var(--accent)' }}>
                  <Icon name="trophy" size={18} />
                </span>
                <span className="grow">{map.get(p.exerciseId)?.name}</span>
                <span className="num" style={{ fontWeight: 600 }}>
                  {PR_LABEL[p.type]} {fmtPR(p.type, p.value)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
      {template ? (
        <button
          className="btn block"
          onClick={async () => {
            await saveAsTemplate(w, template.id);
            toast(`Updated “${template.name}”`);
          }}
        >
          Update “{template.name}” with today's numbers
        </button>
      ) : (
        <button
          className="btn block"
          onClick={async () => {
            await saveAsTemplate(w);
            toast('Saved as template');
          }}
        >
          Save as template
        </button>
      )}
    </Sheet>
  );
}
