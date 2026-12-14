// Estadísticas de uso calculadas a partir de los equipos top de torneo de la regulación actual
// (Limitless). Están al día, a diferencia de las de Smogon, que salen una vez al mes.
// Limitless no publica los puntos de stats, así que los repartos se toman de Smogon si los hay.
import {SPECIES} from './data';
import {CURRENT_TEAMS, TEAMS} from './teams';
import {USAGE_BY_ID, type Usage, type UsagePokemon} from './usage';

const pct = (n: number, total: number) => Math.round((n / total) * 1000) / 10;

function top(counts: Map<string, number>, total: number, n: number): [string, number][] {
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => [k, pct(v, total)]);
}

const add = (m: Map<string, number>, k: string | null | undefined) => {
  if (k) m.set(k, (m.get(k) ?? 0) + 1);
};

let cache: Usage | null = null;

export function tournamentUsage(): Usage {
  if (cache) return cache;
  const teams = CURRENT_TEAMS;
  const per = new Map<string, {
    teams: number;
    abilities: Map<string, number>;
    items: Map<string, number>;
    moves: Map<string, number>;
    natures: Map<string, number>;
    mates: Map<string, number>;
  }>();
  for (const t of teams) {
    const ids = [...new Set(t.m.map((m) => m.s))];
    for (const m of t.m) {
      if (!SPECIES[m.s]) continue;
      let p = per.get(m.s);
      if (!p) {
        p = {teams: 0, abilities: new Map(), items: new Map(), moves: new Map(), natures: new Map(), mates: new Map()};
        per.set(m.s, p);
      }
      p.teams++;
      add(p.abilities, m.a);
      add(p.items, m.i);
      add(p.natures, m.n);
      m.mv.forEach((mv) => add(p!.moves, mv));
      ids.filter((x) => x !== m.s).forEach((x) => add(p!.mates, x));
    }
  }
  const pokemon: UsagePokemon[] = [...per.entries()].map(([id, p]) => ({
    id,
    usage: pct(p.teams, teams.length),
    abilities: top(p.abilities, p.teams, 3),
    items: top(p.items, p.teams, 6),
    moves: top(p.moves, p.teams, 10),
    natures: top(p.natures, p.teams, 4),
    // Repartos de puntos: Limitless no los publica; se usan los de Smogon si los hay
    spreads: USAGE_BY_ID[id]?.spreads ?? [],
    teammates: top(p.mates, p.teams, 10),
  })).sort((a, b) => b.usage - a.usage);

  cache = {
    available: teams.length > 0,
    fetchedAt: TEAMS.generatedAt,
    source: 'Equipos top de torneo (Limitless)',
    format: `reg${(TEAMS.currentReg ?? '').replace('-', '').toLowerCase()}`,
    battles: teams.length,
    pokemon,
  };
  return cache;
}
