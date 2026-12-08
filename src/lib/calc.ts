// Calculadora de daño: envoltorio de @smogon/calc con el motor de Champions (gen 0).
//
// La librería va por detrás de la regulación actual, así que aquí se completan sus huecos:
// - Pokémon que no tiene (p. ej. Heatran, Mega Heatran, Latias): se le pasan nuestros datos.
// - Movimientos que no tiene: igual.
// - Cinta Elección, Gafas Elección y Chaleco Asalto: su motor de Champions no los aplica,
//   así que se simula el ×1,5 sobre la stat (puede variar ±1 punto respecto al juego).
import {Field, Generations, Move, Pokemon, calculate, type Result} from '@smogon/calc';
import {ABILITIES, ITEMS, MOVES, natureById, type SpeciesBase, type StatKey, type Stats} from './data';
import {calcStat, type PokemonSet} from './team';

const GEN = Generations.get(0);

export type Boosts = Partial<Record<Exclude<StatKey, 'hp'>, number>>;

export interface CalcSide {
  set: PokemonSet;
  /** Forma con la que combate (normal o mega) */
  form: SpeciesBase;
  ability: string | null;
  boosts: Boosts;
  status: '' | 'brn' | 'par' | 'psn' | 'tox' | 'slp' | 'frz';
  /** PS actuales en % */
  hpPct: number;
}

export interface FieldOptions {
  singleTarget: boolean;
  weather: '' | 'Sun' | 'Rain' | 'Sand' | 'Snow';
  terrain: '' | 'Electric' | 'Grassy' | 'Psychic' | 'Misty';
  crit: boolean;
  helpingHand: boolean;
  /** Pantallas y Compiescolta del lado que recibe el golpe */
  reflect: boolean;
  lightScreen: boolean;
  auroraVeil: boolean;
  friendGuard: boolean;
}

export const DEFAULT_FIELD: FieldOptions = {
  singleTarget: false, weather: '', terrain: '', crit: false, helpingHand: false,
  reflect: false, lightScreen: false, auroraVeil: false, friendGuard: false,
};

/** Objetos que el motor de Champions no aplica y simulamos: stat × 1,5 */
const STAT_ITEMS: Record<string, StatKey> = {choiceband: 'atk', choicespecs: 'spa', assaultvest: 'spd'};

function makePokemon(side: CalcSide): Pokemon {
  const {set, form} = side;
  const known = GEN.species.get(form.id as never);
  const baseStats = {...form.baseStats} as Stats;

  const statItem = set.item ? STAT_ITEMS[set.item] : undefined;
  if (statItem) {
    // Buscar la stat base que da exactamente floor(stat real × 1,5)
    const real = calcStat(statItem, form.baseStats[statItem], set.sp[statItem], set.nature);
    const target = Math.floor(real * 1.5);
    const n = natureById(set.nature);
    const mult = n.plus === statItem && n.minus !== statItem ? 1.1 : n.minus === statItem && n.plus !== statItem ? 0.9 : 1;
    let b = Math.ceil(target / mult) - 20 - set.sp[statItem];
    while (calcStat(statItem, b, set.sp[statItem], set.nature) < target) b++;
    while (b > 1 && calcStat(statItem, b - 1, set.sp[statItem], set.nature) >= target) b--;
    baseStats[statItem] = b;
  }

  const overrides = known && !statItem ? undefined : {
    ...(known ? {} : {
      name: form.name,
      types: form.types,
      weightkg: form.weightkg,
      abilities: {0: ABILITIES[form.abilities[0]]?.name ?? ''},
    }),
    baseStats,
  };

  const evs = {...set.sp};
  const p = new Pokemon(GEN, form.name, {
    item: set.item ? ITEMS[set.item]?.name : undefined,
    ability: side.ability ? ABILITIES[side.ability]?.name : undefined,
    nature: natureById(set.nature).name,
    evs,
    boosts: side.boosts,
    status: side.status || undefined,
    overrides: overrides as never,
  });
  if (side.hpPct < 100) p.originalCurHP = Math.max(1, Math.floor((p.maxHP() * side.hpPct) / 100));
  return p;
}

function makeMove(id: string, crit: boolean): Move {
  const m = MOVES[id];
  const known = GEN.moves.get(id as never);
  return new Move(GEN, m?.name ?? id, {
    isCrit: crit,
    overrides: known ? undefined : {
      name: m.name, type: m.type, category: m.category, basePower: m.basePower, target: m.target, priority: m.priority,
    } as never,
  });
}

function makeField(f: FieldOptions): Field {
  return new Field({
    gameType: f.singleTarget ? 'Singles' : 'Doubles',
    weather: f.weather || undefined,
    terrain: f.terrain || undefined,
    attackerSide: {isHelpingHand: f.helpingHand},
    defenderSide: {isReflect: f.reflect, isLightScreen: f.lightScreen, isAuroraVeil: f.auroraVeil, isFriendGuard: f.friendGuard},
  });
}

export interface MoveResult {
  move: string;
  min: number;
  max: number;
  minPct: number;
  maxPct: number;
  ko: string;
  /** Texto completo en inglés (como en Showdown) */
  desc: string;
  noDamage: boolean;
  error?: string;
}

function koText(r: Result): string {
  try {
    const {chance, n} = r.kochance();
    if (!n) return '';
    const hits = n === 1 ? 'OHKO' : `${n}HKO`;
    if (chance === undefined || chance >= 1) return `${hits} garantizado`;
    return `${(chance * 100).toLocaleString('es', {maximumFractionDigits: 1})} % de ${hits}`;
  } catch {
    return '';
  }
}

export function runCalc(attacker: CalcSide, defender: CalcSide, moveId: string, field: FieldOptions): MoveResult {
  try {
    const r = calculate(GEN, makePokemon(attacker), makePokemon(defender), makeMove(moveId, field.crit), makeField(field));
    const [min, max] = r.range();
    const hp = r.defender.maxHP();
    const noDamage = max === 0;
    let desc = '';
    try { desc = noDamage ? '' : r.desc(); } catch { desc = ''; }
    return {
      move: moveId, min, max,
      minPct: Math.round((min / hp) * 1000) / 10,
      maxPct: Math.round((max / hp) * 1000) / 10,
      ko: noDamage ? '' : koText(r),
      desc, noDamage,
    };
  } catch (e) {
    return {move: moveId, min: 0, max: 0, minPct: 0, maxPct: 0, ko: '', desc: '', noDamage: true, error: String(e)};
  }
}
