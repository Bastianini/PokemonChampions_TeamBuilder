// Sustituciones: qué aporta cada miembro al equipo ("su trabajo") y qué Pokémon
// pueden hacer un trabajo parecido mejorando algo, sin obligar a cambiar a otro.
import {MOVES, SPECIES, SPECIES_LIST, TYPE_NAMES, TYPES, type Species, type SpeciesBase} from './data';
import {ROLES, TRAITS, rolesOf, type RoleId} from './roles';
import {combosWith, membersOf, sharedWeaknesses, styleOfTeam, teamThreats, type Member} from './suggest';
import {battleForm, effectiveness, type PokemonSet, type Team} from './team';
import {TOUR_TEAMS} from './teams';
import {USAGE, commonSet} from './usage';

// ---------- Qué aporta cada miembro ----------

export interface Job {
  key: string;
  kind: 'rol' | 'ataque' | 'defensa' | 'combo' | 'rasgo';
  label: string;
  weight: number;
}

interface Cand {
  set: PokemonSet;
  form: SpeciesBase;
  ability: string | null;
  roles: RoleId[];
}

/** Roles con función (no rasgos), contando Espacio Raro como control de velocidad */
function functionalRoles(roles: RoleId[]): RoleId[] {
  const out = roles.filter((r) => !TRAITS.includes(r));
  if (out.includes('trickroom') && !out.includes('speed')) out.push('speed');
  return out;
}

const damaging = (set: PokemonSet) =>
  set.moves.filter(Boolean).map((m) => MOVES[m!]).filter((m) => m && m.category !== 'Status' && m.basePower > 0);

/** Pega supereficaz a un tipo puro con algún ataque */
const hitsSE = (set: PokemonSet, type: string) => damaging(set).some((m) => effectiveness(m.type, [type], null) > 1);

/** Roles parecidos: crédito parcial si el sustituto hace algo similar */
const SIMILAR: Partial<Record<RoleId, [RoleId, number][]>> = {
  fakeout: [['redirect', 0.5], ['speed', 0.3]],
  redirect: [['fakeout', 0.5], ['support', 0.3]],
  intimidate: [['statdrop' as RoleId, 0.5], ['support', 0.3]],
  speed: [['trickroom', 1]],
  trickroom: [['speed', 0.4]],
  pivot: [['support', 0.3]],
  support: [['redirect', 0.4], ['fakeout', 0.3]],
  spread: [],
  priority: [['fast', 0.3]],
  setup: [],
};

export function memberJobs(team: Team, index: number): Job[] {
  const ms = membersOf(team);
  const pos = team.members.slice(0, index + 1).filter((m) => m.species).length - 1;
  const me = ms[pos];
  if (!me) return [];
  const rest = ms.filter((_, i) => i !== pos);
  const jobs: Job[] = [];
  const myRoles = rolesOf(me.set, me.form, me.ability);
  const restRoles = new Set(rest.flatMap((m) => functionalRoles(rolesOf(m.set, m.form, m.ability))));

  // 1. Roles que solo tiene él
  for (const r of functionalRoles(myRoles)) {
    if (r === 'speed' && myRoles.includes('trickroom')) continue; // ya cuenta como Espacio Raro
    if (!restRoles.has(r)) jobs.push({key: `rol:${r}`, kind: 'rol', label: `Único con ${ROLES[r].label}`, weight: 3});
  }

  // 2. Rasgos de los que el equipo iría justo (atacantes, rápidos, lentos, aguante)
  const style = styleOfTeam(team);
  for (const r of TRAITS) {
    if (!myRoles.includes(r)) continue;
    const others = rest.filter((m) => rolesOf(m.set, m.form, m.ability).includes(r)).length;
    const want = style.counts[r] ?? 0;
    if (others < want) jobs.push({key: `rasgo:${r}`, kind: 'rasgo', label: `${ROLES[r].label} (sin él te quedan ${others})`, weight: 1.5});
  }

  // 3. Tipos a los que solo él pega supereficaz
  const onlyMe = TYPE_NAMES.filter((t) => hitsSE(me.set, t) && !rest.some((m) => hitsSE(m.set, t)));
  for (const t of onlyMe) jobs.push({key: `ataque:${t}`, kind: 'ataque', label: `Único que pega supereficaz a ${TYPES[t].nameEs}`, weight: 1});

  // 4. Debilidades del equipo que tapa (sin él serían debilidad compartida)
  const restTeam: Team = {...team, members: team.members.map((m, i) => (i === index ? {...m, species: null} : m))};
  const before = new Set(sharedWeaknesses(team));
  for (const t of sharedWeaknesses(restTeam)) {
    if (!before.has(t)) jobs.push({key: `defensa:${t}`, kind: 'defensa', label: `Tapa la debilidad a ${TYPES[t].nameEs}`, weight: 1.5});
  }

  // 5. Combos en los que participa
  for (const c of combosWith(me.set, me.form, me.ability, rest).combos) {
    jobs.push({key: `combo:${c.key}`, kind: 'combo', label: c.text, weight: 2});
  }
  return jobs;
}

