import {
  ABILITIES, ITEMS, MOVES, SPECIES, STAT_KEYS, TYPES, natureById,
  type Mega, type Species, type SpeciesBase, type StatKey, type Stats,
} from './data';

export const SP_TOTAL = 66;
export const SP_MAX = 32;

export interface PokemonSet {
  species: string | null;
  item: string | null;
  ability: string | null;
  moves: (string | null)[];
  nature: string;
  sp: Stats;
}

export interface Team {
  id: string;
  name: string;
  members: PokemonSet[];
  notes: string;
  updatedAt: number;
}

export const emptySP = (): Stats => ({hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0});

export const emptySet = (): PokemonSet => ({
  species: null, item: null, ability: null, moves: [null, null, null, null], nature: 'serious', sp: emptySP(),
});

export const newTeam = (name = 'Nuevo equipo'): Team => ({
  id: crypto.randomUUID(),
  name,
  members: Array.from({length: 6}, emptySet),
  notes: '',
  updatedAt: Date.now(),
});

export function setForSpecies(species: Species): PokemonSet {
  return {...emptySet(), species: species.id, ability: species.abilities[0] ?? null};
}

export const spUsed = (sp: Stats) => STAT_KEYS.reduce((n, k) => n + (sp[k] || 0), 0);

/** Fórmula de Champions (nivel 50, IVs a 31): PS = base + 75 + SP; resto = (base + 20 + SP) × naturaleza */
export function calcStat(stat: StatKey, base: number, sp: number, natureId: string): number {
  if (stat === 'hp') return base === 1 ? 1 : base + sp + 75;
  const n = natureById(natureId);
  let v = base + sp + 20;
  if (n.plus === stat && n.minus !== stat) v = Math.floor((v * 110) / 100);
  else if (n.minus === stat && n.plus !== stat) v = Math.floor((v * 90) / 100);
  return v;
}

export function calcStats(form: SpeciesBase, set: PokemonSet): Stats {
  const out = {} as Stats;
  for (const k of STAT_KEYS) out[k] = calcStat(k, form.baseStats[k], set.sp[k], set.nature);
  return out;
}

/** La mega que activa el objeto que lleva, si lo hay */
export function megaFor(set: PokemonSet): Mega | null {
  if (!set.species || !set.item) return null;
  return SPECIES[set.species]?.megas.find((m) => m.item === set.item) ?? null;
}

/** Forma en combate: la mega si lleva su piedra y se pide, si no la normal */
export function battleForm(set: PokemonSet, useMega: boolean): {form: SpeciesBase; ability: string | null; isMega: boolean} | null {
  if (!set.species) return null;
  const base = SPECIES[set.species];
  if (!base) return null;
  const mega = useMega ? megaFor(set) : null;
  if (mega) return {form: mega, ability: mega.abilities[0] ?? null, isMega: true};
  return {form: base, ability: set.ability, isMega: false};
}

// ---------- Debilidades ----------

/** Modificadores de habilidad sobre el tipo atacante */
const ABILITY_TYPE_MODS: Record<string, Record<string, number>> = {
  levitate: {Ground: 0},
  eartheater: {Ground: 0},
  flashfire: {Fire: 0},
  wellbakedbody: {Fire: 0},
  waterabsorb: {Water: 0},
  stormdrain: {Water: 0},
  dryskin: {Water: 0, Fire: 1.25},
  voltabsorb: {Electric: 0},
  lightningrod: {Electric: 0},
  motordrive: {Electric: 0},
  sapsipper: {Grass: 0},
  thickfat: {Fire: 0.5, Ice: 0.5},
  heatproof: {Fire: 0.5},
  waterbubble: {Fire: 0.5},
  purifyingsalt: {Ghost: 0.5},
  fluffy: {Fire: 2},
};
/** Habilidades que reducen el daño supereficaz */
const SE_REDUCERS = new Set(['filter', 'solidrock', 'prismarmor']);

export function effectiveness(attackType: string, defTypes: string[], ability: string | null): number {
  let m = 1;
  for (const t of defTypes) {
    const code = TYPES[t]?.damageTaken[attackType] ?? 0;
    m *= code === 1 ? 2 : code === 2 ? 0.5 : code === 3 ? 0 : 1;
  }
  const mod = ability ? ABILITY_TYPE_MODS[ability]?.[attackType] : undefined;
  if (mod !== undefined) m *= mod;
  if (ability && SE_REDUCERS.has(ability) && m > 1) m *= 0.75;
  return m;
}

// ---------- Resumen del equipo (método de 5 pasos) ----------

const SPEED_CONTROL = ['tailwind', 'trickroom', 'icywind', 'electroweb', 'thunderwave', 'scaryface', 'bulldoze', 'rocktomb', 'stringshot', 'glare', 'nuzzle', 'lowsweep'];
const ANTI_TR = ['taunt', 'imprison', 'trickroom', 'encore'];
const ANTI_PRIORITY_ABILITIES = ['psychicsurge', 'armortail', 'queenlymajesty', 'dazzling'];
const ANTI_PRIORITY_MOVES = ['quickguard'];
const REDIRECTION = ['followme', 'ragepowder'];
const WEATHER_ABILITIES: Record<string, string> = {
  drought: 'Sol', drizzle: 'Lluvia', sandstream: 'Arena', snowwarning: 'Nieve', megasol: 'Sol',
};
const WEATHER_MOVES: Record<string, string> = {
  sunnyday: 'Sol', raindance: 'Lluvia', sandstorm: 'Arena', snowscape: 'Nieve',
};

