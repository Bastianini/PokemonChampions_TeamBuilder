import {useMemo} from 'react';
import {TYPES, TYPE_COLORS} from '../lib/data';
import {offensiveCoverage, teamAdvice} from '../lib/advice';
import type {Checklist} from '../lib/checks';
import type {PokemonSet, Team} from '../lib/team';
import {USAGE} from '../lib/usage';
import {PokemonIcon} from './ui';

export function AdviceCard({team, checklist, onApply}: {
  team: Team;
  checklist: Checklist;
  onApply: (slot: number, set: PokemonSet) => void;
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
                {a.pros.map((p, i) => <span key={i} className="pro">✓ {p}</span>)}
                {a.cons.map((c, i) => <span key={i} className="con">✗ {c}</span>)}
              </div>
              <button className="btn" onClick={() => onApply(a.slot, structuredClone(a.set))}>Aplicar</button>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">
        Compara el equipo antes y después de cada cambio posible: roles de tu estilo, debilidades compartidas, amenazas del meta,
        comprobaciones del resumen y cobertura ofensiva{USAGE.available ? ', y usa el set más habitual de cada Pokémon' : ''}.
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
