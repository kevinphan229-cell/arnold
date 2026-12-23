import { Icon } from './Icon';
import { useRest } from '../lib/rest';
import { useTick } from '../lib/hooks';
import { fmtClock } from '../lib/units';

/**
 * Rest timer that floats at the bottom of every screen while it runs, so it stays
 * in view however far you scroll or wherever you go in the app.
 */
export function RestFloat() {
  const { rest, add, stop } = useRest();
  const now = useTick(250, !!rest);
  if (!rest) return null;
  const left = Math.max(0, (rest.endsAt - now) / 1000);
  const ending = left <= 10;
  return (
    <div className={`rest-float ${ending ? 'ending' : ''}`} role="timer" aria-label="Rest timer">
      <div className="row">
        <span className="rest-icon" aria-hidden="true">
          <Icon name="clock" size={20} />
        </span>
        <div className="grow">
          <div className="label">Rest</div>
          <div className="num rest-left">{fmtClock(Math.ceil(left))}</div>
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
