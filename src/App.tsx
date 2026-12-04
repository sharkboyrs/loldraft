import { useEffect, useMemo, useState } from 'react';
import settings from '../config/settings.json';
import { BuildPanel } from './components/BuildPanel';
import { PickPanel } from './components/PickPanel';
import { nextRole, Slot } from './components/Slot';
import { loadData, loadPlayer } from './data';
import { adaptBuild } from './scoring/build';
import { scoreDraft } from './scoring/score';
import { ROLES, ROLE_LABEL, type Data, type Draft, type Player, type Role } from './types';

const fresh = (): Draft => {
  const slots = () => ROLES.map((role) => ({ champ: null, role }));
  return { allies: slots(), enemies: slots(), me: Math.max(0, ROLES.indexOf(settings.defaultRole as Role)) };
};
const saved = (): Draft => { try { return JSON.parse(localStorage.getItem('draft') || '') as Draft; } catch { return fresh(); } };

export function App() {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState(false);
  const [draft, setDraft] = useState<Draft>(saved);
  const [riotId, setRiotId] = useState(() => localStorage.getItem('riotId') || settings.riotId);
  const [editId, setEditId] = useState(false);
  const [player, setPlayer] = useState<Player | null>(null);
  const [playerState, setPlayerState] = useState<'loading' | 'ok' | 'fail'>('loading');
  const [view, setView] = useState<'picks' | 'build'>('picks');

  useEffect(() => { loadData().then(setData).catch(() => setErr(true)); }, []);
  useEffect(() => {
    setPlayerState('loading');
    localStorage.setItem('riotId', riotId);
    loadPlayer(riotId).then((p) => { setPlayer(p); setPlayerState(p ? 'ok' : 'fail'); });
  }, [riotId]);
  useEffect(() => { localStorage.setItem('draft', JSON.stringify(draft)); }, [draft]);

  const allFilled = [...draft.allies, ...draft.enemies].every((s) => s.champ != null);
  useEffect(() => { if (allFilled) setView('build'); }, [allFilled]);

  const result = useMemo(() => (data ? scoreDraft(data, draft, player) : null), [data, draft, player]);
  const myRole = draft.allies[draft.me].role;
  const buildChamp = draft.allies[draft.me].champ ?? result?.best[0]?.id ?? null;
  const build = useMemo(() => {
    if (!data || buildChamp == null) return null;
    const enemies = draft.enemies.filter((s) => s.champ != null).map((s) => data.byId.get(s.champ!)!);
    return adaptBuild(data, buildChamp, myRole, enemies);
  }, [data, buildChamp, myRole, draft.enemies]);

  if (err) return <div className="center-msg">DATA ERROR</div>;
  if (!data || !result) return <div className="center-msg">…</div>;

  const taken = new Set([...draft.allies, ...draft.enemies].filter((s) => s.champ != null).map((s) => s.champ!));
  const update = (side: 'allies' | 'enemies', i: number, patch: Partial<Draft['allies'][0]>) =>
    setDraft((d) => ({ ...d, [side]: d[side].map((s, k) => (k === i ? { ...s, ...patch } : s)) }));

  // set a slot's role; the slot that had it takes the old role (keeps one of each role per team)
  const setRole = (side: 'allies' | 'enemies', i: number, role: Role) =>
    setDraft((d) => {
      const list = d[side].map((s) => ({ ...s }));
      const other = list.findIndex((s, k) => k !== i && s.role === role);
      if (other >= 0) list[other].role = list[i].role;
      list[i].role = role;
      return { ...d, [side]: list };
    });

  const pickForMe = (id: number) => update('allies', draft.me, { champ: id });

  return (
    <div className="app">
      <header>
        <div className="roles">
          {ROLES.map((r) => (
            <button key={r} className={r === myRole ? 'on' : ''} onClick={() => setRole('allies', draft.me, r)}>{ROLE_LABEL[r]}</button>
          ))}
        </div>
        <div className="riot-id">
          {editId ? (
            <input autoFocus defaultValue={riotId}
              onBlur={(e) => { setEditId(false); if (e.target.value.includes('#')) setRiotId(e.target.value.trim()); }}
              onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
          ) : (
            <button className={`id-chip ${playerState}`} onClick={() => setEditId(true)}>{riotId}</button>
          )}
        </div>
        <div className="actions">
          <button className={view === 'build' ? 'on' : ''} onClick={() => setView(view === 'build' ? 'picks' : 'build')}>
            {view === 'build' ? 'PICKS' : 'BUILD'}
          </button>
          <button className="reset" onClick={() => { setDraft((d) => ({ ...fresh(), me: d.me, allies: fresh().allies.map((s, i) => ({ ...s, role: d.allies[i].role })) })); setView('picks'); }}>RESET</button>
        </div>
      </header>

      <main>
        <div className="team ally">
          {draft.allies.map((s, i) => (
            <Slot key={i} data={data} slot={s} side="ally" isMe={i === draft.me} taken={taken}
              onPick={(id) => update('allies', i, { champ: id })}
              onRole={() => setRole('allies', i, nextRole(s.role))}
              onMe={() => setDraft((d) => ({ ...d, me: i }))} />
          ))}
        </div>

        <div className="center">
          {view === 'build' && build && buildChamp != null ? (
            <BuildPanel data={data} champ={buildChamp} build={build} />
          ) : (
            <>
              <PickPanel data={data} title="BEST PICKS" picks={result.best} onPick={pickForMe} />
              <PickPanel data={data} title="YOUR PICKS" picks={result.mine} onPick={pickForMe}
                empty={playerState === 'loading' ? '…' : playerState === 'fail' ? '✕' : '—'} />
            </>
          )}
        </div>

        <div className="team enemy">
          {draft.enemies.map((s, i) => (
            <Slot key={i} data={data} slot={s} side="enemy" taken={taken}
              onPick={(id) => update('enemies', i, { champ: id })}
              onRole={() => setRole('enemies', i, nextRole(s.role))} />
          ))}
        </div>
      </main>
    </div>
  );
}
