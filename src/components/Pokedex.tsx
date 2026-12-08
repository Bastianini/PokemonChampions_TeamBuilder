import {useMemo, useState} from 'react';
import {ABILITIES, ITEMS, MOVES, SPECIES_LIST, STAT_KEYS, STAT_LABELS, STAT_SHORT, TYPE_NAMES, TYPES, toID, type Species, type SpeciesBase} from '../lib/data';
import {effectiveness} from '../lib/team';
import {CategoryBadge, Modal, PokemonSprite, TypeBadge} from './ui';

type SortKey = 'num' | 'bst' | (typeof STAT_KEYS)[number];
const bst = (s: SpeciesBase) => STAT_KEYS.reduce((n, k) => n + s.baseStats[k], 0);

export function Pokedex({onAdd}: {onAdd: (s: Species) => void}) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState<string>('');
  const [onlyMega, setOnlyMega] = useState(false);
  const [sort, setSort] = useState<SortKey>('num');
  const [open, setOpen] = useState<Species | null>(null);

  const list = useMemo(() => {
    const q = toID(query);
    // Movimientos y habilidades cuyo nombre (español o inglés) empieza por lo buscado
    const starts = (o: {id: string; nameEs: string}) => q.length >= 3 && (o.id.startsWith(q) || toID(o.nameEs).startsWith(q));
    const moveIds = new Set(Object.values(MOVES).filter(starts).map((m) => m.id));
    const abilityIds = new Set(Object.values(ABILITIES).filter(starts).map((a) => a.id));
    return SPECIES_LIST
      .filter((s) => !q || toID(s.nameEs).includes(q) || s.id.includes(q) || s.moves.some((m) => moveIds.has(m)) || s.abilities.some((a) => abilityIds.has(a)))
      .filter((s) => !type || s.types.includes(type) || s.megas.some((m) => m.types.includes(type)))
      .filter((s) => !onlyMega || s.megas.length > 0)
      .sort((a, b) => sort === 'num' ? a.num - b.num : sort === 'bst' ? bst(b) - bst(a) : b.baseStats[sort] - a.baseStats[sort]);
  }, [query, type, onlyMega, sort]);

  return (
    <div className="pokedex">
      <div className="dex-filters">
        <input className="text-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar por nombre, habilidad o movimiento, en español o inglés (p. ej. Sorpresa o Fake Out)..." />
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">Todos los tipos</option>
          {TYPE_NAMES.map((t) => <option key={t} value={t}>{TYPES[t].nameEs}</option>)}
        </select>
        <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
          <option value="num">Nº Pokédex</option>
          <option value="bst">Total de stats</option>
          {STAT_KEYS.map((k) => <option key={k} value={k}>{STAT_LABELS[k]}</option>)}
        </select>
        <label className="mega-toggle"><input type="checkbox" checked={onlyMega} onChange={(e) => setOnlyMega(e.target.checked)} /> Con mega</label>
        <span className="muted">{list.length} Pokémon</span>
      </div>
      <div className="dex-grid">
        {list.map((s) => (
          <button key={s.id} className="dex-card" onClick={() => setOpen(s)}>
            <PokemonSprite name={s.name} size={72} />
            <span className="dex-name">{s.nameEs}{s.megas.length > 0 && <small className="mega-tag">M</small>}</span>
            <span className="types-row">{s.types.map((t) => <TypeBadge key={t} type={t} small />)}</span>
            <span className="dex-stats">{STAT_KEYS.map((k) => <span key={k} title={STAT_LABELS[k]}>{s.baseStats[k]}</span>)}</span>
          </button>
        ))}
      </div>
      {open && <SpeciesDetail species={open} onClose={() => setOpen(null)} onAdd={() => { onAdd(open); setOpen(null); }} />}
    </div>
  );
}

