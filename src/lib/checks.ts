// Resumen del equipo personalizable.
// Cada comprobación busca movimientos y/o habilidades en el equipo.
// Las "integradas" (megas, objetos, clima, equipo completo) no se editan, solo se ocultan.
import {ABILITIES, ITEMS, MOVES, SPECIES} from './data';
import {megaFor, type PokemonSet, type Team} from './team';

export interface CheckRule {
  id: string;
  label: string;
  /** Categoría automática (añade sola todos sus movimientos y habilidades) */
  auto?: string | null;
  /** true si la categoría la eligió el usuario a mano (no se cambia al renombrar) */
  autoManual?: boolean;
  moves: string[];
  abilities: string[];
  /** Obligatoria: sale en rojo si nadie la cumple. Opcional: solo informa. */
  required: boolean;
  /** Mensaje cuando nadie la cumple */
  hint: string;
}

// ---------- Categorías automáticas ----------

export interface AutoCategory {
  id: string;
  label: string;
  /** Palabras del nombre de la comprobación que la activan (sin tildes) */
  keywords: string[];
  /** Habilidades que también cuentan */
  abilities: string[];
}

export const AUTO_CATEGORIES: AutoCategory[] = [
  {id: 'priority', label: 'Prioridad', keywords: ['prioridad', 'priority', 'prio'], abilities: ['prankster', 'galewings', 'triage']},
  {id: 'spread', label: 'Ataques en área', keywords: ['area', 'spread', 'ambos rivales'], abilities: []},
  {id: 'pivot', label: 'Pivote', keywords: ['pivot', 'pivote', 'u-turn'], abilities: []},
  {id: 'protect', label: 'Protección', keywords: ['protec', 'protect', 'guardia'], abilities: []},
  {id: 'speedcontrol', label: 'Control de velocidad', keywords: ['velocidad', 'speed'], abilities: []},
  {id: 'statdrop', label: 'Bajar stats rivales', keywords: ['bajar', 'bajada', 'debuff', 'reducir'], abilities: ['intimidate']},
  {id: 'setup', label: 'Mejora de stats (setup)', keywords: ['setup', 'mejora', 'subir', 'boost'], abilities: []},
  {id: 'heal', label: 'Curación', keywords: ['cura', 'recuper', 'heal', 'sanar'], abilities: []},
  {id: 'weather', label: 'Clima', keywords: ['clima', 'weather', 'lluvia', 'sol ', 'arena', 'nieve'], abilities: ['drought', 'drizzle', 'sandstream', 'snowwarning', 'megasol']},
  {id: 'terrain', label: 'Campo', keywords: ['campo', 'terreno', 'terrain'], abilities: ['grassysurge', 'electricsurge', 'psychicsurge', 'mistysurge']},
  {id: 'screens', label: 'Pantallas', keywords: ['pantalla', 'screen', 'reflejo', 'velo aurora'], abilities: []},
  {id: 'status', label: 'Estados alterados', keywords: ['estado', 'status', 'quemar', 'paraliz', 'dormir', 'sueno'], abilities: []},
  {id: 'redirect', label: 'Redirección', keywords: ['redirec', 'senuelo', 'follow me'], abilities: ['lightningrod', 'stormdrain']},
].map((c) => ({...c, abilities: c.abilities.filter((a) => ABILITIES[a])}));

export const categoryById = (id: string | null | undefined) => AUTO_CATEGORIES.find((c) => c.id === id) ?? null;

/** Quita tildes y pasa a minúsculas */
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Categoría que corresponde al nombre que ha escrito el usuario, si hay alguna */
export function detectCategory(label: string): string | null {
  const l = ` ${norm(label)} `;
  return AUTO_CATEGORIES.find((c) => c.keywords.some((k) => l.includes(k)))?.id ?? null;
}

/** Movimientos que incluye una categoría */
export const categoryMoves = (id: string) => Object.values(MOVES).filter((m) => m.tags?.includes(id)).map((m) => m.id);

