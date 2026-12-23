import { lazy, Suspense, useEffect } from 'react';
import { NavProvider, useNav, type Overlay, type Tab } from './lib/nav';
import { RestProvider, useRest } from './lib/rest';
import { UIProvider } from './components/ui';
import { Icon, type IconName } from './components/Icon';
import { useActiveWorkout, useResolvedTheme, useSettings, useTick } from './lib/hooks';
import { fmtClock } from './lib/units';
import { HomeScreen } from './screens/HomeScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { ProgressScreen } from './screens/ProgressScreen';
import { WorkoutScreen } from './screens/WorkoutScreen';
import { TemplateScreen } from './screens/TemplateScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { TimerScreen } from './screens/TimerScreen';
import { RestFloat } from './components/RestFloat';

// The coach pulls in the Claude SDK; load it only when needed.
const CoachScreen = lazy(() => import('./screens/CoachScreen').then((m) => ({ default: m.CoachScreen })));
const ChatScreen = lazy(() => import('./screens/ChatScreen').then((m) => ({ default: m.ChatScreen })));
const Loading = () => <p className="empty">Loading…</p>;

const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: 'home', label: 'Home', icon: 'home' },
  { id: 'history', label: 'History', icon: 'calendar' },
  { id: 'progress', label: 'Progress', icon: 'chart' },
  { id: 'coach', label: 'Coach', icon: 'spark' },
];

export default function App() {
  const settings = useSettings();
  const theme = useResolvedTheme(settings.theme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', theme === 'dark' ? '#070D1A' : '#0B1B3A'));
  }, [theme]);

  return (
    <UIProvider>
      <RestProvider sound={settings.restSound}>
        <NavProvider>
          <Shell />
        </NavProvider>
      </RestProvider>
    </UIProvider>
  );
}

function Shell() {
  const { tab, setTab, overlays } = useNav();
  const top = overlays[overlays.length - 1];
  return (
    <div className="app">
      <main hidden={!!top} aria-hidden={!!top}>
        {tab === 'home' && <HomeScreen />}
        {tab === 'history' && <HistoryScreen />}
        {tab === 'progress' && <ProgressScreen />}
        {tab === 'coach' && (
          <Suspense fallback={<Loading />}>
            <CoachScreen />
          </Suspense>
        )}
      </main>
      {!top && (
        <>
          <ResumeBar />
          <div className="tabbar">
            <nav aria-label="Main">
              {TABS.map((t) => (
                <button key={t.id} aria-current={tab === t.id ? 'page' : undefined} onClick={() => setTab(t.id)}>
                  <Icon name={t.icon} size={22} />
                  {t.label}
                </button>
              ))}
            </nav>
          </div>
        </>
      )}
      {overlays.map((o, i) => (
        <div key={i} className="overlay" hidden={i !== overlays.length - 1}>
          <OverlayView o={o} />
        </div>
      ))}
      <RestFloat />
    </div>
  );
}

function OverlayView({ o }: { o: Overlay }) {
  switch (o.t) {
    case 'workout':
      return <WorkoutScreen id={o.id} />;
    case 'template':
      return <TemplateScreen id={o.id} />;
    case 'settings':
      return <SettingsScreen />;
    case 'timer':
      return <TimerScreen />;
    case 'chat':
      return (
        <Suspense fallback={<Loading />}>
          <ChatScreen workoutId={o.workoutId} />
        </Suspense>
      );
  }
}

/** Floating bar to get back into a workout in progress. */
function ResumeBar() {
  const active = useActiveWorkout();
  const { open } = useNav();
  const { rest } = useRest();
  const now = useTick(1000, !!active);
  if (!active) return null;
  return (
    <button className="resume-bar" onClick={() => open({ t: 'workout', id: active.id })}>
      <Icon name="dumbbell" />
      <span className="grow">
        <strong className="ellipsis" style={{ display: 'block' }}>
          {active.name}
        </strong>
        <span style={{ fontSize: 13, opacity: 0.85 }} className="num">
          {fmtClock((now - active.startedAt) / 1000)}
          {rest ? ` · Rest ${fmtClock(Math.max(0, (rest.endsAt - now) / 1000))}` : ''}
        </span>
      </span>
      <span style={{ fontWeight: 700, paddingRight: 6 }}>Resume</span>
    </button>
  );
}
