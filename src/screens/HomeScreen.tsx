import { useMemo, useState } from 'react';
import { useExercises, useSettings, useTemplates, useWorkouts, useWorkoutsLoaded } from '../lib/hooks';
import { useNav } from '../lib/nav';
import { useUI } from '../components/ui';
import { Icon } from '../components/Icon';
import { Sheet } from '../components/Sheet';
import { MenuItem } from '../components/ExerciseCard';
import { ProgramsSheet } from '../components/ProgramsSheet';
import { insights } from '../lib/suggest';
import { db } from '../lib/db';
import { getActiveWorkout, newTemplate, startWorkout } from '../lib/actions';
import { computePRs, doneSets, isFinished, weekStart, weekStreak, workoutDurationSec, workoutVolumeKg, PR_LABEL } from '../lib/stats';
import { fmtClock, fmtDistance, fmtDuration, fmtNumber, fmtWeight, kgTo } from '../lib/units';
import type { Template } from '../lib/types';

const DAY = 86_400_000;

export function HomeScreen() {
  const settings = useSettings();
  const workouts = useWorkouts();
  const loaded = useWorkoutsLoaded();
  const templates = useTemplates();
  const { map } = useExercises();
  const { open } = useNav();
  const { confirm, toast } = useUI();
  const [tplMenu, setTplMenu] = useState<Template | null>(null);
  const [programs, setPrograms] = useState(false);

  const finished = useMemo(() => workouts.filter(isFinished), [workouts]);
  const streak = weekStreak(workouts);
  const thisWeek = finished.filter((w) => w.startedAt >= weekStart(Date.now())).length;
  const prs = useMemo(() => computePRs(workouts, map).events.slice(-4).reverse(), [workouts, map]);
  const last = finished[0];
  const tips = useMemo(() => insights(workouts, map), [workouts, map]);

  const lastSafe = Math.max(settings.lastBackupAt, settings.lastSyncAt);
  const needsBackup = finished.length > 0 && Date.now() - lastSafe > settings.backupReminderDays * DAY;

  const start = async (t?: Template) => {
    const active = await getActiveWorkout();
    if (active) {
      toast('Finish or discard your current workout first');
      return open({ t: 'workout', id: active.id });
    }
    const id = await startWorkout({ template: t });
    open({ t: 'workout', id });
  };

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  return (
    <div className="screen">
      <header className="top">
        <div className="top-row">
          <div>
            <div className="sub" style={{ fontSize: 13 }}>
              {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
            </div>
            <h1 className="top-title">{greeting}</h1>
          </div>
          <button className="icon-btn outline" aria-label="Settings" onClick={() => open({ t: 'settings' })}>
            <Icon name="gear" />
          </button>
        </div>
        <div className="stats">
          <div>
            <div className="label">Streak</div>
            <div className="value">
              {streak} wk{streak === 1 ? '' : 's'}
            </div>
          </div>
          <div>
            <div className="label">This week</div>
            <div className="value">{thisWeek}</div>
          </div>
          <div>
            <div className="label">Total</div>
            <div className="value">{finished.length}</div>
          </div>
        </div>
      </header>

      <div className="body">
        {needsBackup && (
          <button className="banner warn" onClick={() => open({ t: 'settings' })} style={{ textAlign: 'left' }}>
            <span style={{ color: 'var(--danger)' }}>
              <Icon name="cloud" />
            </span>
            <span className="grow">
              <strong>Back up your data</strong>
              <span className="meta" style={{ display: 'block' }}>
                {lastSafe ? `Last backup ${Math.floor((Date.now() - lastSafe) / DAY)} days ago.` : 'You haven’t backed up yet.'} Tap to
                set up backups.
              </span>
            </span>
          </button>
        )}

        <button className="btn primary block" style={{ minHeight: 56, fontSize: 16 }} onClick={() => start()}>
          <Icon name="plus" /> Start empty workout
        </button>

        {tips.length > 0 && (
          <>
            <div className="section-title">
              <span>Insights</span>
            </div>
            <div className="card list" style={{ padding: '0 14px' }}>
              {tips.map((t, i) => (
                <div key={i} className="insight">
                  <span className="ic" aria-hidden="true">
                    <Icon name={t.kind === 'plateau' ? 'chart' : 'body'} />
                  </span>
                  <div className="grow">
                    <div style={{ fontWeight: 600 }}>{t.title}</div>
                    <div className="meta">{t.detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}

        <div className="section-title">
          <span>Templates</span>
          <button
            onClick={async () => {
              const id = await newTemplate();
              open({ t: 'template', id });
            }}
          >
            + New
          </button>
        </div>
        {templates.length ? (
          templates.map((t) => (
            <div key={t.id} className="card row" style={{ padding: '12px 10px 12px 14px' }}>
              <button className="grow" style={{ textAlign: 'left', minHeight: 44 }} onClick={() => start(t)}>
                <div className="name ellipsis">{t.name}</div>
                <div className="meta ellipsis">
                  {t.exercises.length
                    ? t.exercises.map((e) => map.get(e.exerciseId)?.name).filter(Boolean).join(' · ')
                    : 'No exercises yet'}
                </div>
              </button>
              <button className="icon-btn" aria-label={`${t.name} options`} onClick={() => setTplMenu(t)}>
                <Icon name="dots" />
              </button>
              <button className="icon-btn accent" aria-label={`Start ${t.name}`} onClick={() => start(t)}>
                <Icon name="play" size={18} />
              </button>
            </div>
          ))
        ) : loaded && (
          <div className="card empty">
            <h3>No templates yet</h3>
            <p>Save a routine like “Push Day” to start it with one tap, or pick a starter program.</p>
            <button className="btn primary" style={{ marginTop: 12 }} onClick={() => setPrograms(true)}>
              Browse programs
            </button>
          </div>
        )}

        {templates.length > 0 && (
          <button className="btn ghost small" style={{ alignSelf: 'flex-start', marginTop: -6 }} onClick={() => setPrograms(true)}>
            Browse starter programs
          </button>
        )}

        {prs.length > 0 && (
          <>
            <div className="section-title">
              <span>Recent PRs</span>
            </div>
            <div className="card list" style={{ padding: '4px 14px' }}>
              {prs.map((p, i) => (
                <div key={i} className="list-item">
                  <span style={{ color: 'var(--accent)' }}>
                    <Icon name="trophy" />
                  </span>
                  <span className="grow">
                    <span style={{ fontWeight: 600, display: 'block' }} className="ellipsis">
                      {map.get(p.exerciseId)?.name}
                    </span>
                    <span className="meta">
                      {PR_LABEL[p.type]} · {new Date(p.at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </span>
                  </span>
                  <span className="num" style={{ fontWeight: 650 }}>
                    {p.type === 'e1rm' || p.type === 'weight'
                      ? `${fmtWeight(p.value, settings.weightUnit)} ${settings.weightUnit}`
                      : p.type === 'reps'
                        ? `${p.value} reps`
                        : p.type === 'distance'
                          ? `${fmtDistance(p.value, settings.distanceUnit)} ${settings.distanceUnit}`
                          : fmtClock(p.value)}
                  </span>
                </div>
              ))}
            </div>
          </>
        )}

        {last && (
          <>
            <div className="section-title">
              <span>Last session</span>
            </div>
            <button className="card" style={{ textAlign: 'left' }} onClick={() => open({ t: 'workout', id: last.id })}>
              <div className="row">
                <div className="grow">
                  <div className="name ellipsis">{last.name}</div>
                  <div className="meta">
                    {new Date(last.startedAt).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })} ·{' '}
                    {fmtDuration(workoutDurationSec(last))} · {doneSets(last).length} sets ·{' '}
                    {fmtNumber(kgTo(workoutVolumeKg(last), settings.weightUnit))} {settings.weightUnit}
                  </div>
                </div>
                <span className="muted" style={{ transform: 'rotate(180deg)', display: 'inline-flex' }}>
                  <Icon name="back" />
                </span>
              </div>
            </button>
          </>
        )}

        {loaded && !finished.length && (
          <div className="card empty">
            <h3>Welcome to Arnold</h3>
            <p>Start a workout above. Your history, PRs and progress charts fill in as you train.</p>
          </div>
        )}
      </div>

      {programs && <ProgramsSheet onClose={() => setPrograms(false)} />}

      {tplMenu && (
        <Sheet title={tplMenu.name} onClose={() => setTplMenu(null)}>
          <div className="list">
            <MenuItem icon="play" label="Start workout" onClick={() => (setTplMenu(null), start(tplMenu))} />
            <MenuItem icon="edit" label="Edit template" onClick={() => (setTplMenu(null), open({ t: 'template', id: tplMenu.id }))} />
            <MenuItem
              icon="trash"
              label="Delete template"
              danger
              onClick={async () => {
                const t = tplMenu;
                setTplMenu(null);
                if (await confirm({ title: `Delete “${t.name}”?`, message: 'Past workouts stay in your history.', confirm: 'Delete', danger: true }))
                  await db.templates.delete(t.id);
              }}
            />
          </div>
        </Sheet>
      )}
    </div>
  );
}
