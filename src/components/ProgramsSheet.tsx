import { useState } from 'react';
import { Sheet } from './Sheet';
import { Icon } from './Icon';
import { useUI } from './ui';
import { PROGRAMS, type Program } from '../data/programs';
import { addProgram } from '../lib/actions';

export function ProgramsSheet({ onClose }: { onClose: () => void }) {
  const { toast } = useUI();
  const [open, setOpen] = useState<Program | null>(null);
  const add = async (p: Program) => {
    const n = await addProgram(p);
    toast(`Added ${n} template${n > 1 ? 's' : ''}`);
    onClose();
  };
  return (
    <Sheet title={open ? open.name : 'Starter programs'} onClose={open ? () => setOpen(null) : onClose}>
      {open ? (
        <>
          <p className="muted">{open.description}</p>
          {open.days.map((d) => (
            <div key={d.name} className="card">
              <div className="name" style={{ marginBottom: 6 }}>
                {d.name}
              </div>
              <div className="list">
                {d.items.map(([name, sets, target, unit = 'reps'], i) => (
                  <div key={i} className="row" style={{ minHeight: 36, fontSize: 14 }}>
                    <span className="grow">{name}</span>
                    <span className="muted num">
                      {sets} × {target} {unit === 'reps' ? '' : unit}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <button className="btn primary block" onClick={() => add(open)}>
            Add {open.days.length > 1 ? `${open.days.length} templates` : 'template'}
          </button>
        </>
      ) : (
        <>
          <p className="muted">Ready-made routines. Each day becomes a template you can edit.</p>
          <div className="list">
            {PROGRAMS.map((p) => (
              <button key={p.id} className="list-item" onClick={() => setOpen(p)}>
                <div className="grow">
                  <div style={{ fontWeight: 600 }}>{p.name}</div>
                  <div className="meta">
                    {p.level} · {p.days.map((d) => d.name).join(', ')}
                  </div>
                </div>
                <span className="muted" style={{ transform: 'rotate(180deg)', display: 'inline-flex' }}>
                  <Icon name="back" />
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}
