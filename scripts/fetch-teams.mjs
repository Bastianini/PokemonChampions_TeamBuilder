// Descarga equipos de torneos de Pokémon Champions publicados en Limitless
// (https://play.limitlesstcg.com, API pública) y genera src/data/teams.json.
// Se guardan solo los equipos que quedaron arriba (top 8 o mejor cuarto del torneo).
//
// Uso: npm run fetch-teams
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src', 'data', 'teams.json');
const API = 'https://play.limitlesstcg.com/api';

// Regulación actual y fecha de inicio. Limitless a veces etiqueta torneos nuevos con la
// regulación anterior, así que se decide por la fecha.
const CURRENT_REG = 'M-D';
const CURRENT_START = '2026-12-02';
const PREVIOUS_REG = 'M-C';
const FORMATS = ['M-D', 'M-C'];
const DAYS_BACK = 45;
// Torneos de la regulación actual: desde 16 jugadores. De la anterior (solo para completar
// estadísticas mientras haya pocos de la actual): desde 32.
const MIN_PLAYERS = 16;
const MIN_PLAYERS_PREVIOUS = 32;
const CONCURRENCY = 4;

const toID = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const champions = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'champions.json'), 'utf8'));

// Nombres de Limitless → ids de la app (las megas van a su forma base)
const megaToBase = {};
for (const s of Object.values(champions.species)) for (const m of s.megas) megaToBase[m.id] = s.id;
function speciesId(name) {
  const id = toID(name);
  if (champions.species[id]) return id;
  if (megaToBase[id]) return megaToBase[id];
  // "Ninetales-Alola" → ninetalesalola ya cubierto; algunas formas vienen sin guion
  const alt = Object.values(champions.species).find((s) => toID(s.name) === id);
  return alt?.id ?? null;
}

async function api(path) {
  for (let attempt = 0; attempt < 3; attempt++) {
    let res;
    try {
      res = await fetch(API + path, {headers: {Accept: 'application/json'}, signal: AbortSignal.timeout(30_000)});
    } catch (e) {
      console.warn(`Sin respuesta de ${path}: ${e.message}`);
      await sleep(2000);
      continue;
    }
    if (res.ok) return res.json();
    if (res.status === 429) { await sleep(5000); continue; }
    throw new Error(`${res.status} en ${path}`);
  }
  throw new Error(`Demasiados intentos en ${path}`);
}

const since = new Date(Date.now() - DAYS_BACK * 864e5).toISOString().slice(0, 10);
const tournaments = [];
for (const format of FORMATS) {
  for (let page = 1; page <= 20; page++) {
    const list = await api(`/tournaments?game=VGC&format=${format}&limit=100&page=${page}`);
    if (!Array.isArray(list) || list.length === 0) break;
    tournaments.push(...list.filter((t) => {
      const day = t.date.slice(0, 10);
      const min = day >= CURRENT_START ? MIN_PLAYERS : MIN_PLAYERS_PREVIOUS;
      return t.players >= min && day >= since;
    }));
    if (list.some((t) => t.date.slice(0, 10) < since)) break;
    await sleep(300);
  }
}
console.log(`${tournaments.length} torneos de ${MIN_PLAYERS}+ jugadores desde ${since}`);

const teams = [];
let skipped = 0;
async function processTournament(t) {
  let standings;
  try {
    standings = await api(`/tournaments/${t.id}/standings`);
  } catch (e) {
    console.warn(`Saltado ${t.name}: ${e.message}`);
    return;
  }
  const cut = Math.max(8, Math.ceil(t.players / 4));
  const reg = t.date.slice(0, 10) >= CURRENT_START ? CURRENT_REG : PREVIOUS_REG;
  for (const s of standings) {
    if (!s.placing || s.placing > cut || !Array.isArray(s.decklist) || s.decklist.length < 4) continue;
    const members = s.decklist.map((p) => ({
      s: speciesId(p.name ?? p.id),
      i: toID(p.item) || null,
      a: toID(p.ability) || null,
      mv: (p.attacks ?? []).map(toID).filter(Boolean),
      n: toID(p.nature) || null,
    }));
    // Equipos con algún Pokémon que no es legal en la regulación actual: se descartan
    if (members.some((m) => !m.s)) { skipped++; continue; }
    const r = s.record ?? {};
    teams.push({
      t: t.name, id: t.id, d: t.date.slice(0, 10), p: t.players, r: reg,
      pl: s.placing, rec: `${r.wins ?? 0}-${r.losses ?? 0}-${r.ties ?? 0}`, player: s.name,
      m: members,
    });
  }
}

// Descargas en paralelo (de CONCURRENCY en CONCURRENCY), los más recientes primero
tournaments.sort((a, b) => b.date.localeCompare(a.date));
const started = Date.now();
for (let i = 0; i < tournaments.length; i += CONCURRENCY) {
  await Promise.all(tournaments.slice(i, i + CONCURRENCY).map(processTournament));
  await sleep(250);
  // Por si la API va lenta: no pasar de 7 minutos
  if (Date.now() - started > 7 * 60_000) {
    console.warn(`Tiempo agotado: procesados ${i + CONCURRENCY} de ${tournaments.length} torneos`);
    break;
  }
}
teams.sort((a, b) => b.d.localeCompare(a.d) || a.pl - b.pl);

const count = (reg) => teams.filter((x) => x.r === reg).length;
const out = {
  generatedAt: new Date().toISOString().slice(0, 10),
  source: 'Limitless (play.limitlesstcg.com)',
  currentReg: CURRENT_REG,
  counts: {[CURRENT_REG]: count(CURRENT_REG), [PREVIOUS_REG]: count(PREVIOUS_REG)},
  tournaments: tournaments.length,
  teams,
};
writeFileSync(OUT, JSON.stringify(out));
console.log(`OK: ${teams.length} equipos (${out.counts[CURRENT_REG]} de ${CURRENT_REG}, ${out.counts[PREVIOUS_REG]} de ${PREVIOUS_REG}); ${skipped} descartados por Pokémon no legales`);
