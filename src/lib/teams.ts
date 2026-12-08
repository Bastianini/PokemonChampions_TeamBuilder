// Equipos de torneo (Limitless): arquetipos, roles por arquetipo, equipos parecidos
// y compañeros habituales en equipos que quedan arriba.
import raw from '../data/teams.json';
import {SPECIES} from './data';
import {ROLES, STYLES, TRAITS, rolesOf, type RoleId} from './roles';
import {battleForm, emptySP, type PokemonSet, type Team} from './team';
import {USAGE_BY_ID} from './usage';

interface RawMember { s: string; i: string | null; a: string | null; mv: string[]; n: string | null }
export interface TourTeam {
  t: string; id: string; d: string; p: number; r: string; pl: number; rec: string; player: string;
  m: RawMember[];
}
interface RawTeams {
  generatedAt?: string;
  source?: string;
  currentReg?: string;
  counts: Record<string, number>;
  tournaments: number;
  teams: TourTeam[];
}

export const TEAMS = raw as unknown as RawTeams;
export const TOUR_TEAMS = TEAMS.teams.filter((t) => t.m.every((m) => SPECIES[m.s]));
export const CURRENT_TEAMS = TOUR_TEAMS.filter((t) => t.r === TEAMS.currentReg);

/** Convierte un miembro de Limitless en un set de la app (los puntos: los más usados, si hay datos) */
export function toSet(m: RawMember): PokemonSet {
  const s = SPECIES[m.s];
  const sp = emptySP();
  const spread = USAGE_BY_ID[m.s]?.spreads.find((x) => x.nature === m.n) ?? USAGE_BY_ID[m.s]?.spreads[0];
  if (spread) (['hp', 'atk', 'def', 'spa', 'spd', 'spe'] as const).forEach((k, i) => (sp[k] = spread.sp[i] ?? 0));
  return {
    species: m.s,
    item: m.i,
    ability: m.a && s.abilities.includes(m.a) ? m.a : s.abilities[0] ?? null,
    moves: [0, 1, 2, 3].map((i) => (m.mv[i] && s.moves.includes(m.mv[i]) ? m.mv[i] : null)),
    nature: m.n || 'serious',
    sp,
  };
}

// ---------- Arquetipos ----------

const WEATHER_SETTER_AB = ['drought', 'drizzle', 'sandstream', 'snowwarning', 'megasol'];
const WEATHER_MOVES = ['sunnyday', 'raindance', 'sandstorm', 'snowscape'];

/** Arquetipo de un equipo con reglas objetivas sobre sus sets */
export function archetypeOf(sets: PokemonSet[]): string {
  const roles = sets.map((s) => rolesOf(s));
  const has = (r: RoleId) => roles.some((x) => x.includes(r));
  const count = (r: RoleId) => roles.filter((x) => x.includes(r)).length;
  const moves = new Set(sets.flatMap((s) => s.moves.filter(Boolean) as string[]));
  // La habilidad que cuenta es la de combate (la de la mega si lleva su piedra: Mega Charizard Y → Sequía)
  const abilities = sets.map((s) => battleForm(s, true)?.ability ?? s.ability);
  const weatherSetter = abilities.some((a) => WEATHER_SETTER_AB.includes(a ?? '')) || WEATHER_MOVES.some((m) => moves.has(m));
  if (has('trickroom') && (!moves.has('tailwind') || count('slow') >= 3)) return 'trickroom';
  if (weatherSetter) return 'weather';
  if (moves.has('tailwind')) return 'tailwind';
  if (count('setup') >= 2) return 'hyper';
  return 'balance';
}

export interface StyleStats {
  id: string;
  label: string;
  teams: number;
  /** % de equipos de ese arquetipo que tienen cada rol */
  freq: Partial<Record<RoleId, number>>;
  /** Roles con función que tiene al menos la mitad de sus equipos */
  roles: RoleId[];
  /** Para los rasgos (rápido, lento, aguanta, atacantes): cuántos miembros suelen llevar (mediana) */
  counts: Partial<Record<RoleId, number>>;
}

