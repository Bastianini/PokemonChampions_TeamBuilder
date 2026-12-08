// Cambios sugeridos: qué Pokémon meter, por qué y en qué hueco (o a quién sustituir).
// Se puntúa el equipo entero antes y después de cada cambio posible.
import {MOVES, SPECIES, TYPE_NAMES, TYPES, type Species} from './data';
import {runChecklist, type Checklist} from './checks';
import {ROLES, type RoleId} from './roles';
import {sharedWeaknesses, suggest, teamRoles, teamStyle, teamThreats} from './suggest';
import {memberValue, substitutesFor} from './replace';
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

/** Huecos libres: por sinergia con lo que ya tienes (combos, tipos, roles) */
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
        // Motivo principal: el de más peso (no uno flojo como "velocidad media con Viento Afín")
        const main = [...c.reasons].filter((r) => r.kind !== 'torneo' && r.kind !== 'meta').sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))[0] ?? c.reasons[0];
        const others = c.reasons.filter((r) => r !== main && r.kind !== 'meta').map((r) => r.text);
        best = {kind: emptySlot >= 0 ? 'add' : 'swap', slot: opt.slot, replaces: 'replaces' in opt ? opt.replaces : undefined,
          species: c.species, set, basis: 'sinergia', gain, headline: main?.text ?? '', pros: [...others.slice(0, 3), ...pros.slice(0, 1)], cons: [...c.warnings, ...cons]};
      }
    }
    if (best && best.gain > 0) out.push(best);
  }
  return out;
}

export function teamAdvice(input: Team, checklist: Checklist, limit = 5): Advice[] {
  // El estilo se fija al actual: si no, meter un Pokémon de clima cambiaría el estilo "automático"
  const team: Team = input.roleTarget ? input : {...input, style: teamStyle(input)};
  const filled = team.members.map((m, i) => ({m, i})).filter(({m}) => m.species);
  if (!filled.length) return [];
  const seen = new Set<string>();
  const uniq = (xs: Advice[]) => xs.sort((a, b) => b.gain - a.gain).filter((a) => !seen.has(a.species.id) && seen.add(a.species.id)).slice(0, limit);

  // Con huecos libres: qué meter
  if (filled.length < 6) {
    const before = snapshot(team, checklist);
    return uniq(synergyAdvice(team, checklist, before));
  }

  // Equipo completo: los que menos aportan y quién puede hacer su trabajo mejorando algo
  const weakest = filled.map(({i}) => ({i, value: memberValue(team, i)})).sort((a, b) => a.value - b.value).slice(0, 2);
  const out: Advice[] = [];
  for (const w of weakest) {
    const name = SPECIES[team.members[w.i].species!].nameEs;
    for (const sub of substitutesFor(team, w.i, 3)) {
      out.push({
        kind: 'swap', slot: w.i, replaces: name, species: sub.species, set: sub.set, basis: 'sinergia',
        gain: sub.score - w.value,
        headline: sub.coverage >= 0.99
          ? `Hace lo mismo que ${name}${sub.covered.length ? `: ${sub.covered.join(', ').toLowerCase()}` : ''}`
          : `Hace un trabajo parecido al de ${name} (cubre el ${Math.round(sub.coverage * 100)} %)`,
        pros: [...sub.gains.slice(0, 3), ...(sub.pairs.length ? [`Se juega con ${sub.pairs.join(', ')}`] : [])],
        cons: [...sub.warnings, ...(sub.notCovered.length ? [`No cubre: ${sub.notCovered.join(', ').toLowerCase()}`] : [])],
      });
    }
  }
  return uniq(out);
}
