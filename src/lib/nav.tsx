import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

export type Tab = 'home' | 'history' | 'progress' | 'coach';
export type Overlay =
  | { t: 'workout'; id: string }
  | { t: 'settings' }
  | { t: 'template'; id: string }
  | { t: 'timer' }
  | { t: 'chat'; workoutId?: string };

interface Nav {
  tab: Tab;
  setTab: (t: Tab) => void;
  overlays: Overlay[];
  open: (o: Overlay) => void;
  close: () => void;
  /** Swap the top overlay for another (no extra history entry). */
  replace: (o: Overlay) => void;
}
const Ctx = createContext<Nav>(null as unknown as Nav);
export const useNav = () => useContext(Ctx);

/** Tabs plus a stack of full-screen overlays; the phone's back gesture closes the top overlay. */
export function NavProvider({ children }: { children: ReactNode }) {
  const [tab, setTabState] = useState<Tab>('home');
  const [overlays, setOverlays] = useState<Overlay[]>([]);

  useEffect(() => {
    const onPop = () => setOverlays((s) => s.slice(0, -1));
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const open = useCallback((o: Overlay) => {
    history.pushState({ overlay: true }, '');
    setOverlays((s) => [...s, o]);
  }, []);
  const close = useCallback(() => history.back(), []);
  const replace = useCallback((o: Overlay) => setOverlays((s) => [...s.slice(0, -1), o]), []);
  const setTab = useCallback((t: Tab) => {
    setTabState(t);
    window.scrollTo(0, 0);
  }, []);

  return <Ctx.Provider value={{ tab, setTab, overlays, open, close, replace }}>{children}</Ctx.Provider>;
}
