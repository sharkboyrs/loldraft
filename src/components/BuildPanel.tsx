import { img } from '../data';
import type { AdaptedBuild } from '../scoring/build';
import type { Data } from '../types';

export function BuildPanel({ data, champ, build }: { data: Data; champ: number; build: AdaptedBuild }) {
  const v = data.meta.ddragon;
  const c = data.byId.get(champ)!;
  const { runes, spells, start, skills, skillPriority } = build.base;
  const R = data.runes;
  const tree = (style: number) => runes.perks.filter((p) => R.perks[p]?.style === style).sort((a, b) => R.perks[a].slot - R.perks[b].slot);
  const prim = tree(runes.primary), sub = tree(runes.sub);
  const Item = ({ id, need }: { id: number; need?: boolean }) =>
    data.items[id] ? <img className={`item ${need ? 'need' : ''}`} src={img.item(v, id)} alt={data.items[id].name} title={data.items[id].name} /> : null;

  return (
    <section className="build">
      <div className="build-head">
        <img className="build-champ" src={img.champ(v, c.img)} alt="" />
        <span className="build-name">{c.name}</span>
        <div className="spells">
          {spells.map((s) => R.spells[s] && <img key={s} src={img.spell(v, R.spells[s].img)} alt={R.spells[s].name} title={R.spells[s].name} />)}
        </div>
      </div>

      <div className="runes">
        <div className="rune-tree">
          {R.styles[runes.primary] && <img className="style" src={img.rune(R.styles[runes.primary].icon)} alt="" />}
          {prim.map((p, i) => R.perks[p] && (
            <img key={p} className={i === 0 ? 'keystone' : 'perk'} src={img.rune(R.perks[p].icon)} alt={R.perks[p].name} title={R.perks[p].name} />
          ))}
        </div>
        <div className="rune-tree">
          {R.styles[runes.sub] && <img className="style" src={img.rune(R.styles[runes.sub].icon)} alt="" />}
          {sub.map((p) => R.perks[p] && <img key={p} className="perk" src={img.rune(R.perks[p].icon)} alt={R.perks[p].name} title={R.perks[p].name} />)}
        </div>
        <div className="rune-tree shards">
          {runes.shards.map((s, i) => <img key={i} className="shard" src={img.shard(s)} alt={R.shards[s] || ''} title={R.shards[s] || ''} />)}
        </div>
      </div>

      <div className="items-row">
        <div className="group"><h3>START</h3><div className="icons">{start.map((id, i) => <Item key={i} id={id} />)}</div></div>
        <div className="group core"><h3>CORE</h3><div className="icons">{build.core.map((id, i) => <Item key={i} id={id} />)}</div></div>
      </div>
      <div className="items-row">
        <div className="group"><h3>+</h3><div className="icons">{build.situational.map((s) => <Item key={s.id} id={s.id} need={s.need} />)}</div></div>
      </div>

      <div className="skills">
        <span className="prio">{skillPriority.split('').join(' › ')}</span>
        <div className="skill-grid">
          {['Q', 'W', 'E', 'R'].map((k) => (
            <div key={k} className="skill-row">
              <b>{k}</b>
              {skills.slice(0, 18).map((s, i) => <span key={i} className={s === k ? `on k${k}` : ''}>{s === k ? i + 1 : ''}</span>)}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