const median = (xs: number[]) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor((s.length - 1) / 2)];
};

let statsCache: StyleStats[] | null = null;
/** Estilos con sus roles sacados de los equipos de torneo (si hay suficientes) */
export function styleStats(): StyleStats[] {
  if (statsCache) return statsCache;
  const byArch = new Map<string, RoleId[][]>();
  const traitCounts = new Map<string, Partial<Record<RoleId, number[]>>>();
  for (const t of TOUR_TEAMS) {
    const sets = t.m.map(toSet);
    const arch = archetypeOf(sets);
    const perMember = sets.map((s) => rolesOf(s));
    const teamRoles = new Set<RoleId>(perMember.flat());
    if (teamRoles.has('trickroom')) teamRoles.add('speed');
    if (!byArch.has(arch)) { byArch.set(arch, []); traitCounts.set(arch, {}); }
    byArch.get(arch)!.push([...teamRoles]);
    const tc = traitCounts.get(arch)!;
    for (const r of TRAITS) (tc[r] ??= []).push(perMember.filter((x) => x.includes(r)).length);
  }
  statsCache = STYLES.map((st) => {
    const list = byArch.get(st.id) ?? [];
    const freq: Partial<Record<RoleId, number>> = {};
    for (const r of Object.keys(ROLES) as RoleId[]) {
      if (list.length) freq[r] = Math.round((list.filter((x) => x.includes(r)).length / list.length) * 100);
    }
    // Con menos de 15 equipos no hay muestra suficiente: se usa la plantilla
    const enough = list.length >= 15;
    const roles = enough
      ? (Object.entries(freq) as [RoleId, number][]).filter(([r, v]) => v >= 50 && !TRAITS.includes(r)).sort((a, b) => b[1] - a[1]).map(([r]) => r)
      : st.roles.filter((r) => !TRAITS.includes(r));
    const counts: Partial<Record<RoleId, number>> = {};
    for (const r of TRAITS) {
      counts[r] = enough ? median(traitCounts.get(st.id)?.[r] ?? []) : (st.roles.includes(r) ? 1 : 0);
    }
    return {id: st.id, label: st.label, teams: list.length, freq, roles, counts};
  });
  return statsCache;
}

// ---------- Equipos parecidos ----------

export interface SimilarTeam { team: TourTeam; shared: string[] }

export function similarTeams(team: Team, limit = 5): SimilarTeam[] {
  const mine = new Set(team.members.map((m) => m.species).filter(Boolean) as string[]);
  if (mine.size === 0) return [];
  const pool = CURRENT_TEAMS.length >= 10 ? CURRENT_TEAMS : TOUR_TEAMS;
  return pool
    .map((t) => ({team: t, shared: t.m.map((m) => m.s).filter((s) => mine.has(s))}))
    .filter((x) => x.shared.length >= Math.min(2, mine.size))
    .sort((a, b) => b.shared.length - a.shared.length || a.team.pl - b.team.pl || b.team.p - a.team.p)
    .slice(0, limit);
}

/** Cuántos equipos de torneo llevan a `candidate` junto a al menos 2 de los tuyos (o 1 si solo tienes 1-2) */
export function tournamentPartners(team: Team, candidate: string): {count: number; with: string[]} {
  const mine = team.members.map((m) => m.species).filter(Boolean) as string[];
  if (!mine.length || !TOUR_TEAMS.length) return {count: 0, with: []};
  const need = mine.length <= 2 ? 1 : 2;
  const pool = CURRENT_TEAMS.length >= 30 ? CURRENT_TEAMS : TOUR_TEAMS;
  let count = 0;
  const together = new Map<string, number>();
  for (const t of pool) {
    const ids = t.m.map((m) => m.s);
    if (!ids.includes(candidate)) continue;
    const shared = mine.filter((s) => ids.includes(s));
    if (shared.length >= need) {
      count++;
      shared.forEach((s) => together.set(s, (together.get(s) ?? 0) + 1));
    }
  }
  const withList = [...together.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([s]) => SPECIES[s]?.nameEs ?? s);
  return {count, with: withList};
}
