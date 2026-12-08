// Sinergias del equipo: roles, cobertura frente al meta, combos y núcleos defensivos.
import {ABILITIES, MOVES, SPECIES, SPECIES_LIST, TYPE_NAMES, TYPES, type Species, type SpeciesBase} from './data';
import {ESSENTIAL, ROLES, TRAITS, rolesOf, type RoleId} from './roles';
import {archetypeOf, styleStats, tournamentPartners} from './teams';
import {battleForm, effectiveness, type PokemonSet, type Team} from './team';
import {USAGE, USAGE_BY_ID, commonSet} from './usage';

// ---------- Utilidades ----------

export interface Member {
  set: PokemonSet;
  form: SpeciesBase;
  ability: string | null;
  name: string;
}

export const membersOf = (team: Team): Member[] =>
  team.members.filter((m) => m.species).map((set) => {
    const bf = battleForm(set, true)!;
    return {set, form: bf.form, ability: bf.ability, name: bf.isMega ? bf.form.nameEs : SPECIES[set.species!].nameEs};
  });

const damagingMoves = (set: PokemonSet) =>
  set.moves.filter(Boolean).map((m) => MOVES[m!]).filter((m) => m && m.category !== 'Status' && m.basePower > 0);

/** Mejor multiplicador de los ataques de un set contra un objetivo */
function bestHit(set: PokemonSet, target: SpeciesBase, targetAbility: string | null) {
  let best = 0;
  let move = '';
  for (const m of damagingMoves(set)) {
    const e = effectiveness(m.type, target.types, targetAbility);
    if (e > best) { best = e; move = m.id; }
  }
  return {best, move};
}

/** Tipos que son debilidad compartida del equipo (3+ débiles, o 2 y nadie resiste) */
export function sharedWeaknesses(team: Team): string[] {
  const ms = membersOf(team);
  return TYPE_NAMES.filter((t) => {
    const es = ms.map((m) => effectiveness(t, m.form.types, m.ability));
    const weak = es.filter((x) => x > 1).length;
    const resist = es.filter((x) => x < 1).length;
    return weak >= 3 || (weak >= 2 && resist === 0);
  });
}

// ---------- Roles ----------

/** Estilo efectivo del equipo: el elegido o, en automático, el detectado */
export function teamStyle(team: Team): string {
  if (team.style && team.style !== 'auto') return team.style;
  const sets = team.members.filter((m) => m.species);
  return sets.length ? archetypeOf(sets) : 'balance';
}

/** Estadísticas del estilo efectivo del equipo */
export function styleOfTeam(team: Team) {
  const id = teamStyle(team);
  return styleStats().find((s) => s.id === id) ?? styleStats()[0];
}

/** Roles que debería tener el equipo según su estilo (de los equipos de torneo si hay datos) */
export function targetRoles(team: Team): RoleId[] {
  if (team.roleTarget) return team.roleTarget as RoleId[];
  const id = teamStyle(team);
  return styleStats().find((s) => s.id === id)?.roles ?? styleStats()[0].roles;
}

export interface RoleRow {
  role: RoleId;
  /** Quién del equipo lo tiene */
  who: string[];
  /** Para rasgos: cuántos suelen llevar los equipos top (si no, null) */
  want: number | null;
  /** % de equipos top del estilo que lo tienen (si no es rasgo) */
  freq: number | null;
  /** Si falta, ¿es imprescindible para el estilo? (sale en rojo) */
  essential: boolean;
  ok: boolean;
}

export interface TeamRoles {
  byMember: {name: string; formName: string; roles: RoleId[]}[];
  /** Imprescindibles del estilo (o elegidos a mano) que faltan */
  missing: RoleId[];
  /** Comparación con los equipos top del estilo */
  rows: RoleRow[];
}

export function teamRoles(team: Team): TeamRoles {
  const ms = membersOf(team);
  const byMember = ms.map((m) => ({name: m.name, formName: m.form.name, roles: rolesOf(m.set, m.form, m.ability)}));
  const whoHas = (r: RoleId) => byMember.filter((m) => m.roles.includes(r) || (r === 'speed' && m.roles.includes('trickroom'))).map((m) => m.name);
  if (!ms.length) return {byMember, missing: [], rows: []};

  // Roles elegidos a mano: todos son imprescindibles
  if (team.roleTarget) {
    const rows = (team.roleTarget as RoleId[]).map((r) => {
      const who = whoHas(r);
      return {role: r, who, want: null, freq: null, essential: true, ok: who.length > 0};
    });
    return {byMember, missing: rows.filter((x) => !x.ok).map((x) => x.role), rows};
  }

  const id = teamStyle(team);
  const st = styleStats().find((s) => s.id === id) ?? styleStats()[0];
  const essential = ESSENTIAL[id] ?? [];
  const functional = [...new Set([...essential, ...st.roles])];
  const rows: RoleRow[] = [
    ...functional.map((r) => {
      const who = whoHas(r);
      return {role: r, who, want: null, freq: st.freq[r] ?? null, essential: essential.includes(r), ok: who.length > 0};
    }),
    ...TRAITS.filter((r) => (st.counts[r] ?? 0) > 0).map((r) => {
      const who = whoHas(r);
      const want = st.counts[r] ?? 0;
      return {role: r, who, want, freq: null, essential: false, ok: who.length >= want};
    }),
  ];
  return {byMember, missing: rows.filter((x) => x.essential && !x.ok).map((x) => x.role), rows};
}

