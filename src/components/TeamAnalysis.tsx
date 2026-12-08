import {useState} from 'react';
import {SPECIES, TYPE_COLORS, TYPE_NAMES, TYPES} from '../lib/data';
import {runChecklist, type Checklist} from '../lib/checks';
import {ROLES, TRAITS, type RoleId} from '../lib/roles';
import {TEAMS, styleStats} from '../lib/teams';
import {targetRoles, teamRoles, teamStyle, teamThreats} from '../lib/suggest';
import {battleForm, calcStats, effectiveness, type Team} from '../lib/team';
import {PokemonIcon} from './ui';

const fmt = (m: number) => (m === 0 ? '0' : m === 0.25 ? '¼' : m === 0.5 ? '½' : m === 1 ? '' : `×${m}`);
const cellClass = (m: number) =>
  m === 0 ? 'imm' : m < 1 ? (m <= 0.25 ? 'res2' : 'res') : m > 1 ? (m >= 4 ? 'weak2' : 'weak') : '';

export function TeamAnalysis({team, checklist, onEditChecklist, onSpeeds, onUpdateTeam}: {
  team: Team;
  checklist: Checklist;
  onEditChecklist: () => void;
  onSpeeds: () => void;
  onUpdateTeam: (patch: Partial<Team>) => void;
}) {
  const [editRoles, setEditRoles] = useState(false);
  const stats = styleStats();
  const auto = !team.style || team.style === 'auto';
  const style = stats.find((s) => s.id === teamStyle(team)) ?? stats[0];
  const target = targetRoles(team);
  const fromData = style.teams >= 15;
  const custom = !!team.roleTarget;
  const roles = teamRoles(team);
  const threats = teamThreats(team);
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
              <div><b>{c.label}{c.auto && <small className="auto-tag" title="Aparece porque alguien del equipo lo tiene">auto</small>}</b><span>{c.detail}</span></div>
            </li>
          ))}
        </ul>
      </section>

      {roles.byMember.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h3>Roles del equipo</h3>
            <div className="style-pick">
              <select value={custom ? 'custom' : auto ? 'auto' : style.id} onChange={(e) => {
                if (e.target.value === 'custom') onUpdateTeam({roleTarget: [...target]});
                else onUpdateTeam({style: e.target.value, roleTarget: undefined});
              }}>
                <option value="auto">Automático ({stats.find((s) => s.id === teamStyle({...team, style: 'auto'}))?.label})</option>
                {stats.map((s) => <option key={s.id} value={s.id}>{s.label}{s.teams ? ` · ${s.teams} equipos` : ''}</option>)}
                <option value="custom">Personalizado</option>
              </select>
              <button className="link-btn" onClick={() => setEditRoles((v) => !v)}>{editRoles ? 'Hecho' : 'Elegir roles'}</button>
            </div>
          </div>
          {editRoles && (
            <div className="role-editor">
              <p className="hint">
                Marca los roles que quieres que tenga este equipo (al tocar alguno pasa a "Personalizado").
                {style.teams > 0 && ` El % es cuántos equipos de torneo de ${style.label} lo tienen (${style.teams} equipos).`}
              </p>
              <div className="role-checks">
                {(Object.keys(ROLES) as RoleId[]).map((r) => (
                  <label key={r} className="mega-toggle" title={ROLES[r].desc}>
                    <input type="checkbox" checked={target.includes(r)} onChange={(e) => onUpdateTeam({
                      roleTarget: e.target.checked ? [...target, r] : target.filter((x) => x !== r),
                    })} /> {ROLES[r].label}{style.teams > 0 && (TRAITS.includes(r)
                      ? <small className="muted"> suelen llevar {style.counts[r] ?? 0}</small>
                      : style.freq[r] !== undefined && <small className="muted"> {style.freq[r]} %</small>)}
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
          <table className="role-table">
            <thead>
              <tr>
                <th>Rol</th>
                <th>Tu equipo</th>
                <th className="num">{custom ? '' : `Equipos top de ${style.label}`}</th>
              </tr>
            </thead>
            <tbody>
              {roles.rows.map((r) => (
                <tr key={r.role} className={r.ok ? 'ok' : r.essential ? 'missing-key' : 'missing'}>
                  <td title={ROLES[r.role].desc}>
                    <span className="role-mark">{r.ok ? '✓' : r.essential ? '!' : '–'}</span>
                    {ROLES[r.role].label}
                    {r.essential && <small className="muted"> (define el estilo)</small>}
                  </td>
                  <td className="small">
                    {r.want !== null
                      ? <>{r.who.length} {r.who.length ? <span className="muted">({r.who.join(', ')})</span> : ''}</>
                      : r.who.length ? r.who.join(', ') : <span className="muted">nadie</span>}
                  </td>
                  <td className="num small muted">
                    {custom ? '' : r.want !== null ? `suelen llevar ${r.want}` : r.freq !== null && fromData ? `lo lleva el ${r.freq} %` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {roles.missing.length > 0 && (
            <p className="warn small-warn">
              {custom ? 'Te falta: ' : `Para ser un equipo de ${style.label} le falta: `}
              {roles.missing.map((r) => ROLES[r].label).join(', ')}
            </p>
          )}
          <p className="hint">
            {custom ? 'Roles elegidos a mano.'
              : fromData ? `Comparado con ${style.teams} equipos top de torneo de ${style.label} (${TEAMS.source}). Solo es imprescindible lo marcado con "!"; el resto es lo que suelen llevar, como referencia.`
              : 'Plantilla general: aún no hay suficientes equipos de torneo de este estilo para sacarlo de los datos.'}
          </p>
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
