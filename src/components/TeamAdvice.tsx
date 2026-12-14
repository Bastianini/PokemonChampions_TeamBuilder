import {useMemo} from 'react';
import {TYPES, TYPE_COLORS} from '../lib/data';
import {offensiveCoverage, teamAdvice} from '../lib/advice';
import type {Checklist} from '../lib/checks';
import type {PokemonSet, Team} from '../lib/team';
import {USAGE} from '../lib/usage';
import {CURRENT_TEAMS, TEAMS, similarTeams, toSet} from '../lib/teams';
import {shortDate} from '../lib/freshness';
import {SPECIES} from '../lib/data';
import {PokemonIcon} from './ui';

export function AdviceCard({team, checklist, onApply, onMore}: {
  team: Team;
  checklist: Checklist;
  onApply: (slot: number, set: PokemonSet) => void;
  /** Abrir la ventana de sustitutos de ese hueco */
  onMore: (slot: number) => void;
}) {
  const advice = useMemo(() => teamAdvice(team, checklist), [team, checklist]);
  const filled = team.members.filter((m) => m.species).length;
  if (filled === 0) return null;

  return (
    <section className="card">
      <h3>Cambios sugeridos</h3>
      {advice.length === 0 ? (
        <p className="muted">No encuentro ningún cambio que mejore el equipo en conjunto. ¡Buena señal!</p>
      ) : (
        <ul className="advice">
          {advice.map((a) => (
            <li key={`${a.species.id}-${a.slot}`}>
              <PokemonIcon name={a.species.name} />
              <div className="advice-body">
                <b>
                  {a.kind === 'add'
                    ? <>Mete a <span className="hl">{a.species.nameEs}</span> en el hueco {a.slot + 1}</>
                    : <>Cambia a <span className="lo">{a.replaces}</span> por <span className="hl">{a.species.nameEs}</span></>}
                </b>
                <span className="headline">{a.headline}</span>
                {a.pros.map((p, i) => <span key={i} className="pro">✓ {p}</span>)}
                {a.cons.map((c, i) => <span key={i} className="con">⚠ {c}</span>)}
                {a.kind === 'swap' && <button className="link-btn left" onClick={() => onMore(a.slot)}>Ver qué aporta {a.replaces} y más sustitutos</button>}
              </div>
              <button className="btn" onClick={() => onApply(a.slot, structuredClone(a.set))}>Aplicar</button>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">
        {advice[0]?.kind === 'swap'
          ? 'Busca a los que menos aportan al equipo y propone quien haga un trabajo parecido mejorando algo, sin tener que cambiar a otro. En cada Pokémon tienes "Buscar sustituto" para elegir tú a quién cambiar.'
          : 'Según la sinergia con los que ya tienes: combos, debilidades que tapa, amenazas que cubre y roles que faltan.'}
        {USAGE.available ? ' Se aplica con el set más habitual de cada Pokémon.' : ''} Los avisos (⚠) son lo que empeora con el cambio.
      </p>
    </section>
  );
}

const mult = (m: number) => (m === 0 ? '0' : m < 1 ? '½' : m === 1 ? '×1' : `×${m}`);

export function CoverageCard({team}: {team: Team}) {
  const cov = useMemo(() => offensiveCoverage(team), [team]);
  if (!team.members.some((m) => m.species && m.moves.some(Boolean))) return null;
  const noSE = cov.filter((c) => c.best <= 1);
  return (
    <section className="card">
      <h3>Cobertura ofensiva</h3>
      <div className="coverage">
        {cov.map((c) => (
          <div key={c.type} className={`cov ${c.best > 1 ? 'se' : c.best === 1 ? 'neutral' : 'bad'}`} title={c.by.length ? `Mejor golpe: ${c.by.join(', ')}` : 'Ningún ataque'}>
            <span className="type-dot" style={{background: TYPE_COLORS[c.type]}} />
            <span className="cov-type">{TYPES[c.type].nameEs}</span>
            <b>{mult(c.best)}</b>
          </div>
        ))}
      </div>
      {noSE.length > 0
        ? <p className="warn small-warn">Nadie pega supereficaz a: {noSE.map((c) => TYPES[c.type].nameEs).join(', ')}</p>
        : <p className="good">Pegas supereficaz a todos los tipos.</p>}
      <p className="hint">Mejor golpe del equipo contra cada tipo (pasa el ratón para ver quién y con qué).</p>
    </section>
  );
}

export function SimilarTeamsCard({team, onLoad}: {team: Team; onLoad: (name: string, sets: PokemonSet[]) => void}) {
  const list = useMemo(() => similarTeams(team), [team]);
  if (!TEAMS.teams.length || !team.members.some((m) => m.species)) return null;
  const mine = new Set(team.members.map((m) => m.species));
  return (
    <section className="card">
      <h3>Equipos de torneo parecidos</h3>
      {list.length === 0 ? (
        <p className="muted">Ningún equipo top de torneo comparte 2 o más Pokémon con el tuyo. ¡Eres original!</p>
      ) : (
        <ul className="similar">
          {list.map(({team: t, shared}) => (
            <li key={`${t.id}-${t.pl}`}>
              <div className="similar-head">
                <b>{t.pl}.º</b> <span>{t.player}</span>
                <span className="muted small">{t.rec} · {t.t} ({t.p} jugadores, {t.d}{t.r !== TEAMS.currentReg ? `, Reg ${t.r}` : ''})</span>
              </div>
              <div className="similar-mons">
                {t.m.map((m, i) => (
                  <span key={i} className={mine.has(m.s) ? 'shared' : ''} title={SPECIES[m.s]?.nameEs}>
                    <PokemonIcon name={SPECIES[m.s]?.name ?? m.s} />
                  </span>
                ))}
                <span className="muted small">comparte {shared.length}</span>
                <a className="link-btn" href={`https://play.limitlesstcg.com/tournament/${t.id}/standings`} target="_blank" rel="noreferrer">ver ↗</a>
                <button className="link-btn" onClick={() => onLoad(`${t.player} (${t.pl}.º ${t.t})`, t.m.map(toSet))}>Cargar como equipo nuevo</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">
        Equipos que quedaron en el top 8 o el mejor cuarto de torneos de {TEAMS.tournaments} torneos de Limitless
        ({CURRENT_TEAMS.length} equipos de la Reg {TEAMS.currentReg}), actualizados el {shortDate(TEAMS.generatedAt)}. Al cargarlos, los puntos de stats son los más usados de cada Pokémon.
      </p>
    </section>
  );
}
