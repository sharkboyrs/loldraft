// Pulls static data (Data Dragon), champion attributes (Meraki) and Gold-elo stats (u.gg)
// into public/data/*.json. If any source fails, existing snapshot files are kept untouched.
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'public/data');
const settings = JSON.parse(await fs.readFile(path.join(ROOT, 'config/settings.json'), 'utf8'));

const UA = { 'User-Agent': 'Mozilla/5.0 (loldraft personal snapshot, 1x/day)' };
const RANKS = { challenger: 1, master: 2, diamond: 3, platinum: 4, gold: 5, silver: 6, bronze: 7, overall: 8, platinum_plus: 10, diamond_plus: 11, iron: 12, emerald: 16, emerald_plus: 17 };
const REGIONS = { na: 1, euw: 2, kr: 3, eune: 4, br: 5, lan: 6, las: 7, oce: 8, ru: 9, tr: 10, jp: 11, world: 12 };
const ROLES = { 1: 'jungle', 2: 'support', 3: 'adc', 4: 'top', 5: 'mid' };

async function getJSON(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: UA });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return await r.json();
    } catch (e) {
      if (i === tries - 1) throw e;
      await new Promise((s) => setTimeout(s, 1500 * (i + 1)));
    }
  }
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); }
  }));
  return out;
}

async function writeJSON(name, data) {
  const tmp = path.join(OUT, name + '.tmp');
  await fs.writeFile(tmp, JSON.stringify(data));
  await fs.rename(tmp, path.join(OUT, name));
}

// ---------- Data Dragon ----------
const versions = await getJSON('https://ddragon.leagueoflegends.com/api/versions.json');
const ver = versions[0];
const DD = `https://ddragon.leagueoflegends.com/cdn/${ver}`;
const ddChamps = (await getJSON(`${DD}/data/en_US/champion.json`)).data;
const ddItems = (await getJSON(`${DD}/data/en_US/item.json`)).data;
const ddRunes = await getJSON(`${DD}/data/en_US/runesReforged.json`);
const ddSpells = (await getJSON(`${DD}/data/en_US/summoner.json`)).data;
console.log('ddragon', ver, Object.keys(ddChamps).length, 'champs');

// ---------- Meraki ----------
let meraki = {};
try { meraki = await getJSON('https://cdn.merakianalytics.com/riot/lol/resources/latest/en-US/champions.json'); }
catch (e) { console.warn('meraki failed, using DDragon tags only', e.message); }

// ---------- items (slim) ----------
const items = {};
for (const [id, it] of Object.entries(ddItems)) {
  if (!it.maps?.['11'] || it.gold?.purchasable === false || it.requiredChampion || it.requiredAlly) continue;
  const desc = (it.description || '').toLowerCase();
  items[id] = {
    name: it.name,
    gold: it.gold.total,
    tags: it.tags || [],
    stats: it.stats || {},
    into: (it.into || []).length,
    from: (it.from || []).length,
    antiHeal: /grievous|wounds/.test(desc),
    cleanse: desc.includes('remove all crowd control') || desc.includes('quicksilver'),
    boots: (it.tags || []).includes('Boots'),
  };
}

// ---------- runes / spells (slim) ----------
const runes = { styles: {}, perks: {} };
for (const s of ddRunes) {
  runes.styles[s.id] = { name: s.name, icon: s.icon };
  s.slots.forEach((slot, si) => { for (const r of slot.runes) runes.perks[r.id] = { name: r.name, icon: r.icon, style: s.id, slot: si }; });
}
const SHARDS = { 5001: 'Health Scaling', 5002: 'Armor', 5003: 'Magic Resist', 5005: 'Attack Speed', 5007: 'Ability Haste', 5008: 'Adaptive Force', 5010: 'Move Speed', 5011: 'Health', 5013: 'Tenacity' };
const spells = {};
for (const s of Object.values(ddSpells)) spells[s.key] = { name: s.name, img: s.image.full };

// ---------- u.gg stats ----------
const rankId = RANKS[settings.statsRank];
const regionId = REGIONS[settings.statsRegion];
const patches = await getJSON('https://static.bigbrain.gg/assets/lol/riot_patch_update/prod/ugg/patches.json');
const U = (kind, patch, cid) => `https://stats2.u.gg/lol/${settings.uggApiVersion}/${kind}/${patch}/ranked_solo_5x5/${cid}/${settings.uggFileVersion}.json`;

// choose newest patch with enough games (fresh patches have tiny samples)
let uggPatch = null;
for (const p of patches.slice(0, 3)) {
  const probe = await getJSON(U('overview', p, 114));
  const games = probe ? Object.values(probe[regionId]?.[rankId] || {}).reduce((a, r) => a + (r?.[0]?.[6]?.[1] || 0), 0) : 0;
  console.log('probe patch', p, 'fiora games', games);
  if (games > 15000) { uggPatch = p; break; }
}
if (!uggPatch) throw new Error('No u.gg patch with enough data');