// ---------- Amenazas del meta ----------

export interface Threat {
  id: string;
  form: SpeciesBase;
  usage: number;
  /** Miembros a los que pega supereficaz con sus ataques habituales */
  threatens: string[];
  /** Mejor golpe del equipo contra él (multiplicador) */
  teamBest: number;
}

interface MetaMon {
  id: string;
  set: PokemonSet;
  form: SpeciesBase;
  ability: string | null;
  usage: number;
}

let metaCache: MetaMon[] | null = null;
function metaMons(): MetaMon[] {
  if (metaCache) return metaCache;
  metaCache = USAGE.pokemon.slice(0, 40).map((u) => {
    const set = commonSet(SPECIES[u.id]);
    const bf = battleForm(set, true)!;
    return {id: u.id, set, form: bf.form, ability: bf.ability, usage: u.usage};
  });
  return metaCache;
}

/** Pokémon del meta a los que nadie del equipo pega supereficaz y que amenazan a 2 o más */
export function teamThreats(team: Team): Threat[] {
  if (!USAGE.available) return [];
  const ms = membersOf(team);
  if (ms.length === 0) return [];
  const out: Threat[] = [];
  for (const t of metaMons()) {
    if (ms.some((m) => m.set.species === t.id)) continue;
    const teamBest = Math.max(0, ...ms.map((m) => bestHit(m.set, t.form, t.ability).best));
    const threatens = ms.filter((m) => bestHit(t.set, m.form, m.ability).best > 1).map((m) => m.name);
    if (teamBest <= 1 && threatens.length >= 2) out.push({id: t.id, form: t.form, usage: t.usage, threatens, teamBest});
  }
  return out.sort((a, b) => b.threatens.length - a.threatens.length || b.usage - a.usage).slice(0, 8);
}

// ---------- Combos ----------

const WEATHER_SETTERS: Record<string, string> = {drought: 'sun', megasol: 'sun', drizzle: 'rain', sandstream: 'sand', snowwarning: 'snow'};
const WEATHER_MOVES: Record<string, string> = {sunnyday: 'sun', raindance: 'rain', sandstorm: 'sand', snowscape: 'snow'};
const WEATHER_ABUSERS: Record<string, {abilities: string[]; moves: string[]; types: string[]}> = {
  sun: {abilities: ['chlorophyll', 'solarpower', 'protosynthesis', 'flowergift', 'harvest'], moves: ['solarbeam', 'solarblade', 'weatherball'], types: ['Fire']},
  rain: {abilities: ['swiftswim', 'raindish', 'hydration', 'dryskin'], moves: ['thunder', 'hurricane', 'weatherball', 'electroshot'], types: ['Water']},
  sand: {abilities: ['sandrush', 'sandforce', 'sandveil'], moves: ['weatherball', 'shoreup'], types: ['Rock']},
  snow: {abilities: ['slushrush', 'icebody', 'snowcloak'], moves: ['blizzard', 'auroraveil', 'weatherball'], types: ['Ice']},
};
const WEATHER_NAME: Record<string, string> = {sun: 'el sol', rain: 'la lluvia', sand: 'la arena', snow: 'la nieve'};

const TERRAIN_SETTERS: Record<string, string> = {grassysurge: 'grassy', electricsurge: 'electric', psychicsurge: 'psychic', mistysurge: 'misty'};
const TERRAIN_MOVES: Record<string, string> = {grassyterrain: 'grassy', electricterrain: 'electric', psychicterrain: 'psychic', mistyterrain: 'misty'};
const TERRAIN_ABUSERS: Record<string, {abilities: string[]; moves: string[]}> = {
  grassy: {abilities: ['grasspelt'], moves: ['grassyglide']},
  electric: {abilities: ['surgesurfer', 'quarkdrive'], moves: ['risingvoltage']},
  psychic: {abilities: [], moves: ['expandingforce']},
  misty: {abilities: [], moves: ['mistyexplosion']},
};
const TERRAIN_NAME: Record<string, string> = {grassy: 'Campo de Hierba', electric: 'Campo Eléctrico', psychic: 'Campo Psíquico', misty: 'Campo de Niebla'};

