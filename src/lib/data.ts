import raw from '../data/champions.json';

export type StatKey = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';
export type Stats = Record<StatKey, number>;
export const STAT_KEYS: StatKey[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
export const STAT_LABELS: Record<StatKey, string> = {
  hp: 'PS', atk: 'Ataque', def: 'Defensa', spa: 'At. Esp.', spd: 'Def. Esp.', spe: 'Velocidad',
};
export const STAT_SHORT: Record<StatKey, string> = {
  hp: 'PS', atk: 'Atq', def: 'Def', spa: 'AtE', spd: 'DfE', spe: 'Vel',
};
/** Nombres que usa Showdown en la línea "EVs:" */
export const STAT_SHOWDOWN: Record<StatKey, string> = {
  hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe',
};

export interface SpeciesBase {
  id: string;
  name: string;
  nameEs: string;
  num: number;
  types: string[];
  baseStats: Stats;
  abilities: string[];
  weightkg: number;
}
export interface Mega extends SpeciesBase {
  item: string;
}
export interface Species extends SpeciesBase {
  moves: string[];
  megas: Mega[];
  /** Stats de la forma con la que pelea si cambia sola en combate (Palafin Heroica) */
  combatStats?: Stats;
}
export interface Move {
  id: string;
  name: string;
  nameEs: string;
  type: string;
  category: 'Physical' | 'Special' | 'Status';
  basePower: number;
  accuracy: number | null;
  priority: number;
  target: string;
  pp: number;
  /** Etiquetas automáticas: priority, spread, pivot, protect, speedcontrol... */
  tags: string[];
  desc: string;
  /** Descripción corta en inglés (Showdown) */
  descEn: string;
}
export interface Item {
  id: string;
  name: string;
  nameEs: string;
  desc: string;
  /** Descripción corta en inglés (Showdown) */
  descEn: string;
  megaStone: string | null;
}
export interface Ability {
  id: string;
  name: string;
  nameEs: string;
  desc: string;
  /** Descripción corta en inglés (Showdown) */
  descEn: string;
}
export interface Nature {
  id: string;
  name: string;
  nameEs: string;
  plus: StatKey | null;
  minus: StatKey | null;
}
export interface TypeInfo {
  nameEs: string;
  /** 0 normal, 1 débil, 2 resiste, 3 inmune */
  damageTaken: Record<string, number>;
}

interface Data {
  generatedAt: string;
  regulation: string;
  /** Pokémon que no eran legales en la regulación anterior */
  newInRegulation: string[];
  species: Record<string, Species>;
  items: Record<string, Item>;
  moves: Record<string, Move>;
  abilities: Record<string, Ability>;
  natures: Nature[];
  types: Record<string, TypeInfo>;
}

export const DATA = raw as unknown as Data;
export const SPECIES = DATA.species;
export const ITEMS = DATA.items;
export const MOVES = DATA.moves;
export const ABILITIES = DATA.abilities;
export const NATURES = DATA.natures;
export const TYPES = DATA.types;
export const TYPE_NAMES = Object.keys(TYPES);
export const NEW_IN_REG = new Set(DATA.newInRegulation ?? []);

export const SPECIES_LIST = Object.values(SPECIES).sort((a, b) => a.num - b.num || a.name.localeCompare(b.name));
export const ITEM_LIST = Object.values(ITEMS).sort((a, b) => a.nameEs.localeCompare(b.nameEs, 'es'));

export const toID = (s: string | null | undefined) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '');

export const natureById = (id: string) => NATURES.find((n) => n.id === id) ?? NATURES.find((n) => n.id === 'serious')!;

/** Busca por nombre en inglés o español, también megas (devuelve la especie base y la piedra) */
export function findSpecies(name: string): {species: Species; mega?: Mega} | null {
  const id = toID(name);
  if (SPECIES[id]) return {species: SPECIES[id]};
  for (const s of SPECIES_LIST) {
    if (toID(s.nameEs) === id) return {species: s};
    const mega = s.megas.find((m) => m.id === id || toID(m.nameEs) === id);
    if (mega) return {species: s, mega};
  }
  return null;
}

export const TYPE_COLORS: Record<string, string> = {
  Normal: '#9fa19f', Fire: '#e62829', Water: '#2980ef', Electric: '#fac000', Grass: '#3fa129',
  Ice: '#3dcef3', Fighting: '#ff8000', Poison: '#9141cb', Ground: '#915121', Flying: '#81b9ef',
  Psychic: '#ef4179', Bug: '#91a119', Rock: '#afa981', Ghost: '#704170', Dragon: '#5060e1',
  Dark: '#624d4e', Steel: '#60a1b8', Fairy: '#ef70ef',
};
