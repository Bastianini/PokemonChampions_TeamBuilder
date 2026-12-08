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
  const res = await fetch(url);
  return res.ok ? res : null;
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
        if (res) return {format, month, cutoff, url, json: await res.json()};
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

const pokemon = [];
for (const [name, d] of Object.entries(json.data)) {
  const id = toID(name);
  if (!champions.species[id]) continue; // no legal en la regulación actual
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
    teammates: top(d.Teammates, total, 10, toID).filter(([t]) => champions.species[t]),
  });
}
pokemon.sort((a, b) => b.usage - a.usage);

const usage = {
  available: true,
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
