import weightsCfg from '../../config/weights.json';
import settings from '../../config/settings.json';
import type { Champion, Data, Draft, Player, Role, RoleStat, Scored, Tags } from '../types';

const W = weightsCfg;
const has = (t: Tags, ...cls: string[]) => cls.some((c) => t.classes.includes(c));
const followUp = (t: Tags) => has(t, 'MAGE', 'BURST', 'BATTLEMAGE', 'MARKSMAN', 'ASSASSIN', 'ARTILLERY');

// ---------- pair rules ----------
function synergyPair(a: Tags, c: Tags): number {
  let s = 0;
  if (a.engage >= 2 && followUp(c)) s += 0.5;
  if (c.engage >= 2 && followUp(a)) s += 0.5;
  if ((has(a, 'MARKSMAN') && c.peel) || (has(c, 'MARKSMAN') && a.peel)) s += 0.6;
  if ((has(a, 'CATCHER') && has(c, 'ASSASSIN', 'BURST')) || (has(c, 'CATCHER') && has(a, 'ASSASSIN', 'BURST'))) s += 0.4;
  if (a.engage >= 2 && c.engage >= 2) s += 0.2;
  if (a.poke && c.poke) s += 0.3;
  return s;
}

function vsPair(c: Tags, e: Tags): number {
  let s = 0;
  if (e.frontline >= 3) s += c.tankShred * 0.3 - (has(c, 'ASSASSIN', 'BURST') ? 0.4 : 0);
  if (e.squishy) s += has(c, 'ASSASSIN', 'DIVER') ? 0.4 : 0;
  if (e.engage >= 2) s += c.peel * 0.2 - (c.poke ? 0.3 : 0) - (c.squishy && c.mobility <= 1 ? 0.3 : 0);
  if (e.cc >= 3 && c.mobility <= 1 && c.frontline <= 1) s -= 0.3;
  if (e.mobility >= 3 && c.cc >= 3) s += 0.3;
  if (e.poke && c.engage >= 2) s += 0.3;
  return s;
}

// ---------- composition ----------
const AVG: Tags = { classes: [], apShare: 0.4, frontline: 1.5, engage: 1.2, cc: 2, mobility: 2, waveclear: 1.4, heal: 0, peel: 0, poke: 0, tankShred: 0, squishy: 0 };
const TARGET = { frontline: 5, engage: 4, cc: 9, waveclear: 7 };
const NEED_W = { frontline: 1, engage: 0.8, cc: 0.6, waveclear: 0.5 };

export function compNeed(team: Omit<Tags, 'classes'>[]): number {
  const ap = team.reduce((a, t) => a + t.apShare, 0) / team.length;
  let need = Math.max(0, Math.abs(ap - 0.45) - 0.15) * 2.4;
  for (const k of Object.keys(TARGET) as (keyof typeof TARGET)[]) {
    const v = team.reduce((a, t) => a + t[k], 0);
    need += NEED_W[k] * Math.max(0, TARGET[k] - v) / TARGET[k];
  }
  return need;
}

// ---------- helpers ----------
const shrink = (w: number, m: number, prior: number, k: number) => (w + k * prior) / (m + k);

export function rolePool(data: Data, role: Role): number[] {
  const s = data.stats[role];
  const total = Object.values(s).reduce((a, v) => a + v.m, 0) / 2;
  return Object.entries(s).filter(([, v]) => v.m / total >= settings.minPickRate).map(([k]) => +k);
}

function matchDelta(st: RoleStat, opp: number): number {
  const p = shrink(st.w, st.m, 0.5, W.powerShrinkGames);
  const mu = st.mu.find((x) => x[0] === opp);
  if (!mu) return 0;
  return shrink(mu[1], mu[2], p, W.matchupShrinkGames) - p;
}

function blindSafety(st: RoleStat, pool: Set<number>): number {
  const p = shrink(st.w, st.m, 0.5, W.powerShrinkGames);
  const rel = st.mu.filter((x) => pool.has(x[0]));
  const tot = rel.reduce((a, x) => a + x[2], 0) || 1;
  const deltas = rel.map((x) => ({ d: shrink(x[1], x[2], p, W.matchupShrinkGames) - p, share: x[2] / tot }));
  const negMean = deltas.reduce((a, x) => a + x.share * Math.min(0, x.d), 0);
  const worst = deltas.filter((x) => x.share >= 0.01).map((x) => x.d).sort((a, b) => a - b).slice(0, 3);
  const worstMean = worst.length ? worst.reduce((a, b) => a + b, 0) / worst.length : 0;
  return 0.5 * negMean * 10 + 0.5 * worstMean;
}

interface Ctx {
  role: Role;
  laneOpp: number | null;
  allies: Champion[];
  enemies: Champion[]; // excluding lane opponent
  taken: Set<number>;
  pool: Set<number>;
  baseNeed: number;
  allyTags: Tags[];
}

