// Genera src/data/champions.json con los datos de Pokémon Champions.
// Fuentes: @pkmn/dex + @pkmn/mods/champions (datos de Pokémon Showdown),
// @smogon/calc (lista de objetos de Champions) y PokéAPI (nombres en español).
//
// Uso: npm run build-data
import {Dex} from '@pkmn/dex';
import {Generations} from '@smogon/calc';
import {existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.cache');
const OUT = join(ROOT, 'src', 'data', 'champions.json');
const POKEAPI = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/';
const ES = '7';

const toID = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');

// ---------- CSV de PokéAPI (con caché local) ----------
async function csv(name) {
  mkdirSync(CACHE, {recursive: true});
  const file = join(CACHE, `${name}.csv`);
  if (!existsSync(file)) {
    const res = await fetch(POKEAPI + `${name}.csv`);
    if (!res.ok) throw new Error(`No se pudo descargar ${name}.csv`);
    writeFileSync(file, await res.text());
  }
  // Parser CSV que admite comillas y saltos de línea dentro de los campos
  const text = readFileSync(file, 'utf8');
  const rows = [];
  let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') q = false;
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const [cols, ...data] = rows;
  return data.map((vals) => Object.fromEntries(cols.map((c, i) => [c, vals[i]])));
}

async function spanishByIdentifier(table, namesTable, idCol) {
  const ids = new Map((await csv(table)).map((r) => [r.id, toID(r.identifier)]));
  const out = {};
  for (const r of await csv(namesTable)) {
    if (r.local_language_id === ES && ids.has(r[idCol])) out[ids.get(r[idCol])] = r.name;
  }
  return out;
}

const esMoves = await spanishByIdentifier('moves', 'move_names', 'move_id');
const esItems = await spanishByIdentifier('items', 'item_names', 'item_id');
const esAbilities = await spanishByIdentifier('abilities', 'ability_names', 'ability_id');
const esNatures = await spanishByIdentifier('natures', 'nature_names', 'nature_id');
const esTypes = await spanishByIdentifier('types', 'type_names', 'type_id');
/** Descripción en español más reciente (de los juegos principales) */
async function spanishFlavor(table, flavorTable, idCol) {
  const ids = new Map((await csv(table)).map((r) => [r.id, toID(r.identifier)]));
  const best = {};
  for (const r of await csv(flavorTable)) {
    if (r.language_id !== ES || !ids.has(r[idCol])) continue;
    const id = ids.get(r[idCol]);
    const vg = Number(r.version_group_id);
    if (!best[id] || vg > best[id].vg) best[id] = {vg, text: r.flavor_text.replace(/\s+/g, ' ').trim()};
  }
  return Object.fromEntries(Object.entries(best).map(([k, v]) => [k, v.text]));
}
const esMoveDesc = await spanishFlavor('moves', 'move_flavor_text', 'move_id');
const esAbilityDesc = await spanishFlavor('abilities', 'ability_flavor_text', 'ability_id');
const esItemDesc = await spanishFlavor('items', 'item_flavor_text', 'item_id');

const esSpecies = {};
for (const r of await csv('pokemon_species_names')) {
  if (r.local_language_id === ES) esSpecies[r.pokemon_species_id] = r.name;
}

// ---------- Datos de Champions ----------
const dex = Dex.mod('champions', await import('@pkmn/mods/champions'));
const FLAT_RULES_BANS = ['Mythical', 'Restricted Legendary'];

const isLegal = (s) =>
  s.exists && !s.isNonstandard && s.tier !== 'Illegal' &&
  !s.tags.some((t) => FLAT_RULES_BANS.includes(t));

const allLegal = dex.species.all().filter(isLegal);
const cosmetic = new Set(allLegal.flatMap((s) => s.cosmeticFormes || []));

// Formas elegibles en el equipo (sin megas ni formas de combate ni cosméticas)
const selectable = allLegal.filter((s) => !s.battleOnly && !s.isMega && !cosmetic.has(s.name));

const statKeys = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];

/**
 * Movimientos que aprende en Champions: su propia lista.
 * Las formas sin lista propia (Tatsugiri Droopy, Maushold Four...) usan la de su forma base.
 * Las preevoluciones NO se suman: en Champions cada Pokémon tiene su lista cerrada y
 * sumarlas colaba movimientos de juegos antiguos.
 */