export type BuiltinId = 'megas' | 'items' | 'weather' | 'complete';

export interface Checklist {
  rules: CheckRule[];
  hiddenBuiltins: BuiltinId[];
}

export const BUILTIN_LABELS: Record<BuiltinId, string> = {
  megas: 'Megas',
  items: 'Objetos sin repetir',
  weather: 'Clima',
  complete: 'Equipo completo',
};

export const DEFAULT_CHECKLIST: Checklist = {
  hiddenBuiltins: [],
  rules: [
    {id: 'fakeout', label: 'Sorpresa', moves: ['fakeout'], abilities: [], required: true, hint: 'Nadie lleva Sorpresa.'},
    {id: 'intimidate', label: 'Intimidación', moves: [], abilities: ['intimidate'], required: true, hint: 'Nadie tiene Intimidación.'},
    {id: 'speed', label: 'Control de velocidad', auto: 'speedcontrol', moves: [], abilities: [], required: true, hint: 'Sin Viento Afín, Espacio Raro, Viento Hielo...'},
    {id: 'antitr', label: 'Respuesta a Espacio Raro', moves: ['taunt', 'imprison', 'trickroom', 'encore'], abilities: [], required: true, hint: 'Sin Mofa, Espacio Raro propio, Otra Vez...'},
    {
      id: 'antiprio', label: 'Freno a prioridades', moves: ['quickguard'], required: false,
      abilities: ['psychicsurge', 'armortail', 'queenlymajesty', 'dazzling'],
      hint: 'Nada que bloquee prioridades (Psicogénesis, Cola Armadura, Anticipo...). No siempre hace falta.',
    },
    {id: 'redirection', label: 'Redirección', auto: 'redirect', moves: [], abilities: [], required: false, hint: 'Sin Señuelo ni Polvo Ira.'},
  ].map((r) => ({...r, moves: r.moves.filter((m) => MOVES[m]), abilities: r.abilities.filter((a) => ABILITIES[a])})),
};

export const newRule = (): CheckRule => ({
  id: crypto.randomUUID(), label: 'Nueva comprobación', auto: null, moves: [], abilities: [], required: true, hint: '',
});

export interface CheckResult {
  key: string;
  label: string;
  ok: boolean | null; // null = informativo
  detail: string;
  /** Línea añadida sola porque el equipo tiene algo de esa categoría */
  auto?: boolean;
}

/**
 * Categorías que se añaden solas al resumen cuando el equipo tiene algo de ellas.
 * No están protección ni pivote (casi todos los equipos los tienen), ni Espacio Raro y
 * Viento Afín (ya van dentro de "Control de velocidad"), ni clima (tiene su propia línea).
 */
export const AUTO_SUMMARY = ['priority', 'screens', 'terrain', 'spread', 'setup', 'statdrop', 'heal', 'status'];

const WEATHER_ABILITIES: Record<string, string> = {
  drought: 'Sol', drizzle: 'Lluvia', sandstream: 'Arena', snowwarning: 'Nieve', megasol: 'Sol',
};
const WEATHER_MOVES: Record<string, string> = {
  sunnyday: 'Sol', raindance: 'Lluvia', sandstorm: 'Arena', snowscape: 'Nieve',
};

const nameOf = (set: PokemonSet) => (set.species ? SPECIES[set.species]?.nameEs : '') ?? '';
/** Habilidades que puede tener en combate: la elegida y la de su mega */
const abilitiesOf = (m: PokemonSet) => [m.ability, ...(megaFor(m)?.abilities ?? [])].filter(Boolean) as string[];

