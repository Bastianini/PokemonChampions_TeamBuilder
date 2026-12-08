// Importar / exportar en el formato de texto de Pokémon Showdown.
// En Champions, Showdown escribe los puntos de stats (SP) en la línea "EVs:".
import {
  ABILITIES, ITEMS, MOVES, NATURES, SPECIES, STAT_KEYS, STAT_SHOWDOWN, findSpecies, toID,
  type StatKey,
} from './data';
import {SP_MAX, SP_TOTAL, emptySP, emptySet, type PokemonSet} from './team';

export function exportSet(set: PokemonSet): string {
  if (!set.species) return '';
  const s = SPECIES[set.species];
  const lines: string[] = [];
  lines.push(set.item ? `${s.name} @ ${ITEMS[set.item]?.name ?? set.item}` : s.name);
  if (set.ability) lines.push(`Ability: ${ABILITIES[set.ability]?.name ?? set.ability}`);
  lines.push('Level: 50');
  const sp = STAT_KEYS.filter((k) => set.sp[k] > 0).map((k) => `${set.sp[k]} ${STAT_SHOWDOWN[k]}`);
  if (sp.length) lines.push(`EVs: ${sp.join(' / ')}`);
  const nature = NATURES.find((n) => n.id === set.nature);
  if (nature) lines.push(`${nature.name} Nature`);
  for (const m of set.moves) if (m) lines.push(`- ${MOVES[m]?.name ?? m}`);
  return lines.join('\n');
}

export const exportTeam = (members: PokemonSet[]) =>
  members.map(exportSet).filter(Boolean).join('\n\n') + '\n';

const STAT_FROM_SHOWDOWN: Record<string, StatKey> = Object.fromEntries(
  STAT_KEYS.map((k) => [STAT_SHOWDOWN[k].toLowerCase(), k]),
);

/** EVs de juegos principales → SP: 4 EVs el primer punto y 8 por cada punto extra (252 → 32) */
const evToSP = (ev: number) => (ev < 4 ? 0 : Math.min(SP_MAX, Math.floor((ev - 4) / 8) + 1));

export interface ImportResult {
  members: PokemonSet[];
  warnings: string[];
}

export function importTeam(text: string): ImportResult {
  const warnings: string[] = [];
  const blocks = text.replace(/\r/g, '').split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const members: PokemonSet[] = [];

  for (const block of blocks) {
    const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
    const first = lines[0];
    if (!first || first.startsWith('===')) continue;
    const [namePart, itemPart] = first.split(' @ ');
    // "Mote (Especie) (M)" o "Especie (F)" o "Especie"
    const clean = namePart.replace(/\((M|F)\)\s*$/, '').trim();
    const paren = clean.match(/\(([^()]+)\)\s*$/);
    const speciesName = paren ? paren[1] : clean;
    const found = findSpecies(speciesName);
    if (!found) {
      warnings.push(`"${speciesName}" no está en Champions (Reg actual); se ha saltado.`);
      continue;
    }
    const set = emptySet();
    set.species = found.species.id;
    set.ability = found.species.abilities[0] ?? null;

    if (itemPart) {
      const id = toID(itemPart);
      if (ITEMS[id]) set.item = id;
      else warnings.push(`${found.species.nameEs}: el objeto "${itemPart.trim()}" no existe en Champions.`);
    } else if (found.mega) {
      set.item = found.mega.item;
    }

    let rawPoints: Partial<Record<StatKey, number>> = {};
    const moves: string[] = [];
    for (const line of lines.slice(1)) {
      if (line.startsWith('Ability:')) {
        const id = toID(line.slice(8));
        if (found.species.abilities.includes(id)) set.ability = id;
        else warnings.push(`${found.species.nameEs}: no puede tener la habilidad "${line.slice(8).trim()}".`);
      } else if (line.startsWith('EVs:')) {
        rawPoints = {};
        for (const part of line.slice(4).split('/')) {
          const m = part.trim().match(/^(\d+)\s+(\w+)$/);
          const key = m && STAT_FROM_SHOWDOWN[m[2].toLowerCase()];
          if (m && key) rawPoints[key] = Number(m[1]);
        }
      } else if (/Nature$/.test(line)) {
        const id = toID(line.replace(/Nature$/, ''));
        if (NATURES.some((n) => n.id === id)) set.nature = id;
      } else if (line.startsWith('-')) {
        const id = toID(line.slice(1));
        if (MOVES[id] && found.species.moves.includes(id)) moves.push(id);
        else warnings.push(`${found.species.nameEs}: no aprende "${line.slice(1).trim()}" en Champions.`);
      }
    }
    set.moves = [0, 1, 2, 3].map((i) => moves[i] ?? null);

    // ¿Vienen como SP de Champions o como EVs de Escarlata/Púrpura?
    const values = Object.values(rawPoints) as number[];
    const total = values.reduce((a, b) => a + b, 0);
    const isEVs = values.some((v) => v > SP_MAX) || total > SP_TOTAL;
    const sp = emptySP();
    for (const k of STAT_KEYS) sp[k] = isEVs ? evToSP(rawPoints[k] ?? 0) : Math.min(SP_MAX, rawPoints[k] ?? 0);
    if (isEVs) warnings.push(`${found.species.nameEs}: los EVs se han convertido a puntos de Champions.`);
    // Si tras convertir se pasa de 66, recorta desde la última stat
    let over = STAT_KEYS.reduce((n, k) => n + sp[k], 0) - SP_TOTAL;
    for (const k of [...STAT_KEYS].reverse()) {
      if (over <= 0) break;
      const cut = Math.min(over, sp[k]);
      sp[k] -= cut;
      over -= cut;
    }
    set.sp = sp;
    members.push(set);
  }

  if (members.length > 6) warnings.push('Había más de 6 Pokémon; solo se han importado los 6 primeros.');
  return {members: members.slice(0, 6), warnings};
}