function FormInfo({form}: {form: SpeciesBase}) {
  const weak = TYPE_NAMES.map((t) => ({t, m: effectiveness(t, form.types, null)})).filter((x) => x.m !== 1).sort((a, b) => b.m - a.m);
  return (
    <div className="form-info">
      <div className="form-top">
        <PokemonSprite name={form.name} size={110} />
        <div>
          <h3>{form.nameEs}</h3>
          <div className="types-row">{form.types.map((t) => <TypeBadge key={t} type={t} />)}</div>
          <ul className="ability-list">
            {form.abilities.map((a) => <li key={a}><b>{ABILITIES[a]?.nameEs ?? a}</b>{ABILITIES[a] && ABILITIES[a].name !== ABILITIES[a].nameEs && <em className="alt-name"> ({ABILITIES[a].name})</em>} <span className="muted">{ABILITIES[a]?.desc}</span></li>)}
          </ul>
        </div>
      </div>
      <div className="base-stats">
        {STAT_KEYS.map((k) => (
          <div key={k} className="bs-row">
            <span>{STAT_SHORT[k]}</span><b>{form.baseStats[k]}</b>
            <span className="stat-bar"><span style={{width: `${Math.min(100, form.baseStats[k] / 2)}%`}} /></span>
          </div>
        ))}
        <div className="bs-row total"><span>Total</span><b>{bst(form)}</b></div>
      </div>
      <div className="weak-list">
        {weak.map(({t, m}) => <span key={t} className={`weak-chip ${m > 1 ? 'w' : m === 0 ? 'i' : 'r'}`}><TypeBadge type={t} small />×{m === 0.25 ? '¼' : m === 0.5 ? '½' : m}</span>)}
      </div>
    </div>
  );
}

function SpeciesDetail({species, onClose, onAdd}: {species: Species; onClose: () => void; onAdd: () => void}) {
  const [moveQ, setMoveQ] = useState('');
  const moves = species.moves.map((m) => MOVES[m]).filter(Boolean)
    .filter((m) => !moveQ || toID(m.nameEs).includes(toID(moveQ)) || m.id.includes(toID(moveQ)) || toID(TYPES[m.type]?.nameEs).includes(toID(moveQ)) || toID(m.type).includes(toID(moveQ)))
    .sort((a, b) => a.nameEs.localeCompare(b.nameEs, 'es'));
  return (
    <Modal title={species.nameEs} onClose={onClose}>
      <div className="detail">
        <div className="forms">
          <FormInfo form={species} />
          {species.megas.map((m) => (
            <div key={m.id} className="mega-block">
              <p className="mega-tag">Con {ITEMS[m.item]?.nameEs ?? m.item}</p>
              <FormInfo form={m} />
            </div>
          ))}
        </div>
        <button className="btn primary" onClick={onAdd}>Añadir al equipo</button>
        <h3>Movimientos ({species.moves.length})</h3>
        <input className="text-input" value={moveQ} onChange={(e) => setMoveQ(e.target.value)} placeholder="Filtrar movimientos o tipo..." />
        <div className="table-wrap">
          <table className="move-table">
            <thead><tr><th>Movimiento</th><th>Tipo</th><th>Cat.</th><th>Pot.</th><th>Prec.</th><th>Prio.</th><th>Efecto</th></tr></thead>
            <tbody>
              {moves.map((m) => (
                <tr key={m.id}>
                  <td><b>{m.nameEs}</b>{m.name !== m.nameEs && <em className="alt-name"> · {m.name}</em>}</td>
                  <td><TypeBadge type={m.type} small /></td>
                  <td><CategoryBadge category={m.category} /></td>
                  <td className="num">{m.basePower || '—'}</td>
                  <td className="num">{m.accuracy ?? '—'}</td>
                  <td className="num">{m.priority ? (m.priority > 0 ? `+${m.priority}` : m.priority) : ''}</td>
                  <td className="muted small" title={m.descEn}>{m.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Modal>
  );
}
