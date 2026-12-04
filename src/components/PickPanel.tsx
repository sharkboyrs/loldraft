import { img } from '../data';
import type { Data, Scored } from '../types';

export function PickPanel({ data, title, picks, onPick, empty }: {
  data: Data; title: string; picks: Scored[]; onPick: (id: number) => void; empty?: string;
}) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      {picks.length === 0 && <div className="panel-empty">{empty ?? '—'}</div>}
      <ol>
        {picks.map((p) => {
          const c = data.byId.get(p.id)!;
          return (
            <li key={p.id} onClick={() => onPick(p.id)}>
              <img src={img.champ(data.meta.ddragon, c.img)} alt="" />
              <div className="info">
                <span className="name">{c.name}</span>
                <span className="bar"><i style={{ width: `${p.score}%` }} /></span>
              </div>
              <span className="score">{p.score}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
