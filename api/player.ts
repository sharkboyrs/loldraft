// Riot API proxy. The key lives only in the RIOT_API_KEY env variable on the server.
// GET /api/player?riotId=Name%23TAG  ->  { mastery: {champId: points}, recent: {champId: games} }
import settings from '../config/settings.json';

const cache = new Map<string, { at: number; body: string }>();
const TTL = 10 * 60 * 1000;

async function riot(url: string, key: string, tries = 3): Promise<any> {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(url, { headers: { 'X-Riot-Token': key } });
    if (r.status === 429) {
      const wait = Math.min(10, Number(r.headers.get('Retry-After') || 2));
      await new Promise((s) => setTimeout(s, wait * 1000));
      continue;
    }
    if (!r.ok) throw Object.assign(new Error(`riot ${r.status}`), { status: r.status });
    return r.json();
  }
  throw Object.assign(new Error('riot rate limited'), { status: 429 });
}

const json = (body: unknown, status = 200, cacheable = false) =>
  new Response(typeof body === 'string' ? body : JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': cacheable ? 's-maxage=600, stale-while-revalidate=3600' : 'no-store',
    },
  });

export async function GET(request: Request): Promise<Response> {
  const key = process.env.RIOT_API_KEY;
  if (!key) return json({ error: 'RIOT_API_KEY missing' }, 500);
  const riotId = new URL(request.url).searchParams.get('riotId') || settings.riotId;
  const [name, tag] = riotId.split('#');
  if (!name || !tag) return json({ error: 'bad riotId' }, 400);

  const ck = riotId.toLowerCase();
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < TTL) return json(hit.body, 200, true);

  try {
    const R = `https://${settings.regional}.api.riotgames.com`;
    const P = `https://${settings.platform}.api.riotgames.com`;
    const acc = await riot(`${R}/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(name)}/${encodeURIComponent(tag)}`, key);
    const masteryList: { championId: number; championPoints: number }[] =
      await riot(`${P}/lol/champion-mastery/v4/champion-masteries/by-puuid/${acc.puuid}`, key);
    const mastery: Record<number, number> = {};
    for (const m of masteryList) mastery[m.championId] = m.championPoints;

    const recent: Record<number, number> = {};
    try {
      const ids: string[] = await riot(`${R}/lol/match/v5/matches/by-puuid/${acc.puuid}/ids?queue=420&count=${settings.recentMatches}`, key);
      for (let i = 0; i < ids.length; i += 5) {
        const batch = await Promise.all(ids.slice(i, i + 5).map((id) => riot(`${R}/lol/match/v5/matches/${id}`, key).catch(() => null)));
        for (const m of batch) {
          const p = m?.info?.participants?.find((x: any) => x.puuid === acc.puuid);
          if (p) recent[p.championId] = (recent[p.championId] || 0) + 1;
        }
      }
    } catch { /* recent matches are optional */ }

    const body = JSON.stringify({ mastery, recent });
    cache.set(ck, { at: Date.now(), body });
    return json(body, 200, true);
  } catch (e: any) {
    const status = e.status === 404 ? 404 : e.status === 401 || e.status === 403 ? 502 : 500;
    return json({ error: e.message }, status);
  }
}