/** Cuánto cubre un candidato un trabajo (0 a 1) */
function covers(job: Job, c: Cand, rest: Member[], restTeam: Team, slot: number): number {
  const [kind, what] = [job.kind, job.key.split(':').slice(1).join(':')];
  if (kind === 'rol') {
    const r = what as RoleId;
    const roles = functionalRoles(c.roles);
    if (roles.includes(r)) return 1;
    return Math.max(0, ...(SIMILAR[r] ?? []).map(([x, v]) => (roles.includes(x) || c.roles.includes(x) ? v : 0)));
  }
  if (kind === 'rasgo') return c.roles.includes(what as RoleId) ? 1 : 0;
  if (kind === 'ataque') return hitsSE(c.set, what) ? 1 : 0;
  if (kind === 'defensa') {
    const e = effectiveness(what, c.form.types, c.ability);
    if (e < 1) return 1;
    if (e === 1) {
      // Neutro: ayuda un poco, y del todo si así deja de ser debilidad compartida
      const next: Team = {...restTeam, members: restTeam.members.map((m, i) => (i === slot ? c.set : m))};
      return sharedWeaknesses(next).includes(what) ? 0.3 : 1;
    }
    return 0;
  }
  if (kind === 'combo') {
    const keys = combosWith(c.set, c.form, c.ability, rest).combos.map((x) => `combo:${x.key}`);
    if (keys.includes(job.key)) return 1;
    // Mismo tipo de combo (p. ej. aprovecha otro clima / otro ataque en área): parcial
    const family = job.key.split(':').slice(0, 2).join(':');
    return keys.some((k) => k.startsWith(family)) ? 0.5 : 0;
  }
  return 0;
}

// ---------- Sustitutos ----------

export interface Substitute {
  species: Species;
  set: PokemonSet;
  /** 0-1: cuánto del trabajo del que sale cubre */
  coverage: number;
  covered: string[];
  partial: string[];
  notCovered: string[];
  gains: string[];
  warnings: string[];
  /** Se juega con alguno de tus Pokémon (desempate) */
  pairs: string[];
  score: number;
}

/** Fracción de equipos top de `a` que también llevan a `b` */
function pairRate(a: string, b: string): {rate: number; n: number} {
  let withA = 0;
  let both = 0;
  for (const t of TOUR_TEAMS) {
    const ids = t.m.map((m) => m.s);
    if (!ids.includes(a)) continue;
    withA++;
    if (ids.includes(b)) both++;
  }
  return {rate: withA >= 10 ? both / withA : 0, n: both};
}

const typeList = (ts: string[]) => ts.map((t) => TYPES[t]?.nameEs ?? t).join(', ');

