// Descarga las estadísticas de uso de Smogon (combates clasificados de Pokémon Showdown)
// y genera src/data/usage.json con lo necesario para la pestaña Meta, la calculadora
// y las sugerencias.
//
// Uso: npm run fetch-usage
// Busca primero la regulación actual y, si aún no hay datos, la anterior.
import {readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src', 'data', 'usage.json');
const BASE = 'https://www.smogon.com/stats/';
// Por orden de preferencia: regulación actual primero
const FORMATS = (process.env.USAGE_FORMATS ?? 'gen9championsvgc2026regmd,gen9championsvgc2026regmc').split(',');
const CUTOFFS = [1760, 1630, 1500];
// Se guardan todos los Pokémon legales que aparecen (para poder buscar cualquiera en la pestaña Meta)
const MIN_USAGE = 0;

const toID = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
const champions = JSON.parse(readFileSync(join(ROOT, 'src', 'data', 'champions.json'), 'utf8'));

async function get(url) {
  // Tiempo máximo por descarga, para que un servidor lento no bloquee la tarea
  try {
    const res = await fetch(url, {signal: AbortSignal.timeout(90_000)});
    return res.ok ? res : null;
  } catch (e) {
    console.warn(`Sin respuesta de ${url}: ${e.message}`);
    return null;
  }
}

async function listMonths() {
  const res = await get(BASE);
  if (!res) throw new Error('No se pudo abrir ' + BASE);
  const html = await res.text();
  return [...html.matchAll(/href="(\d{4}-\d{2})(?:-DLC\d)?\/"/g)].map((m) => m[1]).sort().reverse();
}

/** Las N entradas con más peso, como porcentaje sobre el total */
function top(obj, total, n, map = (k) => k) {
  return Object.entries(obj ?? {})
    .filter(([k]) => k && k !== 'nothing' && k !== '')
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, v]) => [map(k), Math.round((v / total) * 1000) / 10]);
}

async function findStats() {
  const months = (await listMonths()).slice(0, 3);
  for (const format of FORMATS) {
    for (const month of months) {
      for (const cutoff of CUTOFFS) {
        const url = `${BASE}${month}/chaos/${format}-${cutoff}.json`;
        const res = await get(url);
        if (res) {
          try {
            return {format, month, cutoff, url, json: await res.json()};
          } catch (e) {
            console.warn(`Descarga incompleta de ${url}: ${e.message}`);
          }
        }
      }
    }
  }
  return null;
}

const found = await findStats();
if (!found) {
  console.error('No hay estadísticas de Champions VGC disponibles.');
  process.exit(1);
}
const {format, month, cutoff, url, json} = found;
console.log(`Usando ${url}`);

// Las megas pueden venir con su propio nombre (p. ej. "Charizard-Mega-Y"): se suman a su forma base
const megaToBase = {};
for (const s of Object.values(champions.species)) for (const m of s.megas) megaToBase[m.id] = s.id;
const addInto = (a = {}, b = {}) => { for (const [k, v] of Object.entries(b)) a[k] = (a[k] ?? 0) + v; return a; };
const merged = {};
let megaEntries = 0;
for (const [name, d] of Object.entries(json.data)) {
  let id = toID(name);
  if (megaToBase[id]) { id = megaToBase[id]; megaEntries++; }
  if (!champions.species[id]) continue; // no legal en la regulación actual
  const m = merged[id] ??= {usage: 0, Abilities: {}, Items: {}, Moves: {}, Spreads: {}, Teammates: {}};
  m.usage += d.usage;
  for (const k of ['Abilities', 'Items', 'Moves', 'Spreads', 'Teammates']) addInto(m[k], d[k]);
}
if (megaEntries) console.log(`${megaEntries} entradas de megas sumadas a su forma base`);
// Compañeros: también por forma base
for (const m of Object.values(merged)) {
  const t = {};
  for (const [k, v] of Object.entries(m.Teammates)) { const id = megaToBase[toID(k)] ?? toID(k); t[id] = (t[id] ?? 0) + v; }
  m.Teammates = t;
}

const pokemon = [];
for (const [id, d] of Object.entries(merged)) {
  const total = Object.values(d.Abilities ?? {}).reduce((a, b) => a + b, 0) || 1;
  pokemon.push({
    id,
    usage: Math.round(d.usage * 10000) / 100,
    abilities: top(d.Abilities, total, 3),
    items: top(d.Items, total, 6),
    moves: top(d.Moves, total, 10),
    // "Jolly:2/32/0/0/0/32" → naturaleza y puntos
    spreads: top(d.Spreads, total, 5).map(([s, pct]) => {
      const [nature, sp] = s.split(':');
      return {nature: toID(nature), sp: sp.split('/').map(Number), pct};
    }),
    teammates: top(d.Teammates, total, 10).filter(([t]) => champions.species[t] && t !== id),
  });
}
pokemon.sort((a, b) => b.usage - a.usage);

const usage = {
  available: true,
  fetchedAt: new Date().toISOString().slice(0, 10),
  source: 'Smogon / Pokémon Showdown',
  url,
  format,
  month,
  cutoff,
  battles: json.info['number of battles'],
  pokemon: pokemon.filter((p) => p.usage > MIN_USAGE),
};
writeFileSync(OUT, JSON.stringify(usage));
console.log(`OK: ${usage.pokemon.length} Pokémon de ${format} (${month}, ${cutoff}+), ${usage.battles} combates`);
