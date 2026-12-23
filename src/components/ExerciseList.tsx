import type { ReactNode } from 'react';
import { blocks, canMove, upNext } from '../lib/supersets';
import type { WorkoutExercise } from '../lib/types';

export interface CardExtras {
  ssLabel?: string;
  canMoveUp: boolean;
  canMoveDown: boolean;
  canLinkNext: boolean;
  upNextSetId?: string;
}

/** Renders exercises, wrapping each superset in a labelled group with a side bar. */
export function ExerciseList({
  exercises,
  pauseSec,
  render,
}: {
  exercises: WorkoutExercise[];
  /** Pause between superset exercises, shown in the superset header. */
  pauseSec: number;
  render: (we: WorkoutExercise, extras: CardExtras) => ReactNode;
}) {
  const next = upNext(exercises);
  const extras = (we: WorkoutExercise, ssLabel?: string): CardExtras => {
    const i = exercises.indexOf(we);
    const after = exercises[i + 1];
    const m = canMove(exercises, we.id);
    return {
      ssLabel,
      canMoveUp: m.up,
      canMoveDown: m.down,
      canLinkNext: !!after && (!we.group || we.group !== after.group),
      upNextSetId: we.sets.find((s) => next.has(s.id))?.id,
    };
  };
  return (
    <>
      {blocks(exercises).map((b) =>
        b.letter ? (
          <div key={b.items[0].id} className="superset" role="group" aria-label={`Superset ${b.letter}`}>
            <div className="ss-head">
              Superset {b.letter}{' '}
              <span>· {pauseSec ? `${pauseSec}s between exercises` : 'no rest between exercises'}</span>
            </div>
            {b.items.map((we, k) => render(we, extras(we, `${b.letter}${k + 1}`)))}
          </div>
        ) : (
          render(b.items[0], extras(b.items[0]))
        ),
      )}
    </>
  );
}