export function buildCtx(data: Data, draft: Draft): Ctx {
  const role = draft.allies[draft.me].role;
  const oppSlot = draft.enemies.find((s) => s.role === role && s.champ != null);
  const laneOpp = oppSlot?.champ ?? null;
  const allies = draft.allies.filter((s, i) => i !== draft.me && s.champ != null).map((s) => data.byId.get(s.champ!)!).filter(Boolean);
  const enemies = draft.enemies.filter((s) => s.champ != null && s.champ !== laneOpp).map((s) => data.byId.get(s.champ!)!).filter(Boolean);
  const taken = new Set<number>([...draft.allies, ...draft.enemies].filter((s) => s.champ != null && s !== draft.allies[draft.me]).map((s) => s.champ!));
  const allyTags = allies.map((c) => c.tags);
  while (allyTags.length < 4) allyTags.push(AVG);
  const baseNeed = compNeed([...allyTags, AVG]);
  return { role, laneOpp, allies, enemies, taken, pool: new Set(rolePool(data, role)), baseNeed, allyTags };
}

type Comp = { power: number; lane: number; synergy: number; composition: number; vsTeam: number };

function components(data: Data, ctx: Ctx, id: number): Comp | null {
  const st = data.stats[ctx.role][id];
  const ch = data.byId.get(id);
  if (!st || !ch) return null;
  const t = ch.tags;
  return {
    power: shrink(st.w, st.m, 0.5, W.powerShrinkGames),
    lane: ctx.laneOpp != null ? matchDelta(st, ctx.laneOpp) : blindSafety(st, ctx.pool),
    synergy: ctx.allies.length ? ctx.allies.reduce((a, c) => a + synergyPair(c.tags, t), 0) / ctx.allies.length : 0,
    composition: ctx.baseNeed - compNeed([...ctx.allyTags, t]),
    vsTeam: ctx.enemies.length ? ctx.enemies.reduce((a, e) => a + vsPair(t, e.tags), 0) / ctx.enemies.length : 0,
  };
}

const KEYS: (keyof Comp)[] = ['power', 'lane', 'synergy', 'composition', 'vsTeam'];

function stats(vals: number[]) {
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const sd = Math.sqrt(vals.reduce((a, b) => a + (b - mean) ** 2, 0) / vals.length);
  return { mean, sd };
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

function weightOf(ctx: Ctx, k: keyof Comp): number {
  if (k === 'lane') return ctx.laneOpp != null ? W.matchup : W.blind;
  return W[k];
}

export function scoreDraft(data: Data, draft: Draft, player: Player | null): { best: Scored[]; mine: Scored[] } {
  const ctx = buildCtx(data, draft);
  const poolIds = [...ctx.pool].filter((id) => !ctx.taken.has(id));
  const comps = new Map<number, Comp>();
  for (const id of poolIds) { const c = components(data, ctx, id); if (c) comps.set(id, c); }
  // normalization uses the role pool so personal picks are on the same scale
  const norm = Object.fromEntries(KEYS.map((k) => [k, stats([...comps.values()].map((c) => c[k]))])) as Record<keyof Comp, { mean: number; sd: number }>;

  const zsum = (c: Comp) => {
    let s = 0, wt = 0;
    for (const k of KEYS) {
      const { mean, sd } = norm[k];
      if (sd < 1e-9) continue;
      const w = weightOf(ctx, k);
      s += w * clamp((c[k] - mean) / sd, -2.5, 2.5);
      wt += w;
    }
    return { s, wt };
  };
  const toScore = (z: number) => Math.round(clamp(50 + 24 * z, 0, 100));

  const best = [...comps.entries()].map(([id, c]) => { const { s, wt } = zsum(c); return { id, score: toScore(wt ? s / wt : 0) }; })
    .sort((a, b) => b.score - a.score).slice(0, 8);

  let mine: Scored[] = [];
  if (player) {
    const mineIds = new Set<number>([
      ...Object.entries(player.mastery).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k]) => +k),
      ...Object.keys(player.recent).map(Number),
    ]);
    const roleStats = data.stats[ctx.role];
    const cands = [...mineIds].filter((id) => !ctx.taken.has(id) && roleStats[id] && roleStats[id].m >= 200);
    const mScore = (id: number) => Math.log10(1 + (player.mastery[id] || 0)) + 0.35 * Math.log2(1 + (player.recent[id] || 0));
    const ms = stats(cands.map(mScore));
    mine = cands.map((id) => {
      const c = comps.get(id) ?? components(data, ctx, id)!;
      const { s, wt } = zsum(c);
      const mz = ms.sd > 1e-9 ? clamp((mScore(id) - ms.mean) / ms.sd, -2, 2.5) : 0;
      return { id, score: toScore((s + W.mastery * mz) / (wt + W.mastery)) };
    }).sort((a, b) => b.score - a.score).slice(0, 8);
  }
  return { best, mine };
}
