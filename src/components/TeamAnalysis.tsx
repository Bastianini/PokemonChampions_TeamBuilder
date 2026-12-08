import {useState} from 'react';
import {SPECIES, TYPE_COLORS, TYPE_NAMES, TYPES} from '../lib/data';
import {runChecklist, type Checklist} from '../lib/checks';
import type {Species} from '../lib/data';
import {ROLES, STYLES, type RoleId} from '../lib/roles';
import {suggest, teamRoles, teamThreats, type ReasonKind} from '../lib/suggest';
import {USAGE} from '../lib/usage';
import {battleForm, calcStats, effectiveness, type Team} from '../lib/team';
import {PokemonIcon} from './ui';

const fmt = (m: number) => (m === 0 ? '0' : m === 0.25 ? '¼' : m === 0.5 ? '½' : m === 1 ? '' : `×${m}`);
const cellClass = (m: number) =>
  m === 0 ? 'imm' : m < 1 ? (m <= 0.25 ? 'res2' : 'res') : m > 1 ? (m >= 4 ? 'weak2' : 'weak') : '';

const KIND_LABEL: Record<ReasonKind, string> = {rol: 'Rol', cobertura: 'Cobertura', combo: 'Combo', defensa: 'Defensa', meta: 'Meta'};

export function TeamAnalysis({team, checklist, onEditChecklist, onAdd, onSpeeds, onUpdateTeam}: {
  team: Team;
  checklist: Checklist;
  onEditChecklist: () => void;
  onAdd: (s: Species) => void;
  onSpeeds: () => void;
  onUpdateTeam: (patch: Partial<Team>) => void;
}) {
  const [editRoles, setEditRoles] = useState(false);
  const style = STYLES.find((s) => s.id === (team.style ?? 'balance')) ?? STYLES[0];
  const target = (team.roleTarget as RoleId[] | undefined) ?? style.roles;
  const custom = !!team.roleTarget;
  const suggestions = suggest(team);
  const roles = teamRoles(team);
  const threats = teamThreats(team);
  const full = team.members.every((m) => m.species);
  const [useMega, setUseMega] = useState(true);
  const forms = team.members
    .map((m) => ({set: m, bf: battleForm(m, useMega)}))
    .filter((x) => x.bf) as {set: Team['members'][number]; bf: NonNullable<ReturnType<typeof battleForm>>}[];

  const rows = TYPE_NAMES.map((type) => {
    const mults = forms.map(({bf}) => effectiveness(type, bf.form.types, bf.ability));
    const weak = mults.filter((m) => m > 1).length;
    const resist = mults.filter((m) => m < 1).length;
    return {type, mults, weak, resist, danger: weak >= 3 || (weak >= 2 && resist === 0)};
  });
  const dangers = rows.filter((r) => r.danger);
  const checks = runChecklist(team, checklist);

  const speeds = forms
    .map(({set, bf}) => ({name: bf.form.name, nameEs: bf.isMega ? bf.form.nameEs : SPECIES[set.species!].nameEs, spe: calcStats(bf.form, set).spe}))
    .sort((a, b) => b.spe - a.spe);

  return (
    <div className="analysis">
      <section className="card">
        <div className="card-head">
          <h3>Resumen del equipo</h3>
          <button className="link-btn" onClick={onEditChecklist}>Editar</button>
        </div>
        <ul className="checks">
          {checks.map((c) => (
            <li key={c.key} className={c.ok === true ? 'ok' : c.ok === false ? 'bad' : 'info'}>
              <span className="check-icon">{c.ok === true ? '✓' : c.ok === false ? '!' : 'i'}</span>
              <div><b>{c.label}</b><span>{c.detail}</span></div>
            </li>
          ))}
        </ul>
      </section>

      {roles.byMember.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h3>Roles del equipo</h3>
            <div className="style-pick">
              <select value={custom ? 'custom' : style.id} onChange={(e) => {
                if (e.target.value === 'custom') onUpdateTeam({roleTarget: [...target]});
                else onUpdateTeam({style: e.target.value, roleTarget: undefined});
              }}>
                {STYLES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                <option value="custom">Personalizado</option>
              </select>
              <button className="link-btn" onClick={() => setEditRoles((v) => !v)}>{editRoles ? 'Hecho' : 'Elegir roles'}</button>
            </div>
          </div>
          {editRoles && (
            <div className="role-editor">
              <p className="hint">Marca los roles que quieres que tenga este equipo. Al tocar alguno pasa a "Personalizado".</p>
              <div className="role-checks">
                {(Object.keys(ROLES) as RoleId[]).map((r) => (
                  <label key={r} className="mega-toggle" title={ROLES[r].desc}>
                    <input type="checkbox" checked={target.includes(r)} onChange={(e) => onUpdateTeam({
                      roleTarget: e.target.checked ? [...target, r] : target.filter((x) => x !== r),
                    })} /> {ROLES[r].label}
                  </label>
                ))}
              </div>
            </div>
          )}
          <ul className="roles-list">
            {roles.byMember.map((m, i) => (
              <li key={i}>
                <PokemonIcon name={m.formName} />
                <b>{m.name}</b>
                <span className="role-chips">
                  {m.roles.length ? m.roles.map((r) => <span key={r} className={`role-chip r-${r}`} title={ROLES[r].desc}>{ROLES[r].label}</span>)
                    : <span className="muted small">Completa su set para ver su rol</span>}
                </span>
              </li>
            ))}
          </ul>
          {roles.missing.length > 0
            ? <p className="warn small-warn">Le falta para tu estilo ({custom ? 'personalizado' : style.label}): {roles.missing.map((r) => ROLES[r].label).join(', ')}</p>
            : <p className="good">Tiene todos los roles de tu estilo ({custom ? 'personalizado' : style.label}).</p>}
        </section>
      )}

      {threats.length > 0 && (
        <section className="card">
          <h3>Amenazas del meta sin respuesta</h3>
          <ul className="threats">
            {threats.map((t) => (
              <li key={t.id}>
                <PokemonIcon name={t.form.name} />
                <div>
                  <b>{t.form.nameEs}</b> <span className="muted small">{t.usage.toLocaleString('es')} % uso</span>
                  <span className="small">Nadie de tu equipo le pega supereficaz y él amenaza a {t.threatens.join(', ')}.</span>
                </div>
              </li>
            ))}
          </ul>
          <p className="hint">Entre los 40 más usados, con su set más habitual.</p>
        </section>
      )}

      {suggestions.length > 0 && (
        <section className="card">
          <h3>Sinergias {full && <small className="muted">(para sustituir a alguno)</small>}</h3>
          <ul className="suggestions">
            {suggestions.map((s) => (
              <li key={s.species.id}>
                <PokemonIcon name={s.species.name} />
                <div>
                  <div className="sug-head">
                    <b>{s.species.nameEs}</b>
                    <span className="role-chips">{s.roles.filter((r) => !['fast', 'slow', 'bulky'].includes(r)).slice(0, 4).map((r) => <span key={r} className={`role-chip r-${r}`}>{ROLES[r].label}</span>)}</span>
                  </div>
                  {s.reasons.map((r, i) => <span key={i} className="reason"><span className={`kind k-${r.kind}`}>{KIND_LABEL[r.kind]}</span>{r.text}</span>)}
                  {s.warnings.map((w, i) => <span key={i} className="warn-text">⚠ {w}</span>)}
                </div>
                {!full && <button className="btn" onClick={() => onAdd(s.species)}>Añadir</button>}
              </li>
            ))}
          </ul>
          <p className="hint">
            Roles que faltan, cobertura frente a las amenazas, combos (clima, campo, Espacio Raro, Viento Afín, inmunidad a ataques en área del compañero...)
            y núcleos defensivos. Se evalúa y se añade con su set más usado{USAGE.available ? '' : ' (sin datos de uso, con el set vacío)'}.
          </p>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h3>Debilidades</h3>
          <label className="mega-toggle"><input type="checkbox" checked={useMega} onChange={(e) => setUseMega(e.target.checked)} /> Con megas</label>
        </div>
        {dangers.length > 0 ? (
          <p className="warn">Debilidades compartidas: {dangers.map((d) => TYPES[d.type].nameEs).join(', ')}</p>
        ) : forms.length > 0 ? <p className="good">Sin debilidades compartidas graves.</p> : null}
        {forms.length === 0 ? <p className="muted">Añade Pokémon para ver la tabla.</p> : (
          <div className="table-wrap">
            <table className="weak-table">
              <thead>
                <tr>
                  <th>Tipo</th>
                  {forms.map(({set, bf}, i) => <th key={i} title={bf.form.nameEs}><PokemonIcon name={bf.form.name} />{bf.isMega && <sup>M</sup>}{!set.species && ''}</th>)}
                  <th title="Cuántos son débiles">Déb.</th>
                  <th title="Cuántos resisten o son inmunes">Res.</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.type} className={r.danger ? 'danger' : ''}>
                    <td><span className="type-dot" style={{background: TYPE_COLORS[r.type]}} />{TYPES[r.type].nameEs}</td>
                    {r.mults.map((m, i) => <td key={i} className={`mult ${cellClass(m)}`}>{fmt(m)}</td>)}
                    <td className={r.weak >= 3 ? 'num bad' : 'num'}>{r.weak || ''}</td>
                    <td className={r.resist === 0 ? 'num bad' : 'num'}>{r.resist || ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="hint">Tiene en cuenta habilidades como Levitación, Absorbe Agua o Sebo. Filtro, Roca Sólida y Armadura Prisma reducen el daño supereficaz a ×0,75.</p>
      </section>

      {speeds.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h3>Velocidades</h3>
            <button className="link-btn" onClick={onSpeeds}>Comparar con el meta →</button>
          </div>
          <table className="speed-table">
            <thead><tr><th>Pokémon</th><th>Vel.</th><th>Viento Afín</th><th>+1</th></tr></thead>
            <tbody>
              {speeds.map((s, i) => (
                <tr key={i}>
                  <td><PokemonIcon name={s.name} />{s.nameEs}</td>
                  <td className="num">{s.spe}</td>
                  <td className="num">{s.spe * 2}</td>
                  <td className="num">{Math.floor(s.spe * 1.5)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hint">En Espacio Raro se mueve primero el más lento.</p>
        </section>
      )}
    </div>
  );
}