export function substitutesFor(team: Team, index: number, limit = 5): Substitute[] {
  const target = team.members[index];
  if (!target?.species) return [];
  const jobs = memberJobs(team, index);
  const totalWeight = jobs.reduce((n, j) => n + j.weight, 0);
  const ms = membersOf(team);
  const pos = team.members.slice(0, index + 1).filter((m) => m.species).length - 1;
  const rest = ms.filter((_, i) => i !== pos);
  const restTeam: Team = {...team, members: team.members.map((m, i) => (i === index ? {...m, species: null} : m))};
  const inTeam = new Set(ms.map((m) => m.set.species));
  const usedItems = new Set(team.members.filter((_, i) => i !== index).map((m) => m.item).filter(Boolean) as string[]);

  const beforeDangers = new Set(sharedWeaknesses(team));
  const beforeThreats = new Set(teamThreats(team).map((t) => t.id));
  const myCombos = new Set(combosWith(ms[pos].set, ms[pos].form, ms[pos].ability, rest).combos.map((c) => c.key));

  const pool = USAGE.available ? USAGE.pokemon.slice(0, 150).map((p) => SPECIES[p.id]).filter(Boolean) : SPECIES_LIST;
  const out: Substitute[] = [];

  for (const s of pool) {
    if (inTeam.has(s.id)) continue;
    const set = commonSet(s, usedItems);
    const bf = battleForm(set, true);
    if (!bf) continue;
    const c: Cand = {set, form: bf.form, ability: bf.ability, roles: rolesOf(set, bf.form, bf.ability)};

    // Cuánto del trabajo cubre
    const covered: string[] = [];
    const partial: string[] = [];
    const notCovered: string[] = [];
    let got = 0;
    for (const j of jobs) {
      const v = covers(j, c, rest, restTeam, index);
      got += v * j.weight;
      (v >= 1 ? covered : v > 0 ? partial : notCovered).push(j.label);
    }
    const coverage = totalWeight ? got / totalWeight : 1;
    if (coverage < 0.5) continue; // no hace un trabajo parecido

    // Qué mejora (además de cubrir el trabajo)
    const next: Team = {...team, members: team.members.map((m, i) => (i === index ? set : m))};
    const afterDangers = sharedWeaknesses(next);
    const gains: string[] = [];
    const warnings: string[] = [];
    let gainScore = 0;
    const fixed = [...beforeDangers].filter((t) => !afterDangers.includes(t));
    const added = afterDangers.filter((t) => !beforeDangers.has(t));
    if (fixed.length) { gains.push(`Quita la debilidad compartida a ${typeList(fixed)}`); gainScore += fixed.length * 2; }
    if (added.length) { warnings.push(`Nueva debilidad compartida a ${typeList(added)}`); gainScore -= added.length * 2.5; }
    const afterThreats = teamThreats(next);
    const answered = [...beforeThreats].filter((t) => !afterThreats.some((x) => x.id === t));
    const newThreats = afterThreats.filter((t) => !beforeThreats.has(t.id));
    if (answered.length) { gains.push(`Responde a ${answered.map((id) => SPECIES[id]?.nameEs).join(', ')}`); gainScore += answered.length * 1.5; }
    if (newThreats.length) { warnings.push(`Más vulnerable a ${newThreats.map((t) => t.form.nameEs).join(', ')}`); gainScore -= newThreats.length * 1.5; }
    const {combos, clashes} = combosWith(set, c.form, c.ability, rest);
    // Solo combos con peso ("velocidad media con Viento Afín" sale en casi todos y no aporta)
    const newCombos = combos.filter((x) => !myCombos.has(x.key) && x.score >= 2).sort((a, b) => b.score - a.score);
    for (const x of newCombos.slice(0, 2)) { gains.push(x.text); gainScore += x.score; }
    warnings.push(...clashes);
    const extraRoles = functionalRoles(c.roles).filter((r) => !new Set(rest.flatMap((m) => functionalRoles(rolesOf(m.set, m.form, m.ability)))).has(r) && !jobs.some((j) => j.key === `rol:${r}`));
    if (extraRoles.length) { gains.push(`Además aporta ${extraRoles.map((r) => ROLES[r].label).join(', ')}`); gainScore += extraRoles.length; }

    if (gainScore <= 0 && coverage < 0.95) continue; // ni lo hace igual ni mejora nada

    // Desempate: se juega con alguno de tus Pokémon en equipos top (por parejas, no copia equipos)
    const pairs = rest.map((m) => ({m, ...pairRate(m.set.species!, s.id)})).filter((x) => x.rate >= 0.2).sort((a, b) => b.rate - a.rate);
    const pairText = pairs.slice(0, 2).map((x) => `${x.m.name} (${Math.round(x.rate * 100)} % de sus equipos)`);

    const score = coverage * 10 + gainScore + Math.min(1.5, pairs.length * 0.5);
    out.push({species: s, set, coverage, covered, partial, notCovered, gains, warnings: [...new Set(warnings)], pairs: pairText, score});
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

/** Lo que aporta cada miembro, en peso (para ver quién aporta menos) */
export function memberValue(team: Team, index: number): number {
  return memberJobs(team, index).reduce((n, j) => n + j.weight, 0);
}
