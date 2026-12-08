import {useMemo} from 'react';
import {SPECIES} from '../lib/data';
import {memberJobs, substitutesFor, type Job} from '../lib/replace';
import type {PokemonSet, Team} from '../lib/team';
import {Modal, PokemonIcon} from './ui';

const KIND: Record<Job['kind'], string> = {rol: 'Rol', rasgo: 'Rasgo', ataque: 'Ataque', defensa: 'Defensa', combo: 'Combo'};

export function SubstituteDialog({team, index, onApply, onClose}: {
  team: Team;
  index: number;
  onApply: (set: PokemonSet) => void;
  onClose: () => void;
}) {
  const name = SPECIES[team.members[index].species!]?.nameEs ?? '';
  const jobs = useMemo(() => memberJobs(team, index), [team, index]);
  const subs = useMemo(() => substitutesFor(team, index, 8), [team, index]);

  return (
    <Modal title={`Sustituir a ${name}`} onClose={onClose}>
      <h3>Qué aporta {name} a tu equipo</h3>
      {jobs.length ? (
        <ul className="jobs">
          {jobs.map((j) => <li key={j.key}><span className={`kind k-job-${j.kind}`}>{KIND[j.kind]}</span>{j.label}</li>)}
        </ul>
      ) : (
        <p className="muted">Nada que no cubran ya los demás: puedes cambiarlo por quien mejor encaje.</p>
      )}

      <h3>Sustitutos</h3>
      {subs.length === 0 ? (
        <p className="muted">No encuentro ningún Pokémon que haga un trabajo parecido y además mejore algo.</p>
      ) : (
        <ul className="advice">
          {subs.map((s) => (
            <li key={s.species.id}>
              <PokemonIcon name={s.species.name} />
              <div className="advice-body">
                <b>
                  <span className="hl">{s.species.nameEs}</span>{' '}
                  <span className={`cover ${s.coverage >= 0.99 ? 'full' : 'part'}`}>
                    {s.coverage >= 0.99 ? 'hace lo mismo' : `cubre el ${Math.round(s.coverage * 100)} %`}
                  </span>
                </b>
                {s.covered.length > 0 && <span className="pro">✓ Cubre: {s.covered.join(', ').toLowerCase()}</span>}
                {s.partial.length > 0 && <span className="partial">≈ En parte: {s.partial.join(', ').toLowerCase()}</span>}
                {s.notCovered.length > 0 && <span className="con">✗ No cubre: {s.notCovered.join(', ').toLowerCase()}</span>}
                {s.gains.map((g, i) => <span key={i} className="pro">+ {g}</span>)}
                {s.warnings.map((w, i) => <span key={i} className="con">⚠ {w}</span>)}
                {s.pairs.length > 0 && <span className="muted small">Se juega con {s.pairs.join(', ')}</span>}
              </div>
              <button className="btn" onClick={() => onApply(structuredClone(s.set))}>Aplicar</button>
            </li>
          ))}
        </ul>
      )}
      <p className="hint">
        Un sustituto vale si hace un trabajo parecido (al menos la mitad de lo que aporta {name}; un rol parecido cuenta en parte,
        como redirección en vez de Sorpresa) y además mejora algo del equipo. Se aplica con su set más habitual.
      </p>
    </Modal>
  );
}
