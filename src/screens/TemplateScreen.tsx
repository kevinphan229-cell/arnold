import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../lib/db';
import { useExercises, useSettings, useWorkouts } from '../lib/hooks';
import { useNav } from '../lib/nav';
import { Icon } from '../components/Icon';
import { ExerciseCard } from '../components/ExerciseCard';
import { ExercisePicker } from '../components/ExercisePicker';
import { ExerciseList } from '../components/ExerciseList';
import { addExercises, getActiveWorkout, startWorkout } from '../lib/actions';
import { useUI } from '../components/ui';
import { previousSets } from '../lib/stats';

export function TemplateScreen({ id }: { id: string }) {
  const t = useLiveQuery(() => db.templates.get(id), [id]);
  const settings = useSettings();
  const { map } = useExercises();
  const workouts = useWorkouts();
  const { close, replace } = useNav();
  const [picking, setPicking] = useState(false);
  const { toast } = useUI();
  if (t === undefined) return null;
  if (!t)
    return (
      <div className="empty" style={{ paddingTop: 80 }}>
        <h3>Template not found</h3>
        <button className="btn" onClick={close}>
          Go back
        </button>
      </div>
    );
  return (
    <div className="overlay-inner">
      <header className="top">
        <div className="top-row">
          <button className="icon-btn outline" aria-label="Done" onClick={close}>
            <Icon name="back" />
          </button>
          <div className="top-center">
            <label className="sr-only" htmlFor="tpl-name">
              Template name
            </label>
            <input
              id="tpl-name"
              defaultValue={t.name}
              onBlur={(e) => e.target.value.trim() && db.templates.update(t.id, { name: e.target.value.trim(), updatedAt: Date.now() })}
              style={{
                background: 'transparent',
                border: 0,
                color: 'var(--top-text)',
                fontSize: 17,
                fontWeight: 600,
                textAlign: 'center',
                width: '100%',
              }}
            />
            <div className="sub">Template · targets for each set</div>
          </div>
          <button
            className="icon-btn accent"
            aria-label="Start this template"
            disabled={!t.exercises.length}
            onClick={async () => {
              const active = await getActiveWorkout();
              if (active) {
                toast('Finish or discard your current workout first');
                return replace({ t: 'workout', id: active.id });
              }
              const wid = await startWorkout({ template: t });
              replace({ t: 'workout', id: wid });
            }}
          >
            <Icon name="play" size={18} />
          </button>
        </div>
      </header>
      <div className="body">
        <ExerciseList
          exercises={t.exercises}
          pauseSec={settings.supersetRestSec}
          render={(we, x) => {
            const ex = map.get(we.exerciseId);
            if (!ex) return null;
            return (
              <ExerciseCard
                key={we.id}
                holder="templates"
                holderId={t.id}
                we={we}
                exercise={ex}
                settings={settings}
                previous={previousSets(we.exerciseId, workouts)}
                mode="template"
                {...x}
              />
            );
          }}
        />
        {!t.exercises.length && (
          <div className="card empty">
            <h3>Build your routine</h3>
            <p>Add exercises and set target weights and reps. Changes save automatically.</p>
          </div>
        )}
      </div>
      <div className="fab-row">
        <button className="fab" onClick={() => setPicking(true)}>
          <Icon name="plus" /> Add Exercise
        </button>
      </div>
      {picking && (
        <ExercisePicker
          onClose={() => setPicking(false)}
          onPick={(exs, opts) => {
            setPicking(false);
            void addExercises('templates', t.id, exs, opts?.superset);
          }}
        />
      )}
    </div>
  );
}