/** Ataques en área que también golpean al aliado, y quién es inmune */
const FRIENDLY_FIRE: Record<string, (types: string[], ability: string | null) => boolean> = {
  earthquake: (t, a) => t.includes('Flying') || a === 'levitate' || a === 'eartheater',
  bulldoze: (t: string[], a: string | null) => t.includes('Flying') || a === 'levitate' || a === 'eartheater',
  discharge: (t, a) => t.includes('Ground') || ['voltabsorb', 'lightningrod', 'motordrive'].includes(a ?? ''),
  surf: (_t, a) => ['waterabsorb', 'stormdrain', 'dryskin'].includes(a ?? ''),
  lavaplume: (_t, a) => a === 'flashfire' || a === 'wellbakedbody',
  sludgewave: (types) => types.includes('Steel'),
};

const weatherOf = (m: {set: PokemonSet; ability: string | null}) =>
  [...new Set([WEATHER_SETTERS[m.ability ?? ''], WEATHER_SETTERS[m.set.ability ?? ''], ...m.set.moves.map((mv) => WEATHER_MOVES[mv ?? ''])].filter(Boolean) as string[])];
const terrainOf = (m: {set: PokemonSet; ability: string | null}) =>
  [...new Set([TERRAIN_SETTERS[m.ability ?? ''], TERRAIN_SETTERS[m.set.ability ?? ''], ...m.set.moves.map((mv) => TERRAIN_MOVES[mv ?? ''])].filter(Boolean) as string[])];

function abuses(set: PokemonSet, form: SpeciesBase, ability: string | null, kind: 'weather' | 'terrain', w: string, allowStab = true): string | null {
  const list = kind === 'weather' ? WEATHER_ABUSERS[w] : TERRAIN_ABUSERS[w];
  if (!list) return null;
  const ab = [ability, set.ability].find((a) => a && list.abilities.includes(a));
  if (ab) return ABILITIES[ab]?.nameEs ?? ab;
  const mv = set.moves.find((m) => m && list.moves.includes(m));
  if (mv) return MOVES[mv]?.nameEs ?? mv;
  if (kind === 'weather' && allowStab) {
    const types = WEATHER_ABUSERS[w].types;
    const stab = damagingMoves(set).find((m) => types.includes(m.type) && form.types.includes(m.type));
    if (stab) return `${MOVES[stab.id].nameEs} potenciado`;
  }
  return null;
}

// ---------- Combos con el resto del equipo ----------

export interface Combo {
  /** Clave estable del combo (para saber si un sustituto lo mantiene) */
  key: string;
  text: string;
  score: number;
}

