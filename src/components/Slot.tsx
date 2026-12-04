import { useMemo, useRef, useState } from 'react';
import { img } from '../data';
import { ROLES, ROLE_LABEL, type Champion, type Data, type Slot as SlotT } from '../types';

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

interface Props {
  data: Data;
  slot: SlotT;
  side: 'ally' | 'enemy';
  isMe?: boolean;
  taken: Set<number>;
  onPick: (id: number | null) => void;
  onRole: () => void;
  onMe?: () => void;
}

export function Slot({ data, slot, side, isMe, taken, onPick, onRole, onMe }: Props) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const champ = slot.champ != null ? data.byId.get(slot.champ) : null;

  const matches = useMemo<Champion[]>(() => {
    const n = norm(q);
    if (!n) return [];
    const list = data.champions.filter((c) => !taken.has(c.id) && norm(c.name).includes(n));
    list.sort((a, b) => Number(!norm(a.name).startsWith(n)) - Number(!norm(b.name).startsWith(n)));
    return list.slice(0, 7);
  }, [q, data, taken]);

  const choose = (c: Champion) => { onPick(c.id); setQ(''); setOpen(false); };

  return (
    <div className={`slot ${side} ${isMe ? 'me' : ''}`}>
      <div className="slot-side">
        {side === 'ally' && <button className="me-btn" onClick={onMe} aria-label="me">{isMe ? '★' : '☆'}</button>}
        <button className="role-btn" onClick={onRole}>{ROLE_LABEL[slot.role]}</button>
      </div>
      {champ ? (
        <div className="slot-champ" onClick={() => { onPick(null); setTimeout(() => input.current?.focus(), 0); }}>
          <img src={img.champ(data.meta.ddragon, champ.img)} alt="" />
          <span className="name">{champ.name}</span>
          <span className="clear">✕</span>
        </div>
      ) : (
        <div className="slot-search">
          <div className="empty-icon" onClick={() => input.current?.focus()} />
          <input
            ref={input}
            value={q}
            placeholder="—"
            onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }}
            onFocus={() => setOpen(true)}
            onBlur={() => setTimeout(() => setOpen(false), 150)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { setHi((h) => Math.min(h + 1, matches.length - 1)); e.preventDefault(); }
              if (e.key === 'ArrowUp') { setHi((h) => Math.max(h - 1, 0)); e.preventDefault(); }
              if (e.key === 'Enter' && matches[hi]) choose(matches[hi]);
              if (e.key === 'Escape') { setQ(''); setOpen(false); }
            }}
          />
          {open && matches.length > 0 && (
            <ul className={`ac ${side}`}>
              {matches.map((c, i) => (
                <li key={c.id} className={i === hi ? 'hi' : ''} onMouseDown={() => choose(c)} onMouseEnter={() => setHi(i)}>
                  <img src={img.champ(data.meta.ddragon, c.img)} alt="" />
                  {c.name}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export const nextRole = (r: SlotT['role']) => ROLES[(ROLES.indexOf(r) + 1) % ROLES.length];
