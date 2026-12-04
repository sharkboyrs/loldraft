import type { Data, Player } from './types';

export async function loadData(): Promise<Data> {
  const get = (n: string) => fetch(`/data/${n}.json`).then((r) => { if (!r.ok) throw new Error(n); return r.json(); });
  const [champions, stats, builds, items, runes, meta] = await Promise.all(
    ['champions', 'stats', 'builds', 'items', 'runes', 'meta'].map(get),
  );
  champions.sort((a: any, b: any) => a.name.localeCompare(b.name));
  return { champions, byId: new Map(champions.map((c: any) => [c.id, c])), stats, builds, items, runes, meta };
}

// Fetches mastery via the serverless proxy; falls back to the last good result in localStorage.
export async function loadPlayer(riotId: string): Promise<Player | null> {
  const k = 'player:' + riotId.toLowerCase();
  try {
    const r = await fetch(`/api/player?riotId=${encodeURIComponent(riotId)}`);
    if (!r.ok) throw new Error(String(r.status));
    const p = await r.json();
    localStorage.setItem(k, JSON.stringify(p));
    return p;
  } catch {
    const cached = localStorage.getItem(k);
    return cached ? JSON.parse(cached) : null;
  }
}

export const img = {
  champ: (ver: string, file: string) => `https://ddragon.leagueoflegends.com/cdn/${ver}/img/champion/${file}`,
  item: (ver: string, id: number) => `https://ddragon.leagueoflegends.com/cdn/${ver}/img/item/${id}.png`,
  spell: (ver: string, file: string) => `https://ddragon.leagueoflegends.com/cdn/${ver}/img/spell/${file}`,
  rune: (icon: string) => `https://ddragon.leagueoflegends.com/cdn/img/${icon}`,
  shard: (id: number) => `https://raw.communitydragon.org/latest/game/assets/perks/statmods/${SHARD_FILES[id] || 'statmodsadaptiveforceicon.png'}`,
};

const SHARD_FILES: Record<number, string> = {
  5001: 'statmodshealthscalingicon.png', 5002: 'statmodsarmoricon.png', 5003: 'statmodsmagicresicon.magicresist_fix.png',
  5005: 'statmodsattackspeedicon.png', 5007: 'statmodscdrscalingicon.png', 5008: 'statmodsadaptiveforceicon.png',
  5010: 'statmodsmovementspeedicon.png', 5011: 'statmodshealthplusicon.png', 5013: 'statmodstenacityicon.png',
};