async function learnsetFor(species) {
  let s = species;
  for (let i = 0; i < 3 && s?.exists; i++) {
    const ls = await dex.learnsets.get(s.id);
    if (ls?.learnset) {
      return Object.keys(ls.learnset).filter((m) => {
        const mv = dex.moves.get(m);
        return mv.exists && !mv.isNonstandard;
      }).sort();
    }
    s = dex.species.get(s.changesFrom || s.baseSpecies);
  }
  return [];
}

const species = {};
const usedMoves = new Set();
const usedAbilities = new Set();

function speciesEntry(s) {
  const formeEs = esSpecies[s.num] ?? s.baseSpecies;
  const abilities = Object.values(s.abilities).filter(Boolean).map(toID);
  abilities.forEach((a) => usedAbilities.add(a));
  return {
    id: s.id,
    name: s.name,
    nameEs: s.forme ? `${formeEs} (${s.forme})` : formeEs,
    num: s.num,
    types: s.types,
    baseStats: Object.fromEntries(statKeys.map((k) => [k, s.baseStats[k]])),
    abilities,
    weightkg: s.weightkg,
  };
}

for (const s of selectable) {
  const entry = speciesEntry(s);
  entry.moves = await learnsetFor(s);
  // Formas que cambian solas en combate y con las que realmente pelea (Palafin → Heroica)
  const combatForm = allLegal.find((f) => f.battleOnly && toID(f.battleOnly) === s.id && f.requiredAbility && toID(f.requiredAbility) === 'zerotohero');
  if (combatForm) entry.combatStats = Object.fromEntries(statKeys.map((k) => [k, combatForm.baseStats[k]]));
  entry.moves.forEach((m) => usedMoves.add(m));
  // Megaevoluciones disponibles para esta especie
  entry.megas = allLegal
    .filter((m) => m.isMega && toID(m.changesFrom || m.baseSpecies) === s.id && m.requiredItem)
    .map((m) => ({...speciesEntry(m), item: toID(m.requiredItem)}));
  species[s.id] = entry;
}

// Objetos legales en Champions según el simulador de Showdown (regulación actual).
// La lista de @smogon/calc va por detrás (le faltaban Heatranita, Cinta Elegida...).
const items = {};
const calcItems = new Set([...Generations.get(0).items].map((i) => toID(i.name)));
const legalItems = dex.items.all().filter((i) => i.exists && !i.isNonstandard);
const onlyInSim = legalItems.filter((i) => !calcItems.has(i.id)).map((i) => i.name);
if (onlyInSim.length) console.log(`Objetos que @smogon/calc aún no tiene: ${onlyInSim.join(', ')}`);
for (const d of legalItems) {
  items[d.id] = {
    id: d.id,
    name: d.name,
    nameEs: esItems[d.id] ?? d.name,
    desc: esItemDesc[d.id] ?? (d.shortDesc || d.desc || ''),
    descEn: d.shortDesc || d.desc || '',
    megaStone: d.megaStone ? Object.values(d.megaStone)[0] ?? null : null,
  };
}

