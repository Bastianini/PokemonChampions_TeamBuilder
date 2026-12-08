// Roles de cada Pokémon según su set (movimientos, habilidad y stats).
import {MOVES, type SpeciesBase} from './data';
import {battleForm, type PokemonSet} from './team';

export type RoleId =
  | 'fakeout' | 'redirect' | 'intimidate' | 'speed' | 'trickroom' | 'pivot' | 'support'
  | 'weather' | 'terrain' | 'spread' | 'setup' | 'priority'
  | 'physical' | 'special' | 'fast' | 'slow' | 'bulky';

export const ROLES: Record<RoleId, {label: string; desc: string}> = {
  fakeout: {label: 'Sorpresa', desc: 'Lleva Sorpresa para ganar turnos'},
  redirect: {label: 'Redirección', desc: 'Señuelo o Polvo Ira para proteger al compañero'},
  intimidate: {label: 'Intimidación', desc: 'Baja el Ataque de los rivales al entrar'},
  speed: {label: 'Control de velocidad', desc: 'Viento Afín, Espacio Raro, Viento Hielo, Electrotela, Onda Trueno...'},
  trickroom: {label: 'Espacio Raro', desc: 'Pone Espacio Raro'},
  pivot: {label: 'Pivote', desc: 'Entra y sale (Ida y Vuelta, Última Palabra, Regeneración...)'},
  support: {label: 'Apoyo', desc: 'Mano Amiga, Vasta Guardia, pantallas...'},
  weather: {label: 'Pone clima', desc: 'Sol, lluvia, arena o nieve'},
  terrain: {label: 'Pone campo', desc: 'Campo eléctrico, de hierba, psíquico o de niebla'},
  spread: {label: 'Daño en área', desc: 'Ataques que golpean a los dos rivales'},
  setup: {label: 'Sube stats', desc: 'Danza Espada, Maquinación... (condición de victoria)'},
  priority: {label: 'Prioridad', desc: 'Remata con ataques de prioridad'},
  physical: {label: 'Atacante físico', desc: 'Pega fuerte con ataques físicos'},
  special: {label: 'Atacante especial', desc: 'Pega fuerte con ataques especiales'},
  fast: {label: 'Rápido', desc: 'Velocidad base 100 o más'},
  slow: {label: 'Lento (Espacio Raro)', desc: 'Velocidad base 60 o menos: aprovecha Espacio Raro'},
  bulky: {label: 'Aguanta', desc: 'Buenas defensas: entra y resiste golpes'},
};

/** Rasgos de composición: importa cuántos miembros los tienen, no solo si alguno los tiene */
export const TRAITS: RoleId[] = ['physical', 'special', 'fast', 'slow', 'bulky'];

/** Lo que define cada estilo: si falta, el equipo no es de ese estilo (sale en rojo) */
export const ESSENTIAL: Record<string, RoleId[]> = {
  balance: [],
  trickroom: ['trickroom'],
  tailwind: ['speed'],
  weather: ['weather'],
  hyper: ['setup'],
};

/** Estilos de equipo y los roles que suelen necesitar */
export const STYLES: {id: string; label: string; roles: RoleId[]}[] = [
  {id: 'balance', label: 'Balance', roles: ['fakeout', 'intimidate', 'speed', 'pivot', 'physical', 'special', 'spread', 'bulky']},
  {id: 'trickroom', label: 'Espacio Raro', roles: ['trickroom', 'slow', 'redirect', 'fakeout', 'spread', 'bulky', 'physical', 'special']},
  {id: 'tailwind', label: 'Viento Afín / ofensivo', roles: ['speed', 'fakeout', 'fast', 'spread', 'physical', 'special', 'priority']},
  {id: 'weather', label: 'Clima', roles: ['weather', 'speed', 'fakeout', 'spread', 'physical', 'special', 'pivot']},
  {id: 'hyper', label: 'Hiperofensivo (setup)', roles: ['setup', 'redirect', 'fakeout', 'fast', 'priority', 'physical', 'special']},
];
export const BALANCE_ROLES: RoleId[] = STYLES[0].roles;

const SUPPORT_MOVES = ['helpinghand', 'wideguard', 'quickguard', 'reflect', 'lightscreen', 'auroraveil', 'coaching', 'pollenpuff', 'lifedew', 'healpulse', 'afteryou', 'allyswitch', 'decorate'];
const WEATHER_AB = ['drought', 'drizzle', 'sandstream', 'snowwarning', 'megasol'];
const TERRAIN_AB = ['grassysurge', 'electricsurge', 'psychicsurge', 'mistysurge'];

export function rolesOf(set: PokemonSet, form?: SpeciesBase, ability?: string | null): RoleId[] {
  const bf = form ? {form, ability: ability ?? set.ability} : battleForm(set, true);
  if (!bf) return [];
  const {form: f} = bf;
  const abilities = [bf.ability, set.ability].filter(Boolean) as string[];
  const moves = set.moves.filter(Boolean).map((m) => MOVES[m!]).filter(Boolean);
  const has = (ids: string[]) => moves.some((m) => ids.includes(m.id));
  const tag = (t: string) => moves.some((m) => m.tags?.includes(t));
  const roles = new Set<RoleId>();

  if (has(['fakeout'])) roles.add('fakeout');
  if (has(['followme', 'ragepowder'])) roles.add('redirect');
  if (abilities.includes('intimidate')) roles.add('intimidate');
  if (has(['trickroom'])) roles.add('trickroom');
  if (moves.some((m) => m.tags?.includes('speedcontrol') && m.id !== 'trickroom')) roles.add('speed');
  if (tag('pivot') || abilities.includes('regenerator')) roles.add('pivot');
  if (has(SUPPORT_MOVES)) roles.add('support');
  if (tag('weather') || abilities.some((a) => WEATHER_AB.includes(a))) roles.add('weather');
  if (tag('terrain') || abilities.some((a) => TERRAIN_AB.includes(a))) roles.add('terrain');
  if (moves.some((m) => m.tags?.includes('spread') && m.basePower >= 60)) roles.add('spread');
  if (tag('setup')) roles.add('setup');
  if (moves.some((m) => m.tags?.includes('priority') && m.id !== 'fakeout')) roles.add('priority');

  const phys = moves.filter((m) => m.category === 'Physical' && m.basePower > 0 && m.id !== 'fakeout').length;
  const spec = moves.filter((m) => m.category === 'Special' && m.basePower > 0).length;
  // Si cambia sola de forma en combate (Palafin → Heroica), cuentan las stats de esa forma
  const bs = (f as {combatStats?: typeof f.baseStats}).combatStats ?? f.baseStats;
  if (phys >= 2 && bs.atk >= 95) roles.add('physical');
  if (spec >= 2 && bs.spa >= 95) roles.add('special');
  if (bs.spe >= 100) roles.add('fast');
  if (bs.spe <= 60) roles.add('slow');
  // Aguante: PS × (Def + DfE) por encima de un Pokémon "medio-alto" (p. ej. 90/90/90)
  if (bs.hp * (bs.def + bs.spd) >= 90 * 190) roles.add('bulky');

  return [...roles];
}