/** Combos de un Pokémon (set + forma + habilidad) con los demás miembros (`rest`) */
export function combosWith(set: PokemonSet, form: SpeciesBase, ability: string | null, rest: Member[]): {combos: Combo[]; clashes: string[]} {
  const combos: Combo[] = [];
  const clashes: string[] = [];
  const roles = rolesOf(set, form, ability);
  const restRoles = rest.map((m) => rolesOf(m.set, m.form, m.ability));

  const teamWeather = new Map<string, string>();
  const teamTerrain = new Map<string, string>();
  rest.forEach((m) => {
    weatherOf(m).forEach((w) => teamWeather.set(w, m.name));
    terrainOf(m).forEach((t) => teamTerrain.set(t, m.name));
  });
  const myWeather = weatherOf({set, ability});
  const myTerrain = terrainOf({set, ability});

  for (const [w, who] of teamWeather) {
    if (myWeather.includes(w)) continue;
    const strong = abuses(set, form, ability, 'weather', w, false);
    const how = strong ?? abuses(set, form, ability, 'weather', w);
    if (how) combos.push({key: `abusa-clima:${w}`, text: `Aprovecha ${WEATHER_NAME[w]} de ${who} (${how})`, score: strong ? 3 : 1});
  }
  for (const w of myWeather) {
    const abusers = rest.filter((m) => !weatherOf(m).includes(w) && abuses(m.set, m.form, m.ability, 'weather', w, false));
    if (abusers.length && !teamWeather.has(w)) combos.push({key: `pone-clima:${w}`, text: `Pone ${WEATHER_NAME[w]} para ${abusers.map((m) => m.name).join(', ')}`, score: 3});
    const clash = [...teamWeather.keys()].find((x) => x !== w);
    if (clash) clashes.push(`Su clima choca con ${WEATHER_NAME[clash]} de ${teamWeather.get(clash)}`);
  }
  for (const [t, who] of teamTerrain) {
    const how = abuses(set, form, ability, 'terrain', t);
    if (how) combos.push({key: `abusa-campo:${t}`, text: `Aprovecha el ${TERRAIN_NAME[t]} de ${who} (${how})`, score: 2.5});
  }
  for (const t of myTerrain) {
    const abusers = rest.filter((m) => abuses(m.set, m.form, m.ability, 'terrain', t));
    if (abusers.length && !teamTerrain.has(t)) combos.push({key: `pone-campo:${t}`, text: `Pone ${TERRAIN_NAME[t]} para ${abusers.map((m) => m.name).join(', ')}`, score: 2.5});
  }

  const trSetter = rest.find((_, i) => restRoles[i].includes('trickroom'));
  const slowHitters = rest.filter((_, i) => restRoles[i].includes('slow') && (restRoles[i].includes('physical') || restRoles[i].includes('special')));
  const hitter = roles.includes('physical') || roles.includes('special');
  if (trSetter && roles.includes('slow') && hitter) {
    combos.push({key: 'lento-er', text: `Atacante lento: se mueve primero con el Espacio Raro de ${trSetter.name}`, score: 3});
  }
  if (slowHitters.length >= 1 && roles.includes('trickroom') && !trSetter) {
    combos.push({key: 'pone-er', text: `Pone Espacio Raro para ${slowHitters.map((m) => m.name).join(', ')}`, score: 3});
  }
  const tailwind = rest.find((m) => m.set.moves.includes('tailwind'));
  if (tailwind && !roles.includes('fast') && !roles.includes('slow') && hitter) {
    combos.push({key: 'medio-va', text: `Velocidad media que dobla con el Viento Afín de ${tailwind.name}`, score: 1.5});
  }
  const fastHitters = rest.filter((_, i) => !restRoles[i].includes('fast') && !restRoles[i].includes('slow') && (restRoles[i].includes('physical') || restRoles[i].includes('special')));
  if (set.moves.includes('tailwind') && !tailwind && fastHitters.length >= 2) {
    combos.push({key: 'pone-va', text: `Pone Viento Afín para ${fastHitters.map((m) => m.name).join(', ')}`, score: 2});
  }
  const enablers = rest.filter((_, i) => restRoles[i].includes('fakeout') || restRoles[i].includes('redirect'));
  const setuppers = rest.filter((_, i) => restRoles[i].includes('setup'));
  if (enablers.length && roles.includes('setup')) {
    combos.push({key: 'setup-protegido', text: `Sube stats protegido por ${enablers.map((m) => m.name).join(', ')} (Sorpresa/redirección)`, score: 2});
  }
  if (setuppers.length && (roles.includes('redirect') || roles.includes('fakeout'))) {
    combos.push({key: 'protege-setup', text: `Protege a ${setuppers.map((m) => m.name).join(', ')} mientras sube stats`, score: 2});
  }
  // Ataques en área que golpean al aliado: inmunidad en ambos sentidos
  for (const m of rest) {
    for (const mv of m.set.moves) {
      if (mv && FRIENDLY_FIRE[mv] && FRIENDLY_FIRE[mv](form.types, ability)) {
        combos.push({key: `inmune:${mv}`, text: `Inmune al ${MOVES[mv].nameEs} de ${m.name}: puede usarlo sin dañarle`, score: 2});
      }
    }
  }
  for (const mv of set.moves) {
    if (!mv || !FRIENDLY_FIRE[mv]) continue;
    const immune = rest.filter((m) => FRIENDLY_FIRE[mv](m.form.types, m.ability));
    if (immune.length) combos.push({key: `area-segura:${mv}`, text: `Su ${MOVES[mv].nameEs} no daña a ${immune.map((m) => m.name).join(', ')}`, score: 1.5});
  }
  return {combos, clashes};
}

// ---------- Sugerencias ----------

export type ReasonKind = 'rol' | 'cobertura' | 'combo' | 'defensa' | 'meta' | 'torneo';
export interface Reason { kind: ReasonKind; text: string; weight?: number }

export interface Suggestion {
  species: Species;
  set: PokemonSet;
  roles: RoleId[];
  score: number;
  reasons: Reason[];
  warnings: string[];
}

