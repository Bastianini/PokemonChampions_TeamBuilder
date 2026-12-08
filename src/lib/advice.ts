// Cambios sugeridos: qué Pokémon meter, por qué y en qué hueco (o a quién sustituir).
// Se puntúa el equipo entero antes y después de cada cambio posible.
import {MOVES, SPECIES, TYPE_NAMES, TYPES, type Species} from './data';
import {runChecklist, type Checklist} from './checks';
import {ROLES, type RoleId} from './roles';
import {sharedWeaknesses, suggest, teamRoles, teamStyle, teamThreats} from './suggest';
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
  gain: number;
  pros: string[];
  cons: string[];
}

const typeNames = (ts: string[]) => ts.map((t) => TYPES[t]?.nameEs ?? t).join(', ');

function diff(before: Snapshot, after: Snapshot): {pros: string[]; cons: string[]} {
  const pros: string[] = [];
  const cons: string[] = [];
  const fixedRoles = before.missing.filter((r) => !after.missing.includes(r));
  const lostRoles = after.missing.filter((r) => !before.missing.includes(r));
  if (fixedRoles.length) pros.push(`Aporta ${fixedRoles.map((r) => ROLES[r].label).join(', ')}`);
  if (lostRoles.length) cons.push(`Pierdes ${lostRoles.map((r) => ROLES[r].label).join(', ')}`);

  const fixedDangers = before.dangers.filter((t) => !after.dangers.includes(t));
  const newDangers = after.dangers.filter((t) => !before.dangers.includes(t));
  if (fixedDangers.length) pros.push(`Ya no es débil en conjunto a ${typeNames(fixedDangers)}`);
  if (newDangers.length) cons.push(`Nueva debilidad compartida: ${typeNames(newDangers)}`);

  const answered = before.threats.filter((t) => !after.threats.includes(t));
  const newThreats = after.threats.filter((t) => !before.threats.includes(t));
  if (answered.length) pros.push(`Responde a ${answered.join(', ')}`);
  if (newThreats.length) cons.push(`Te quedas sin respuesta a ${newThreats.join(', ')}`);

  const fixedChecks = before.failing.filter((c) => !after.failing.includes(c));
  const newFails = after.failing.filter((c) => !before.failing.includes(c));
  if (fixedChecks.length) pros.push(`Cumple: ${fixedChecks.join(', ')}`);
  if (newFails.length) cons.push(`Deja de cumplir: ${newFails.join(', ')}`);

  const gainedSE = before.noSE.filter((t) => !after.noSE.includes(t));
  const lostSE = after.noSE.filter((t) => !before.noSE.includes(t));
  if (gainedSE.length) pros.push(`Pega supereficaz a ${typeNames(gainedSE)}`);
  if (lostSE.length) cons.push(`Ya no pegas supereficaz a ${typeNames(lostSE)}`);
  return {pros, cons};
}

export function teamAdvice(input: Team, checklist: Checklist, limit = 5): Advice[] {
  // El estilo se fija al actual: si no, meter un Pokémon de clima cambiaría el estilo "automático"
  // y se compararía con otros roles
  const team: Team = input.roleTarget ? input : {...input, style: teamStyle(input)};
  const filled = team.members.map((m, i) => ({m, i})).filter(({m}) => m.species);
  if (filled.length === 0) return [];
  const before = snapshot(team, checklist);
  const candidates = suggest(team, 15);
  const emptySlot = team.members.findIndex((m) => !m.species);
  const out: Advice[] = [];

  for (const c of candidates) {
    const options: {slot: number; replaces?: string}[] = emptySlot >= 0
      ? [{slot: emptySlot}]
      : filled.map(({m, i}) => ({slot: i, replaces: SPECIES[m.species!].nameEs}));
    let best: Advice | null = null;
    for (const opt of options) {
      const usedItems = new Set(team.members.filter((_, i) => i !== opt.slot).map((m) => m.item).filter(Boolean) as string[]);
      const set = commonSet(c.species, usedItems);
      const next: Team = {...team, members: team.members.map((m, i) => (i === opt.slot ? set : m))};
      const after = snapshot(next, checklist);
      // Al rellenar un hueco, la sinergia del candidato también cuenta
      const gain = after.score - before.score + (emptySlot >= 0 ? c.score / 4 : 0);
      if (!best || gain > best.gain) {
        const {pros, cons} = diff(before, after);
        best = {kind: emptySlot >= 0 ? 'add' : 'swap', slot: opt.slot, replaces: opt.replaces, species: c.species, set, gain, pros, cons};
      }
    }
    if (!best || best.gain <= 0) continue;
    // Motivos de sinergia (combos, cobertura...) que no salen en la comparación
    const extra = c.reasons.filter((r) => r.kind === 'torneo' || r.kind === 'combo' || r.kind === 'meta').map((r) => r.text);
    best.pros.push(...extra.slice(0, 3));
    if (best.pros.length) out.push(best);
  }
  return out.sort((a, b) => b.gain - a.gain).slice(0, limit);
}
