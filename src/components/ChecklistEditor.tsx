import {ABILITIES, MOVES} from '../lib/data';
import {
  AUTO_CATEGORIES, BUILTIN_LABELS, DEFAULT_CHECKLIST, categoryById, categoryMoves, detectCategory, newRule,
  type BuiltinId, type CheckRule, type Checklist,
} from '../lib/checks';
import {Modal, SearchSelect, TypeBadge, type Option} from './ui';

const MOVE_OPTIONS: Option[] = Object.values(MOVES)
  .sort((a, b) => a.nameEs.localeCompare(b.nameEs, 'es'))
  .map((m) => ({value: m.id, label: m.nameEs, search: m.name, sub: m.desc, right: <TypeBadge type={m.type} small />}));

const ABILITY_OPTIONS: Option[] = Object.values(ABILITIES)
  .sort((a, b) => a.nameEs.localeCompare(b.nameEs, 'es'))
  .map((a) => ({value: a.id, label: a.nameEs, search: a.name, sub: a.desc}));

export function ChecklistEditor({list, onChange, onClose}: {
  list: Checklist;
  onChange: (l: Checklist) => void;
  onClose: () => void;
}) {
  const updateRule = (id: string, patch: Partial<CheckRule>) =>
    onChange({...list, rules: list.rules.map((r) => (r.id === id ? {...r, ...patch} : r))});
  const removeRule = (id: string) => onChange({...list, rules: list.rules.filter((r) => r.id !== id)});
  const moveRule = (i: number, dir: -1 | 1) => {
    const rules = [...list.rules];
    const j = i + dir;
    if (j < 0 || j >= rules.length) return;
    [rules[i], rules[j]] = [rules[j], rules[i]];
    onChange({...list, rules});
  };
  const toggleBuiltin = (id: BuiltinId) => onChange({
    ...list,
    hiddenBuiltins: list.hiddenBuiltins.includes(id) ? list.hiddenBuiltins.filter((b) => b !== id) : [...list.hiddenBuiltins, id],
  });

  return (
    <Modal title="Editar resumen del equipo" onClose={onClose}>
      <p className="hint">
        Cada comprobación busca en tu equipo alguno de los movimientos o habilidades que pongas.
        Las <b>obligatorias</b> salen en rojo si nadie las cumple; las <b>opcionales</b> solo informan.
        Los cambios se guardan solos y valen para todos tus equipos.
      </p>

      <div className="rules">
        {list.rules.map((r, i) => (
          <div className="rule" key={r.id}>
            <div className="rule-head">
              <input
                className="text-input rule-label"
                value={r.label}
                aria-label="Nombre"
                onChange={(e) => {
                  const label = e.target.value;
                  // Si la categoría no la eligió a mano, se detecta por el nombre
                  updateRule(r.id, r.autoManual ? {label} : {label, auto: detectCategory(label)});
                }}
              />
              <label className="seg">
                <button className={r.required ? 'on' : ''} onClick={() => updateRule(r.id, {required: true})}>Obligatoria</button>
                <button className={!r.required ? 'on' : ''} onClick={() => updateRule(r.id, {required: false})}>Opcional</button>
              </label>
              <button className="icon-btn" title="Subir" onClick={() => moveRule(i, -1)} disabled={i === 0}>↑</button>
              <button className="icon-btn" title="Bajar" onClick={() => moveRule(i, 1)} disabled={i === list.rules.length - 1}>↓</button>
              <button className="icon-btn del-rule" title="Quitar comprobación" onClick={() => removeRule(r.id)}>🗑</button>
            </div>

            <AutoRow rule={r} onChange={(patch) => updateRule(r.id, patch)} />

            <div className="chips">
              {r.moves.map((m) => (
                <span key={m} className="chip move">
                  {MOVES[m]?.nameEs ?? m}
                  <button aria-label="Quitar" onClick={() => updateRule(r.id, {moves: r.moves.filter((x) => x !== m)})}>✕</button>
                </span>
              ))}
              {r.abilities.map((a) => (
                <span key={a} className="chip ability">
                  {ABILITIES[a]?.nameEs ?? a}
                  <button aria-label="Quitar" onClick={() => updateRule(r.id, {abilities: r.abilities.filter((x) => x !== a)})}>✕</button>
                </span>
              ))}
              {r.moves.length + r.abilities.length === 0 && (
                <span className="muted small">{r.auto ? 'Puedes añadir movimientos o habilidades extra.' : 'Añade movimientos o habilidades, o elige una categoría automática.'}</span>
              )}
            </div>

            <div className="rule-add">
              <SearchSelect
                value={null}
                placeholder="+ Movimiento"
                options={MOVE_OPTIONS.map((o) => ({...o, disabled: r.moves.includes(o.value)}))}
                onChange={(m) => m && updateRule(r.id, {moves: [...r.moves, m]})}
              />
              <SearchSelect
                value={null}
                placeholder="+ Habilidad"
                options={ABILITY_OPTIONS.map((o) => ({...o, disabled: r.abilities.includes(o.value)}))}
                onChange={(a) => a && updateRule(r.id, {abilities: [...r.abilities, a]})}
              />
              <input
                className="text-input"
                value={r.hint}
                placeholder="Mensaje si falta (opcional)"
                onChange={(e) => updateRule(r.id, {hint: e.target.value})}
              />
            </div>
          </div>
        ))}
      </div>

      <button className="btn" onClick={() => onChange({...list, rules: [...list.rules, newRule()]})}>+ Añadir comprobación</button>

      <h3>Comprobaciones fijas</h3>
      <div className="builtins">
        {(Object.keys(BUILTIN_LABELS) as BuiltinId[]).map((id) => (
          <label key={id} className="mega-toggle">
            <input type="checkbox" checked={!list.hiddenBuiltins.includes(id)} onChange={() => toggleBuiltin(id)} /> {BUILTIN_LABELS[id]}
          </label>
        ))}
      </div>

      <div className="modal-actions">
        <button className="btn" onClick={() => confirm('¿Volver a la lista original? Se perderán tus cambios.') && onChange(DEFAULT_CHECKLIST)}>
          Restaurar por defecto
        </button>
        <button className="btn primary" onClick={onClose}>Hecho</button>
      </div>
    </Modal>
  );
}

function AutoRow({rule, onChange}: {rule: CheckRule; onChange: (p: Partial<CheckRule>) => void}) {
  const cat = categoryById(rule.auto);
  const moves = cat ? categoryMoves(cat.id) : [];
  const names = moves.map((m) => MOVES[m].nameEs).sort((a, b) => a.localeCompare(b, 'es'));
  const abilities = cat ? cat.abilities.map((a) => ABILITIES[a]?.nameEs ?? a) : [];
  return (
    <div className="auto-row">
      <span className="muted small">Automático:</span>
      <select
        value={rule.auto ?? ''}
        onChange={(e) => onChange({auto: e.target.value || null, autoManual: true})}
      >
        <option value="">Ninguno</option>
        {AUTO_CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
      {cat && (
        <span className="auto-info" title={[...names, ...abilities].join(', ')}>
          {moves.length} movimientos{abilities.length > 0 && ` + ${abilities.join(', ')}`}
          <small> · {names.slice(0, 6).join(', ')}{names.length > 6 ? '...' : ''}</small>
        </span>
      )}
    </div>
  );
}