export function suggest(team: Team, limit = 8): Suggestion[] {
  const ms = membersOf(team);
  if (ms.length === 0) return [];
  const inTeam = new Set(ms.map((m) => m.set.species!));
  const {missing} = teamRoles(team);
  const threats = teamThreats(team);
  const dangers = sharedWeaknesses(team);
  const usedItems = new Set(ms.map((m) => m.set.item).filter(Boolean) as string[]);

  // Candidatos: los 120 más usados (o todos si no hay datos de uso)
  const pool = USAGE.available ? USAGE.pokemon.slice(0, 120).map((p) => SPECIES[p.id]).filter(Boolean) : SPECIES_LIST;
  const out: Suggestion[] = [];

  for (const s of pool) {
    if (inTeam.has(s.id)) continue;
    const set = commonSet(s, usedItems);
    const bf = battleForm(set, true)!;
    const form = bf.form;
    const ability = bf.ability;
    const roles = rolesOf(set, form, ability);
    const reasons: Reason[] = [];
    const warnings: string[] = [];
    let score = 0;

    // 1. Rol que le falta al equipo
    const fills = roles.filter((r) => missing.includes(r) || (r === 'trickroom' && missing.includes('speed')));
    if (fills.length) {
      score += fills.length * 3;
      reasons.push({kind: 'rol', text: `Aporta lo que falta: ${fills.map((r) => ROLES[r].label).join(', ')}`, weight: fills.length * 3});
    }

    // 2. Cobertura: pega supereficaz a amenazas que el equipo no cubre
    if (USAGE.available) {
      const covered = threats.map((t) => ({t, hit: bestHit(set, t.form, null)})).filter(({hit}) => hit.best > 1);
      if (covered.length) {
        score += covered.length * 2;
        reasons.push({kind: 'cobertura', text: `Pega supereficaz a amenazas que no cubres: ${covered.map(({t, hit}) => `${t.form.nameEs} (${MOVES[hit.move]?.nameEs})`).join(', ')}`, weight: covered.length * 2});
      }
    }

    // 3. Combos con el equipo
    const {combos, clashes} = combosWith(set, form, ability, ms);
    for (const c of combos) { score += c.score; reasons.push({kind: 'combo', text: c.text, weight: c.score}); }
    warnings.push(...clashes);

    // 4. Núcleo defensivo: cubre tus debilidades y el equipo cubre las suyas
    const resists = dangers.filter((t) => effectiveness(t, form.types, ability) < 1);
    const ownWeak = TYPE_NAMES.filter((t) => effectiveness(t, form.types, ability) > 1);
    const coveredWeak = ownWeak.filter((t) => ms.some((m) => effectiveness(t, m.form.types, m.ability) < 1));
    if (resists.length) {
      score += resists.length * 2;
      const backed = ownWeak.length && coveredWeak.length === ownWeak.length;
      if (backed) score += 1.5;
      reasons.push({
        weight: resists.length * 2 + (backed ? 1.5 : 0),
        kind: 'defensa',
        text: `Resiste ${resists.map((t) => TYPES[t].nameEs).join(', ')} (tu debilidad compartida)` +
          (backed ? `, y tu equipo resiste todas sus debilidades (${ownWeak.map((t) => TYPES[t].nameEs).join(', ')})` : ''),
      });
    }
    const worse = dangers.filter((t) => effectiveness(t, form.types, ability) > 1);
    if (worse.length) { score -= worse.length * 2; warnings.push(`También es débil a ${worse.map((t) => TYPES[t].nameEs).join(', ')}`); }

    // 5. Se usa junto a tus Pokémon en el meta
    const u = USAGE_BY_ID[s.id];
    if (u) {
      const mates = ms.map((m) => ({m, v: USAGE_BY_ID[m.set.species!]?.teammates.find(([t]) => t === s.id)?.[1] ?? 0})).filter((x) => x.v >= 15);
      if (mates.length) {
        score += mates.reduce((n, x) => n + x.v / 25, 0);
        reasons.push({kind: 'meta', text: `Se juega mucho junto a ${mates.map((x) => `${x.m.name} (${Math.round(x.v)} %)`).join(', ')}`});
      }
    }

    // 6. Va junto a los tuyos en equipos de torneo que quedaron arriba
    const tp = tournamentPartners(team, s.id);
    if (tp.count >= 2) {
      score += Math.min(2, tp.count / 5); // solo desempate: no debe arrastrar hacia equipos concretos
      reasons.push({kind: 'torneo', text: `En ${tp.count} equipos de torneo top junto a ${tp.with.join(', ')}`});
    }

    // Sin roles nuevos ni combos, la sinergia es pobre: no se sugiere
    if (reasons.some((r) => r.kind !== 'meta')) out.push({species: s, set, roles, score, reasons, warnings: [...new Set(warnings)]});
  }

  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}
