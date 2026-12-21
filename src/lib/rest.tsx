import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { alertDone } from './alerts';

interface RestState {
  endsAt: number;
  total: number;
}
interface RestCtx {
  rest: RestState | null;
  start: (sec: number) => void;
  add: (sec: number) => void;
  stop: () => void;
}
const Ctx = createContext<RestCtx>({ rest: null, start: () => {}, add: () => {}, stop: () => {} });
export const useRest = () => useContext(Ctx);

const KEY = 'arnold.rest';

export function RestProvider({ children, sound }: { children: ReactNode; sound: boolean }) {
  const [rest, setRest] = useState<RestState | null>(() => {
    try {
      const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as RestState | null;
      return r && r.endsAt > Date.now() ? r : null;
    } catch {
      return null;
    }
  });
  const soundRef = useRef(sound);
  soundRef.current = sound;

  useEffect(() => {
    if (rest) localStorage.setItem(KEY, JSON.stringify(rest));
    else localStorage.removeItem(KEY);
    if (!rest) return;
    const t = setTimeout(() => {
      alertDone(soundRef.current);
      setRest(null);
    }, Math.max(0, rest.endsAt - Date.now()));
    return () => clearTimeout(t);
  }, [rest]);

  const start = useCallback((sec: number) => setRest({ endsAt: Date.now() + sec * 1000, total: sec }), []);
  const add = useCallback(
    (sec: number) =>
      setRest((r) => {
        if (!r) return r;
        const endsAt = r.endsAt + sec * 1000;
        return endsAt <= Date.now() ? null : { endsAt, total: Math.max(1, r.total + sec) };
      }),
    [],
  );
  const stop = useCallback(() => setRest(null), []);
  return <Ctx.Provider value={{ rest, start, add, stop }}>{children}</Ctx.Provider>;
}