const champList = Object.values(ddChamps).map((c) => ({ id: +c.key, slug: c.id, name: c.name }));
const stats = { top: {}, jungle: {}, mid: {}, adc: {}, support: {} };
const builds = {};
let failed = 0;
await pool(champList, 8, async (c) => {
  try {
    const [ov, mu] = await Promise.all([getJSON(U('overview', uggPatch, c.id)), getJSON(U('matchups', uggPatch, c.id))]);
    if (!ov) return;
    const ovr = ov[regionId]?.[rankId] || {};
    const mur = mu?.[regionId]?.[rankId] || {};
    for (const [rid, role] of Object.entries(ROLES)) {
      const o = ovr[rid]?.[0];
      if (!o || !o[6]) continue;
      const [wins, games] = o[6];
      if (games < 30) continue;
      const mlist = (mur[rid]?.[0] || []).filter((m) => m[2] > 0).map((m) => [m[0], m[1], m[2]]);
      stats[role][c.id] = { w: wins, m: games, mu: mlist };
      builds[c.id] ??= {};
      builds[c.id][role] = {
        runes: { primary: o[0][2], sub: o[0][3], perks: o[0][4], shards: (o[8]?.[2] || []).map(Number), m: o[0][0], w: o[0][1] },
        spells: o[1][2],
        start: o[2][2],
        core: o[3][2],
        skills: o[4][2],
        skillPriority: o[4][3],
        options: (o[5] || []).slice(0, 3).map((slot) => slot.map(([id, w, m]) => [id, w, m])),
      };
    }
  } catch (e) { failed++; console.warn('ugg fail', c.name, e.message); }
});
if (failed > champList.length * 0.2) throw new Error(`too many u.gg failures (${failed})`);

// ---------- champion tags ----------
const AD = (st) => (st.FlatPhysicalDamageMod || 0) + (st.PercentAttackSpeedMod || 0) * 60 + (st.FlatCritChanceMod || 0) * 80;
const AP = (st) => (st.FlatMagicDamageMod || 0);
const champions = champList.map((c) => {
  const dd = ddChamps[c.slug];
  const mk = Object.values(meraki).find((m) => m.id === c.id) || null;
  const classes = mk?.roles?.length ? mk.roles : dd.tags.map((t) => t.toUpperCase());
  const ar = mk?.attributeRatings || { damage: 2, toughness: dd.info.defense > 6 ? 3 : dd.info.defense > 3 ? 2 : 1, control: 2, mobility: 2, utility: 2 };
  const has = (...k) => k.some((x) => classes.includes(x));
  // damage type from most-played role's core items, fallback Meraki adaptive type
  let apShare = mk?.adaptiveType === 'MAGIC_DAMAGE' ? 1 : 0;
  const roleBuilds = Object.entries(builds[c.id] || {}).sort((a, b) => (stats[b[0]][c.id]?.m || 0) - (stats[a[0]][c.id]?.m || 0));
  if (roleBuilds.length) {
    let ad = 0, ap = 0;
    for (const it of roleBuilds[0][1].core) { const s = items[it]?.stats || {}; ad += AD(s); ap += AP(s); }
    if (ad + ap > 20) apShare = ap / (ad + ap);
  }
  // healing: count ability effect texts mentioning heals
  let healHits = 0;
  if (mk?.abilities) for (const list of Object.values(mk.abilities)) for (const ab of list) for (const ef of ab.effects || []) {
    const d = (ef.description || '').toLowerCase();
    if (/\bheal(s|ing)?\b|restores? .*health|life ?steal|omnivamp/.test(d)) healHits++;
  }
  const tags = {
    classes,
    apShare: Math.round(apShare * 100) / 100,
    frontline: Math.min(3, ar.toughness + (has('TANK', 'VANGUARD', 'WARDEN') ? 1 : 0) - (has('MARKSMAN', 'ASSASSIN', 'ENCHANTER', 'ARTILLERY') ? 1 : 0)),
    engage: has('VANGUARD') ? 3 : has('DIVER', 'CATCHER') ? 2 : has('JUGGERNAUT', 'ASSASSIN', 'SKIRMISHER') ? 1 : 0,
    cc: ar.control,
    mobility: ar.mobility,
    waveclear: has('ARTILLERY', 'BATTLEMAGE') ? 3 : has('BURST', 'MAGE', 'MARKSMAN') ? 2 : has('ENCHANTER', 'CATCHER', 'WARDEN') ? 0 : 1,
    heal: healHits >= 3 ? 2 : healHits >= 1 ? 1 : 0,
    peel: has('ENCHANTER', 'WARDEN') ? 2 : 0,
    poke: has('ARTILLERY') ? 2 : 0,
    tankShred: has('JUGGERNAUT', 'MARKSMAN', 'BATTLEMAGE') ? 2 : has('SKIRMISHER', 'SPECIALIST') ? 1 : 0,
    squishy: ar.toughness <= 1 ? 1 : 0,
  };
  return { id: c.id, slug: c.slug, name: c.name, img: dd.image.full, tags };
});

await fs.mkdir(OUT, { recursive: true });
await writeJSON('champions.json', champions);
await writeJSON('stats.json', stats);
await writeJSON('builds.json', builds);
await writeJSON('items.json', items);
await writeJSON('runes.json', { ...runes, shards: SHARDS, spells });
await writeJSON('meta.json', { ddragon: ver, uggPatch, rank: settings.statsRank, region: settings.statsRegion, fetchedAt: new Date().toISOString() });
console.log('done', uggPatch, Object.fromEntries(Object.entries(stats).map(([r, s]) => [r, Object.keys(s).length])), 'failed', failed);