function evalRule(rule: CheckRule, members: PokemonSet[]): CheckResult {
  const cat = categoryById(rule.auto);
  const isMove = (mv: string) => rule.moves.includes(mv) || (!!cat && !!MOVES[mv]?.tags?.includes(cat.id));
  const isAbility = (a: string) => rule.abilities.includes(a) || (!!cat && cat.abilities.includes(a));
  const hits: string[] = [];
  for (const m of members) {
    for (const mv of m.moves) if (mv && isMove(mv)) hits.push(`${MOVES[mv]?.nameEs ?? mv} (${nameOf(m)})`);
    for (const a of new Set(abilitiesOf(m))) if (isAbility(a)) hits.push(`${ABILITIES[a]?.nameEs ?? a} (${nameOf(m)})`);
  }
  const empty = !cat && rule.moves.length + rule.abilities.length === 0;
  return {
    key: rule.id,
    label: rule.label,
    ok: empty ? null : hits.length > 0 ? true : rule.required ? false : null,
    detail: empty ? 'Sin movimientos ni habilidades: edítala para añadirlos.'
      : hits.length ? hits.join(', ') : (rule.hint || 'Nadie en el equipo lo cumple.'),
  };
}

export function runChecklist(team: Team, list: Checklist): CheckResult[] {
  const members = team.members.filter((m) => m.species);
  const show = (id: BuiltinId) => !list.hiddenBuiltins.includes(id);
  const out: CheckResult[] = [];

  if (show('megas')) {
    const megas = members.filter((m) => megaFor(m));
    out.push({
      key: 'megas', label: 'Megas', ok: megas.length > 0 ? true : null,
      detail: megas.length === 0 ? 'Ninguna mega en el equipo.'
        : `${megas.length}: ${megas.map(nameOf).join(', ')}${megas.length > 1 ? ' (en combate solo puedes megaevolucionar a uno)' : ''}`,
    });
  }
  if (show('items')) {
    const items = members.map((m) => m.item).filter(Boolean) as string[];
    const dup = [...new Set(items.filter((it, i) => items.indexOf(it) !== i))];
    out.push({
      key: 'items', label: 'Objetos sin repetir', ok: dup.length === 0,
      detail: dup.length === 0 ? 'Correcto.' : `Repetidos: ${dup.map((d) => ITEMS[d]?.nameEs ?? d).join(', ')}`,
    });
  }

  for (const rule of list.rules) out.push(evalRule(rule, members));

  // Líneas que aparecen solas cuando alguien del equipo tiene algo de estas categorías
  // (sin repetir las que ya cubre una comprobación de la lista)
  const covered = new Set(list.rules.map((r) => r.auto).filter(Boolean));
  for (const id of AUTO_SUMMARY) {
    if (covered.has(id)) continue;
    const cat = categoryById(id)!;
    const res = evalRule({id: `auto-${id}`, label: cat.label, auto: id, moves: [], abilities: [], required: false, hint: ''}, members);
    if (res.ok) out.push({...res, ok: null, auto: true});
  }

  if (show('weather')) {
    const weather = new Set<string>();
    for (const m of members) {
      for (const a of abilitiesOf(m)) if (WEATHER_ABILITIES[a]) weather.add(`${WEATHER_ABILITIES[a]} (${ABILITIES[a]?.nameEs}, ${nameOf(m)})`);
      for (const mv of m.moves) if (mv && WEATHER_MOVES[mv]) weather.add(`${WEATHER_MOVES[mv]} (${MOVES[mv]?.nameEs}, ${nameOf(m)})`);
    }
    out.push({key: 'weather', label: 'Clima', ok: null, detail: weather.size ? [...weather].join(', ') : 'El equipo no pone clima.'});
  }
  if (show('complete')) {
    const incomplete = members.filter((m) => m.moves.filter(Boolean).length < 4 || !m.item);
    if (members.length < 6 || incomplete.length) {
      out.push({
        key: 'complete', label: 'Equipo completo', ok: false,
        detail: [
          members.length < 6 ? `${members.length}/6 Pokémon` : '',
          incomplete.length ? `Faltan objetos o movimientos: ${incomplete.map(nameOf).join(', ')}` : '',
        ].filter(Boolean).join('. '),
      });
    }
  }
  return out;
}
