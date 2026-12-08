// Sugerencias de sinergia: puntúa candidatos según lo que le falta al equipo.
import {ABILITIES, MOVES, SPECIES, SPECIES_LIST, TYPE_NAMES, TYPES, type Species} from './data';
import {categoryById, runChecklist, type Checklist} from './checks';
import {battleForm, effectiveness, type Team} from './team';
import {USAGE, USAGE_BY_ID} from './usage';

export interface Suggestion {
  species: Species;
  score: number;
  reasons: string[];
  warnings: string[];
}

/** Tipos que son debilidad compartida del equipo (3+ débiles, o 2 y nadie resiste) */
export function sharedWeaknesses(team: Team): string[] {
  const forms = team.members.map((m) => battleForm(m, true)).filter((f) => f !== null);
  return TYPE_NAMES.filter((t) => {
    const ms = forms.map((f) => effectiveness(t, f.form.types, f.ability));
    const weak = ms.filter((x) => x > 1).length;
    const resist = ms.filter((x) => x < 1).length;
    return weak >= 3 || (weak >= 2 && resist === 0);
  });
}

export function suggest(team: Team, checklist: Checklist, limit = 8): Suggestion[] {
  const members = team.members.filter((m) => m.species);
  if (members.length === 0) return [];
  const inTeam = new Set(members.map((m) => m.species!));
  const dangers = sharedWeaknesses(team);

  const failing = new Set(runChecklist(team, checklist).filter((c) => c.ok === false).map((c) => c.key));
  const failingRules = checklist.rules.filter((r) => r.required && failing.has(r.id));

  const pool = USAGE.available ? USAGE.pokemon.map((p) => SPECIES[p.id]).filter(Boolean) : SPECIES_LIST;
  const out: Suggestion[] = [];

  for (const s of pool) {
    if (inTeam.has(s.id)) continue;
    const reasons: string[] = [];
    const warnings: string[] = [];
    let score = 0;

    // 1. Cubre las debilidades compartidas (con su habilidad más favorable)
    const covers: string[] = [];
    const alsoWeak: string[] = [];
    for (const t of dangers) {
      const best = Math.min(effectiveness(t, s.types, null), ...s.abilities.map((a) => effectiveness(t, s.types, a)));
      if (best < 1) covers.push(TYPES[t].nameEs);
      else if (best > 1) alsoWeak.push(TYPES[t].nameEs);
    }
    if (covers.length) { score += covers.length * 3; reasons.push(`Resiste ${covers.join(', ')}`); }
    if (alsoWeak.length) { score -= alsoWeak.length * 2; warnings.push(`También es débil a ${alsoWeak.join(', ')}`); }

    // 2. Puede cumplir las comprobaciones obligatorias que fallan
    for (const r of failingRules) {
      const cat = categoryById(r.auto);
      const ability = s.abilities.find((a) => r.abilities.includes(a) || cat?.abilities.includes(a));
      const move = s.moves.find((m) => r.moves.includes(m) || (cat && MOVES[m]?.tags?.includes(cat.id)));
      if (ability) { score += 2.5; reasons.push(`${r.label}: puede tener ${ABILITIES[ability]?.nameEs ?? ability}`); }
      else if (move) { score += 2.5; reasons.push(`${r.label}: aprende ${MOVES[move].nameEs}`); }
    }

    // 3. Compañero habitual de los miembros del equipo (datos de uso)
    const u = USAGE_BY_ID[s.id];
    if (u) {
      const mates: string[] = [];
      for (const m of members) {
        const v = USAGE_BY_ID[m.species!]?.teammates.find(([t]) => t === s.id)?.[1];
        if (v && v >= 10) { score += v / 15; mates.push(`${SPECIES[m.species!].nameEs} (${Math.round(v)} %)`); }
      }
      if (mates.length) reasons.push(`Compañero habitual de ${mates.join(', ')}`);
      score += Math.min(3, u.usage / 10);
    }

    if (reasons.length) out.push({species: s, score, reasons, warnings});
  }

  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}
