import raw from '../data/usage.json';
import {SPECIES, STAT_KEYS, type Species} from './data';
import {emptySP, setForSpecies, type PokemonSet} from './team';

export interface UsageSpread {
  nature: string;
  /** Puntos en orden PS/Atq/Def/AtE/DfE/Vel */
  sp: number[];
  pct: number;
}

export interface UsagePokemon {
  id: string;
  usage: number;
  abilities: [string, number][];
  items: [string, number][];
  moves: [string, number][];
  /** Naturalezas más usadas (solo en los datos de torneo) */
  natures?: [string, number][];
  spreads: UsageSpread[];
  teammates: [string, number][];
}

export interface Usage {
  available: boolean;
  /** Día en que se descargaron */
  fetchedAt?: string;
  source?: string;
  url?: string;
  format?: string;
  month?: string;
  cutoff?: number;
  battles?: number;
  pokemon: UsagePokemon[];
}

export const USAGE = raw as unknown as Usage;
export const USAGE_BY_ID: Record<string, UsagePokemon> = Object.fromEntries(USAGE.pokemon.map((p) => [p.id, p]));

/** Nombre legible del formato, p. ej. "Reg M-C" */
export function usageLabel(): string {
  if (!USAGE.available) return '';
  const reg = USAGE.format?.match(/reg(m[a-z])/i)?.[1]?.toUpperCase().replace(/^M/, 'M-');
  return `${reg ? `Reg ${reg}` : USAGE.format} · ${USAGE.month} · ${USAGE.cutoff}+`;
}

/** Set más habitual según los datos de uso (o uno vacío si no hay datos) */
export function commonSet(species: Species, usedItems: Set<string> = new Set()): PokemonSet {
  const set = setForSpecies(species);
  const u = USAGE_BY_ID[species.id];
  if (!u) return set;
  const ability = u.abilities.find(([a]) => species.abilities.includes(a))?.[0];
  if (ability) set.ability = ability;
  const item = u.items.find(([i]) => !usedItems.has(i))?.[0];
  if (item) set.item = item;
  const moves = u.moves.map(([m]) => m).filter((m) => species.moves.includes(m)).slice(0, 4);
  set.moves = [0, 1, 2, 3].map((i) => moves[i] ?? null);
  const spread = u.spreads[0];
  if (spread) {
    set.nature = spread.nature;
    const sp = emptySP();
    STAT_KEYS.forEach((k, i) => (sp[k] = spread.sp[i] ?? 0));
    set.sp = sp;
  }
  return set;
}

export const usageSpecies = () => USAGE.pokemon.map((p) => SPECIES[p.id]).filter(Boolean);
