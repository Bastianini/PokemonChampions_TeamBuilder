// Cambios sugeridos: qué Pokémon meter, por qué y en qué hueco (o a quién sustituir).
// Se puntúa el equipo entero antes y después de cada cambio posible.
import {MOVES, SPECIES, TYPE_NAMES, TYPES, type Species} from './data';
import {runChecklist, type Checklist} from './checks';
import {ROLES, type RoleId} from './roles';
import {sharedWeaknesses, suggest, teamRoles, teamStyle, teamThreats} from './suggest';
import {CURRENT_TEAMS, TOUR_TEAMS, toSet, type TourTeam} from './teams';
import {effectiveness, type PokemonSet, type Team} from './team';
import {commonSet} from './usage';

// ---------- Cobertura ofensiva ----------

export interface TypeCoverage {
  type: string;
  /** Mejor multiplicador contra un Pokémon de ese tipo puro */
  best: number;
  /** Quién y con qué consigue ese mejor golpe */
  by: string[];
}

export function offensiveCoverage(team: Team): TypeCoverage[] {
  const members = team.members.filter((m) => m.species);
  return TYPE_NAMES.map((type) => {
    let best = 0;
    let by: string[] = [];
    for (const m of members) {
      for (const id of m.moves) {
        const mv = id ? MOVES[id] : null;
        if (!mv || mv.category === 'Status' || !mv.basePower) continue;
        const e = effectiveness(mv.type, [type], null);
        const label = `${mv.nameEs} (${SPECIES[m.species!].nameEs})`;
        if (e > best) { best = e; by = [label]; }
        else if (e === best && by.length < 3) by.push(label);
      }
    }
    return {type, best, by};
  });
}

// ---------- Puntuación del equipo ----------

interface Snapshot {
  score: number;
  roles: Set<RoleId>;
  missing: RoleId[];
  dangers: string[];
  threats: string[];
  failing: string[];
  noSE: string[];
}

function snapshot(team: Team, checklist: Checklist): Snapshot {
  const {byMember, missing} = teamRoles(team);
  const roles = new Set(byMember.flatMap((m) => m.roles));
  const dangers = sharedWeaknesses(team);
  const threats = teamThreats(team).map((t) => t.form.nameEs);
  const failing = runChecklist(team, checklist)
    .filter((c) => c.ok === false && c.key !== 'complete')
    .map((c) => c.label);
  const noSE = offensiveCoverage(team).filter((c) => c.best <= 1).map((c) => c.type);
  const score = -4 * missing.length - 4 * dangers.length - 2 * threats.length - 3 * failing.length - 0.5 * noSE.length;
  return {score, roles, missing, dangers, threats, failing, noSE};
}

// ---------- Consejos ----------

export interface Advice {
  kind: 'add' | 'swap';
  slot: number;
  /** A quién sustituye (si es un cambio) */
  replaces?: string;
  species: Species;
  set: PokemonSet;
  /** En qué se basa: equipos de torneo o, si no hay, sinergia de tipos y combos */
  basis: 'torneos' | 'sinergia';
  gain: number;
  /** Motivo principal, en una frase */
  headline: string;
  pros: string[];
  /** Avisos: lo que empeora con el cambio */
  cons: string[];
}

const typeNames = (ts: string[]) => ts.map((t) => TYPES[t]?.nameEs ?? t).join(', ');
const names = (ids: string[]) => ids.map((id) => SPECIES[id]?.nameEs ?? id);
const listEs = (xs: string[]) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

/** Lo que empeora (y lo que mejora) al pasar de un equipo a otro */
function diff(before: Snapshot, after: Snapshot): {pros: string[]; cons: string[]} {
  const pros: string[] = [];
  const cons: string[] = [];
  const lostRoles = after.missing.filter((r) => !before.missing.includes(r));
  const fixedRoles = before.missing.filter((r) => !after.missing.includes(r));
  if (fixedRoles.length) pros.push(`Aporta ${fixedRoles.map((r) => ROLES[r].label).join(', ')}, que define tu estilo`);
  if (lostRoles.length) cons.push(`Pierdes ${lostRoles.map((r) => ROLES[r].label).join(', ')}, que define tu estilo`);
  const newDangers = after.dangers.filter((t) => !before.dangers.includes(t));
  const fixedDangers = before.dangers.filter((t) => !after.dangers.includes(t));
  if (fixedDangers.length) pros.push(`Deja de haber debilidad compartida a ${typeNames(fixedDangers)}`);
  if (newDangers.length) cons.push(`Nueva debilidad compartida a ${typeNames(newDangers)}`);
  const newThreats = after.threats.filter((t) => !before.threats.includes(t));
  if (newThreats.length) cons.push(`Más vulnerable a ${newThreats.join(', ')} (nadie le pega supereficaz y amenaza a varios)`);
  const newFails = after.failing.filter((c) => !before.failing.includes(c));
  if (newFails.length) cons.push(`Deja de cumplir: ${newFails.join(', ')}`);
  return {pros, cons};
}