export interface Check {
  label: string;
  ok: boolean | null; // null = informativo
  detail: string;
}

const nameOf = (set: PokemonSet) => (set.species ? SPECIES[set.species]?.nameEs : '') ?? '';

export function teamChecks(team: Team): Check[] {
  const members = team.members.filter((m) => m.species);
  const withMove = (ids: string[]) =>
    members.filter((m) => m.moves.some((mv) => mv && ids.includes(mv)));
  const withAbility = (ids: string[]) =>
    members.filter((m) => {
      const mega = megaFor(m);
      return (m.ability && ids.includes(m.ability)) || (mega && mega.abilities.some((a) => ids.includes(a)));
    });
  const list = (ms: PokemonSet[]) => ms.map(nameOf).join(', ');
  const checks: Check[] = [];

  const megas = members.filter((m) => megaFor(m));
  checks.push({
    label: 'Megas',
    ok: megas.length > 0 ? true : null,
    detail: megas.length === 0
      ? 'Ninguna mega en el equipo.'
      : `${megas.length}: ${list(megas)}${megas.length > 1 ? ' (en combate solo puedes megaevolucionar a uno)' : ''}`,
  });

  const items = members.map((m) => m.item).filter(Boolean) as string[];
  const dup = [...new Set(items.filter((it, i) => items.indexOf(it) !== i))];
  checks.push({
    label: 'Objetos sin repetir',
    ok: dup.length === 0,
    detail: dup.length === 0 ? 'Correcto.' : `Repetidos: ${dup.map((d) => ITEMS[d]?.nameEs ?? d).join(', ')}`,
  });

  const fakeOut = withMove(['fakeout']);
  checks.push({label: 'Sorpresa', ok: fakeOut.length > 0, detail: fakeOut.length ? list(fakeOut) : 'Nadie lleva Sorpresa.'});

  const intim = withAbility(['intimidate']);
  checks.push({label: 'Intimidación', ok: intim.length > 0, detail: intim.length ? list(intim) : 'Nadie tiene Intimidación.'});

  const speed = withMove(SPEED_CONTROL);
  checks.push({
    label: 'Control de velocidad',
    ok: speed.length > 0,
    detail: speed.length
      ? members.flatMap((m) => m.moves.filter((mv) => mv && SPEED_CONTROL.includes(mv)).map((mv) => `${MOVES[mv!]?.nameEs} (${nameOf(m)})`)).join(', ')
      : 'Sin Viento Afín, Espacio Raro, Viento Hielo...',
  });

  const antiTR = withMove(ANTI_TR);
  checks.push({
    label: 'Respuesta a Espacio Raro',
    ok: antiTR.length > 0,
    detail: antiTR.length
      ? members.flatMap((m) => m.moves.filter((mv) => mv && ANTI_TR.includes(mv)).map((mv) => `${MOVES[mv!]?.nameEs} (${nameOf(m)})`)).join(', ')
      : 'Sin Mofa, Espacio Raro propio, Otra Vez...',
  });

  const antiPrio = [...withAbility(ANTI_PRIORITY_ABILITIES), ...withMove(ANTI_PRIORITY_MOVES)];
  checks.push({
    label: 'Freno a prioridades',
    ok: antiPrio.length > 0 ? true : null,
    detail: antiPrio.length ? list([...new Set(antiPrio)]) : 'Nada que bloquee prioridades (Paso Psíquico, Cola Armadura...). No siempre hace falta.',
  });

  const redir = withMove(REDIRECTION);
  if (redir.length) checks.push({label: 'Redirección', ok: true, detail: list(redir)});

  const weather = new Set<string>();
  members.forEach((m) => {
    const abilities = [m.ability, ...(megaFor(m)?.abilities ?? [])];
    abilities.forEach((a) => a && WEATHER_ABILITIES[a] && weather.add(`${WEATHER_ABILITIES[a]} (${ABILITIES[a]?.nameEs}, ${nameOf(m)})`));
    m.moves.forEach((mv) => mv && WEATHER_MOVES[mv] && weather.add(`${WEATHER_MOVES[mv]} (${MOVES[mv]?.nameEs}, ${nameOf(m)})`));
  });
  checks.push({label: 'Clima', ok: null, detail: weather.size ? [...weather].join(', ') : 'El equipo no pone clima.'});

  const incomplete = members.filter((m) => m.moves.filter(Boolean).length < 4 || !m.item);
  if (members.length < 6 || incomplete.length) {
    checks.push({
      label: 'Equipo completo',
      ok: false,
      detail: [
        members.length < 6 ? `${members.length}/6 Pokémon` : '',
        incomplete.length ? `Faltan objetos o movimientos: ${list(incomplete)}` : '',
      ].filter(Boolean).join('. '),
    });
  }
  return checks;
}

export type {Mega, Species};
