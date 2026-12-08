import {
  SPECIES, STAT_KEYS, TYPES, natureById,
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
  /** Estilo del equipo (balance, Espacio Raro...) y roles que debería tener */
  style?: string;
  roleTarget?: string[];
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

export type {Mega, Species};