// Etiquetas automáticas de cada movimiento, a partir de sus datos
const hasNeg = (boosts) => !!boosts && Object.values(boosts).some((v) => v < 0);
const hasPos = (boosts) => !!boosts && Object.values(boosts).some((v) => v > 0);
const sure = (m) => [m.secondary, ...(m.secondaries || [])].filter((x) => x && x.chance === 100);
function moveTags(m) {
  const tags = [];
  const attack = m.category !== 'Status';
  const foeTarget = !['self', 'allySide', 'adjacentAlly', 'adjacentAllyOrSelf', 'allies'].includes(m.target);
  if ((m.priority > 0 && attack) || m.id === 'grassyglide') tags.push('priority');
  if (attack && ['allAdjacentFoes', 'allAdjacent'].includes(m.target)) tags.push('spread');
  if (m.stallingMove || ['wideguard', 'quickguard', 'matblock', 'craftyshield'].includes(m.id)) tags.push('protect');
  if (m.selfSwitch && m.selfSwitch !== 'copyvolatile' && m.selfSwitch !== 'shedtail') tags.push('pivot');
  const speedDrop = (foeTarget && (m.boosts?.spe ?? 0) < 0) || sure(m).some((x) => (x.boosts?.spe ?? 0) < 0);
  const para = m.status === 'par' || sure(m).some((x) => x.status === 'par');
  if (m.sideCondition === 'tailwind' || m.pseudoWeather === 'trickroom' || speedDrop || para || m.id === 'stickyweb') tags.push('speedcontrol');
  if ((foeTarget && hasNeg(m.boosts)) || sure(m).some((x) => hasNeg(x.boosts)) || ['partingshot', 'nobleroar', 'tickle'].includes(m.id)) tags.push('statdrop');
  if ((m.target === 'self' || m.target === 'adjacentAllyOrSelf') && hasPos(m.boosts)) tags.push('setup');
  if (sure(m).some((x) => hasPos(x.self?.boosts)) || hasPos(m.self?.boosts) && m.category !== 'Status') tags.push('setup');
  if (m.flags?.heal || m.heal || ['wish', 'lifedew', 'junglehealing'].includes(m.id)) tags.push('heal');
  if (m.weather) tags.push('weather');
  if (m.terrain) tags.push('terrain');
  if (['reflect', 'lightscreen', 'auroraveil'].includes(m.sideCondition)) tags.push('screens');
  if (m.status || m.id === 'yawn') tags.push('status');
  if (['followme', 'ragepowder', 'spotlight'].includes(m.id)) tags.push('redirect');
  return [...new Set(tags)];
}

const moves = {};
for (const id of [...usedMoves].sort()) {
  const m = dex.moves.get(id);
  moves[id] = {
    id,
    name: m.name,
    nameEs: esMoves[id] ?? m.name,
    type: m.type,
    category: m.category,
    basePower: m.basePower,
    accuracy: m.accuracy === true ? null : m.accuracy,
    priority: m.priority,
    target: m.target,
    pp: Math.min(m.pp, 20),
    tags: moveTags(m),
    desc: esMoveDesc[id] ?? (m.shortDesc || m.desc || ''),
    descEn: m.shortDesc || m.desc || '',
  };
}

const abilities = {};
for (const id of [...usedAbilities].sort()) {
  const a = dex.abilities.get(id);
  abilities[id] = {id, name: a.name, nameEs: esAbilities[id] ?? a.name, desc: esAbilityDesc[id] ?? (a.shortDesc || a.desc || ''), descEn: a.shortDesc || a.desc || ''};
}

const natures = dex.natures.all().map((n) => ({
  id: n.id, name: n.name, nameEs: esNatures[n.id] ?? n.name, plus: n.plus ?? null, minus: n.minus ?? null,
}));

const types = {};
for (const t of dex.types.all()) {
  if (t.isNonstandard || t.name === 'Stellar' || t.name === '???') continue;
  // damageTaken: 0 normal, 1 débil, 2 resiste, 3 inmune
  types[t.name] = {nameEs: esTypes[t.id] ?? t.name, damageTaken: Object.fromEntries(
    Object.entries(t.damageTaken).filter(([k]) => /^[A-Z]/.test(k) && k !== 'Stellar'),
  )};
}

// Pokémon nuevos en esta regulación: estaban prohibidos en la anterior (Reg M-C).
// Sirve para avisar de que aún no tienen estadísticas de uso.
const mods = await import('@pkmn/mods/champions');
const prevFormat = Object.values(mods.Formats).find((f) => f.name === '[Gen 9 Champions] VGC 2026 Reg M-C');
const prevBans = new Set((prevFormat?.banlist ?? []).map(toID));
// Incluye sus formas (p. ej. Tatsugiri Droopy/Stretchy)
const newInRegulation = Object.keys(species).filter((id) => prevBans.has(id) || prevBans.has(toID(dex.species.get(id).baseSpecies)));
console.log(`Nuevos respecto a la Reg M-C: ${newInRegulation.length}`);

const data = {
  generatedAt: new Date().toISOString().slice(0, 10),
  regulation: 'VGC 2026 Reg M-D',
  newInRegulation,
  species, items, moves, abilities, natures, types,
};
writeFileSync(OUT, JSON.stringify(data));
console.log(`OK: ${Object.keys(species).length} Pokémon, ${Object.values(species).reduce((n, s) => n + s.megas.length, 0)} megas, ` +
  `${Object.keys(moves).length} movimientos, ${Object.keys(items).length} objetos, ${Object.keys(abilities).length} habilidades`);
