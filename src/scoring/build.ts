import type { Build, Champion, Data, Role } from '../types';

export interface AdaptedBuild {
  role: Role;
  base: Build;
  core: number[];
  situational: { id: number; need: boolean }[];
  needs: { armor: boolean; mr: boolean; antiHeal: boolean; tenacity: boolean; pen: boolean };
}

const STEELCAPS = 3047, MERCS = 3111;
const PROFILE_TAGS = ['Damage', 'SpellDamage', 'Health', 'Armor', 'SpellBlock', 'AttackSpeed', 'CriticalStrike', 'ArmorPenetration', 'MagicPenetration', 'LifeSteal', 'AbilityHaste', 'Mana', 'OnHit', 'Tenacity'];

function vec(tags: string[]) { return PROFILE_TAGS.map((t) => (tags.includes(t) ? 1 : 0)); }
function cos(a: number[], b: number[]) {
  let d = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] ** 2; nb += b[i] ** 2; }
  return na && nb ? d / Math.sqrt(na * nb) : 0;
}

export function adaptBuild(data: Data, champ: number, role: Role, enemies: Champion[]): AdaptedBuild | null {
  const all = data.builds[champ];
  if (!all) return null;
  let r: Role = role;
  if (!all[r]) r = (Object.keys(all) as Role[]).sort((a, b) => (data.stats[b][champ]?.m || 0) - (data.stats[a][champ]?.m || 0))[0];
  const base = all[r]!;
  const myAp = data.byId.get(champ)?.tags.apShare ?? 0;

  // enemy threat profile (tanks/enchanters count half as damage threats)
  let ad = 0, ap = 0, heal = 0, cc = 0, tanks = 0;
  for (const e of enemies) {
    const t = e.tags;
    const dmgW = t.frontline >= 3 || t.peel ? 0.5 : 1;
    ad += dmgW * (1 - t.apShare);
    ap += dmgW * t.apShare;
    heal += t.heal >= 2 ? 1 : t.heal * 0.5;
    cc += t.cc;
    if (t.frontline >= 3) tanks++;
  }
  const needs = {
    armor: ad >= 3 || ad - ap >= 2,
    mr: ap >= 2.5 || ap - ad >= 1.5,
    antiHeal: heal >= 1.5,
    tenacity: cc >= 12,
    pen: tanks >= 2,
  };

  // boots swap
  const core = base.core.map((id) => {
    if (id !== STEELCAPS && id !== MERCS && !(data.items[id]?.boots && Math.abs(ad - ap) >= 2.5)) return id;
    if (needs.mr || needs.tenacity) return needs.armor && ad > ap ? STEELCAPS : MERCS;
    if (needs.armor) return STEELCAPS;
    return id;
  });

  // champion's itemization profile from core items
  const profile = new Array(PROFILE_TAGS.length).fill(0);
  for (const id of base.core) vec(data.items[id]?.tags || []).forEach((v, i) => (profile[i] += v));
  const popular = new Map<number, number>();
  base.options.flat().forEach(([id, , m]) => popular.set(id, (popular.get(id) || 0) + m));
  const maxPop = Math.max(1, ...popular.values());

  const scored: { id: number; s: number; need: boolean }[] = [];
  const seen = new Set(core.map((id) => data.items[id]?.name));
  const isAp = myAp > 0.5;
  const dmgCore = base.core.filter((id) => (data.items[id]?.tags || []).some((t) => ['Damage', 'SpellDamage', 'CriticalStrike'].includes(t))).length;
  const damageChamp = dmgCore >= 2;
  for (const [sid, it] of Object.entries(data.items)) {
    const id = +sid;
    if (it.into > 0 || it.gold < 2200 || it.boots || seen.has(it.name) || it.tags.includes('Consumable') || it.tags.includes('Trinket')) continue;
    if (r !== 'support' && (it.tags.includes('Aura') || it.tags.includes('GoldPer'))) continue;
    const hasAD = it.tags.includes('Damage') || it.tags.includes('CriticalStrike') || it.tags.includes('ArmorPenetration');
    const hasAP = it.tags.includes('SpellDamage') || it.tags.includes('MagicPenetration');
    if (damageChamp && !hasAD && !hasAP) continue;
    if ((isAp && hasAD && !hasAP) || (!isAp && hasAP && !hasAD && profile[1] === 0)) continue;
    const fit = cos(profile, vec(it.tags));
    const pop = (popular.get(id) || 0) / maxPop;
    if (fit < 0.25 && pop < 0.05) continue;
    let bonus = 0;
    if (needs.armor && it.tags.includes('Armor')) bonus += 0.6;
    if (needs.mr && it.tags.includes('SpellBlock')) bonus += 0.6;
    if (needs.antiHeal && it.antiHeal) bonus += 0.9;
    if (needs.tenacity && it.cleanse) bonus += 0.5;
    if (needs.pen && it.tags.includes(myAp > 0.5 ? 'MagicPenetration' : 'ArmorPenetration')) bonus += 0.5;
    // need items must still suit the champion
    const need = bonus > 0 && (fit >= 0.35 || pop >= 0.05);
    scored.push({ id, s: 0.8 * pop + 0.5 * fit + (need ? bonus : 0), need });
    seen.add(it.name);
  }
  scored.sort((a, b) => b.s - a.s);
  return { role: r, base, core, situational: scored.slice(0, 6).map(({ id, need }) => ({ id, need })), needs };
}
