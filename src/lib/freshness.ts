// Cuándo se actualizó cada fuente de datos, para mostrarlo en la app.
import {DATA} from './data';
import {TEAMS} from './teams';
import {USAGE, usageLabel} from './usage';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "2026-12-08" → "8 dic" */
export const shortDate = (iso?: string) => {
  if (!iso) return '';
  const [, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
};

/** "2026-11" → "noviembre 2026" */
const monthName = (ym?: string) => {
  if (!ym) return '';
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};

export interface Freshness {
  label: string;
  value: string;
}

export function dataFreshness(): Freshness[] {
  const out: Freshness[] = [];
  out.push({label: 'Pokédex y movimientos', value: `${DATA.regulation} (generados el ${shortDate(DATA.generatedAt)})`});
  out.push({
    label: 'Estadísticas de uso (Smogon)',
    value: USAGE.available
      ? `de ${monthName(USAGE.month)}, ${usageLabel().split(' · ')[0]}${USAGE.fetchedAt ? ` · comprobadas el ${shortDate(USAGE.fetchedAt)}` : ''}`
      : 'sin datos',
  });
  out.push({
    label: 'Equipos de torneo (Limitless)',
    value: TEAMS.teams.length
      ? `${TEAMS.teams.length} equipos de ${TEAMS.tournaments} torneos · actualizados el ${shortDate(TEAMS.generatedAt)}`
      : 'sin datos',
  });
  return out;
}