// ---------- Basado en equipos de torneo ----------

/** Set más habitual de un Pokémon dentro de un grupo de equipos de torneo */
function setFromTeams(id: string, teams: TourTeam[], usedItems: Set<string>): PokemonSet {
  const entries = teams.flatMap((t) => t.m.filter((m) => m.s === id));
  if (!entries.length) return commonSet(SPECIES[id], usedItems);
  const mode = <T,>(xs: T[]) => {
    const c = new Map<T, number>();
    xs.forEach((x) => c.set(x, (c.get(x) ?? 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1]).map(([x]) => x);
  };
  const items = mode(entries.map((e) => e.i).filter(Boolean) as string[]);
  const moves = mode(entries.flatMap((e) => e.mv));
  const base = toSet({
    s: id,
    i: items.find((i) => !usedItems.has(i)) ?? null,
    a: mode(entries.map((e) => e.a).filter(Boolean) as string[])[0] ?? null,
    mv: moves.slice(0, 4),
    n: mode(entries.map((e) => e.n).filter(Boolean) as string[])[0] ?? null,
  });
  return base;
}

interface Match { team: TourTeam; shared: string[] }

/** Equipos top que comparten al menos `need` de estos Pokémon */
function matches(ids: string[], need: number): Match[] {
  const pool = CURRENT_TEAMS.length >= 30 ? CURRENT_TEAMS : TOUR_TEAMS;
  return pool
    .map((team) => ({team, shared: team.m.map((m) => m.s).filter((s) => ids.includes(s))}))
    .filter((x) => x.shared.length >= need);
}

/** Con qué frecuencia aparece cada Pokémon en esos equipos (los compartidos pesan más) */
function partnerFreq(ms: Match[], exclude: Set<string>) {
  const count = new Map<string, number>();
  const weight = new Map<string, number>();
  for (const {team, shared} of ms) {
    for (const m of team.m) {
      if (exclude.has(m.s)) continue;
      count.set(m.s, (count.get(m.s) ?? 0) + 1);
      weight.set(m.s, (weight.get(m.s) ?? 0) + shared.length ** 2);
    }
  }
  return {count, weight};
}

/** Los Pokémon del equipo que más aparecen en esos equipos (para nombrar el "núcleo") */
function coreOf(ms: Match[], ids: string[]): string[] {
  const c = new Map<string, number>();
  ms.forEach((x) => x.shared.forEach((s) => c.set(s, (c.get(s) ?? 0) + 1)));
  return ids.filter((id) => c.has(id)).sort((a, b) => (c.get(b) ?? 0) - (c.get(a) ?? 0)).slice(0, 3);
}

function tournamentAdvice(team: Team, checklist: Checklist, before: Snapshot): Advice[] {
  const filled = team.members.map((m, i) => ({id: m.species!, i})).filter((x) => x.id);
  const ids = filled.map((x) => x.id);
  const mine = new Set(ids);
  const out: Advice[] = [];
  const usedBy = (slot: number) => new Set(team.members.filter((_, i) => i !== slot).map((m) => m.item).filter(Boolean) as string[]);
  const evaluate = (slot: number, set: PokemonSet) => {
    const next: Team = {...team, members: team.members.map((m, i) => (i === slot ? set : m))};
    return diff(before, snapshot(next, checklist));
  };

  const emptySlot = team.members.findIndex((m) => !m.species);
  if (emptySlot >= 0) {
    // Huecos libres: con qué completan los equipos top que llevan tu núcleo
    const need = Math.min(2, ids.length);
    const ms = matches(ids, need);
    if (ms.length < 3) return [];
    const {count, weight} = partnerFreq(ms, mine);
    const core = names(coreOf(ms, ids));
    const ranked = [...weight.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
    for (const [id] of ranked) {
      const n = count.get(id) ?? 0;
      if (n < 2) continue;
      const pct = Math.round((n / ms.length) * 100);
      const teamsWith = ms.filter((x) => x.team.m.some((m) => m.s === id)).map((x) => x.team);
      const set = setFromTeams(id, teamsWith, usedBy(emptySlot));
      const {pros, cons} = evaluate(emptySlot, set);
      out.push({
        kind: 'add', slot: emptySlot, species: SPECIES[id], set, basis: 'torneos', gain: weight.get(id) ?? 0,
        headline: `Lo llevan ${n} de los ${ms.length} equipos top (${pct} %) que tienen a ${listEs(core)}`,
        pros: pros.slice(0, 2), cons,
      });
    }
    return out;
  }

  // Equipo completo: el que menos encaja con los otros cinco y quién encaja mejor en su lugar
  const fits = filled.map(({id, i}) => {
    const others = ids.filter((x) => x !== id);
    const ms = matches(others, 2);
    const withMe = ms.filter((x) => x.team.m.some((m) => m.s === id)).length;
    return {id, i, others, ms, pct: ms.length ? withMe / ms.length : 0, withMe};
  }).filter((f) => f.ms.length >= 5).sort((a, b) => a.pct - b.pct);

  for (const f of fits.slice(0, 2)) {
    const {count, weight} = partnerFreq(f.ms, mine);
    const core = names(coreOf(f.ms, f.others));
    const ranked = [...weight.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4);
    for (const [id] of ranked) {
      const n = count.get(id) ?? 0;
      const pct = n / f.ms.length;
      // Solo si encaja claramente mejor que el que sale
      if (n < 3 || pct < f.pct + 0.08) continue;
      const teamsWith = f.ms.filter((x) => x.team.m.some((m) => m.s === id)).map((x) => x.team);
      const set = setFromTeams(id, teamsWith, usedBy(f.i));
      const {pros, cons} = evaluate(f.i, set);
      out.push({
        kind: 'swap', slot: f.i, replaces: SPECIES[f.id].nameEs, species: SPECIES[id], set, basis: 'torneos',
        gain: (pct - f.pct) * 100,
        headline: `En los ${f.ms.length} equipos top con ${listEs(core)}, ${SPECIES[f.id].nameEs} aparece en el ${Math.round(f.pct * 100)} % y ${SPECIES[id].nameEs} en el ${Math.round(pct * 100)} %`,
        pros: pros.slice(0, 2), cons,
      });
    }
  }
  return out;
}

/** Si no hay equipos de torneo parecidos: sinergia de tipos, combos y roles */
function synergyAdvice(team: Team, checklist: Checklist, before: Snapshot): Advice[] {
  const filled = team.members.map((m, i) => ({m, i})).filter(({m}) => m.species);
  const emptySlot = team.members.findIndex((m) => !m.species);
  const out: Advice[] = [];
  for (const c of suggest(team, 10)) {
    const options = emptySlot >= 0 ? [{slot: emptySlot}] : filled.map(({m, i}) => ({slot: i, replaces: SPECIES[m.species!].nameEs}));
    let best: Advice | null = null;
    for (const opt of options) {
      const usedItems = new Set(team.members.filter((_, i) => i !== opt.slot).map((m) => m.item).filter(Boolean) as string[]);
      const set = commonSet(c.species, usedItems);
      const next: Team = {...team, members: team.members.map((m, i) => (i === opt.slot ? set : m))};
      const after = snapshot(next, checklist);
      const gain = after.score - before.score + c.score / 4;
      if (!best || gain > best.gain) {
        const {pros, cons} = diff(before, after);
        const main = c.reasons.find((r) => r.kind === 'combo') ?? c.reasons[0];
        best = {kind: emptySlot >= 0 ? 'add' : 'swap', slot: opt.slot, replaces: 'replaces' in opt ? opt.replaces : undefined,
          species: c.species, set, basis: 'sinergia', gain, headline: main?.text ?? '', pros: pros.slice(0, 2), cons};
      }
    }
    if (best && best.gain > 0) out.push(best);
  }
  return out;
}

export function teamAdvice(input: Team, checklist: Checklist, limit = 5): Advice[] {
  // El estilo se fija al actual: si no, meter un Pokémon de clima cambiaría el estilo "automático"
  const team: Team = input.roleTarget ? input : {...input, style: teamStyle(input)};
  if (!team.members.some((m) => m.species)) return [];
  const before = snapshot(team, checklist);
  const fromTournaments = tournamentAdvice(team, checklist, before);
  const list = fromTournaments.length ? fromTournaments : synergyAdvice(team, checklist, before);
  // Sin repetir el mismo Pokémon
  const seen = new Set<string>();
  return list.sort((a, b) => b.gain - a.gain).filter((a) => !seen.has(a.species.id) && seen.add(a.species.id)).slice(0, limit);
}
