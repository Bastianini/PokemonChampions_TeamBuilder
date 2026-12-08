import {useMemo, useState} from 'react';
import {ABILITIES, ITEM_LIST, MOVES, NATURES, SPECIES, SPECIES_LIST, STAT_KEYS, STAT_SHORT, natureById} from '../lib/data';
import {DEFAULT_FIELD, runCalc, type Boosts, type CalcSide, type FieldOptions} from '../lib/calc';
import {SP_MAX, SP_TOTAL, calcStats, megaFor, spUsed, type PokemonSet, type Team} from '../lib/team';
import {USAGE, commonSet} from '../lib/usage';
import {ItemIcon, PokemonIcon, PokemonSprite, SearchSelect, TypeBadge, type Option} from './ui';

export interface CalcState {
  set: PokemonSet;
  mega: boolean;
  boosts: Boosts;
  status: CalcSide['status'];
  hpPct: number;
}

export const calcStateFor = (set: PokemonSet): CalcState => ({set, mega: true, boosts: {}, status: '', hpPct: 100});

function toSide(s: CalcState): CalcSide | null {
  if (!s.set.species) return null;
  const species = SPECIES[s.set.species];
  const mega = s.mega ? megaFor(s.set) : null;
  return {set: s.set, form: mega ?? species, ability: mega ? mega.abilities[0] : s.set.ability, boosts: s.boosts, status: s.status, hpPct: s.hpPct};
}

const SPECIES_OPTIONS: Option[] = SPECIES_LIST.map((s) => ({value: s.id, label: s.nameEs, search: s.name, left: <PokemonIcon name={s.name} />}));
const NATURE_OPTIONS: Option[] = NATURES.map((n) => ({
  value: n.id, label: n.nameEs, search: n.name,
  right: n.plus && n.plus !== n.minus ? <small className="muted">+{STAT_SHORT[n.plus]} −{STAT_SHORT[n.minus!]}</small> : undefined,
}));
const BOOST_KEYS = ['atk', 'def', 'spa', 'spd', 'spe'] as const;
const STATUS: [CalcSide['status'], string][] = [['', 'Sano'], ['brn', 'Quemado'], ['par', 'Paralizado'], ['psn', 'Envenenado'], ['tox', 'Gravemente env.'], ['slp', 'Dormido'], ['frz', 'Congelado']];

export function Calculator({team, left, right, onLeft, onRight}: {
  team: Team;
  left: CalcState | null;
  right: CalcState | null;
  onLeft: (s: CalcState | null) => void;
  onRight: (s: CalcState | null) => void;
}) {
  const [field, setField] = useState<FieldOptions>(DEFAULT_FIELD);
  const [selected, setSelected] = useState<{side: 'L' | 'R'; move: string} | null>(null);
  const set = (patch: Partial<FieldOptions>) => setField((f) => ({...f, ...patch}));

  const L = left ? toSide(left) : null;
  const R = right ? toSide(right) : null;
  const resultsL = useMemo(() => (L && R ? L.set.moves.filter(Boolean).map((m) => runCalc(L, R, m!, field)) : []), [L, R, field]);
  const resultsR = useMemo(() => (L && R ? R.set.moves.filter(Boolean).map((m) => runCalc(R, L, m!, field)) : []), [L, R, field]);
  const detail = selected ? (selected.side === 'L' ? resultsL : resultsR).find((r) => r.move === selected.move) : null;

  return (
    <div className="calc">
      <div className="calc-field card">
        <label className="mega-toggle"><input type="checkbox" checked={field.singleTarget} onChange={(e) => set({singleTarget: e.target.checked})} /> Un solo objetivo (sin reducción en área)</label>
        <select value={field.weather} onChange={(e) => set({weather: e.target.value as FieldOptions['weather']})}>
          <option value="">Sin clima</option><option value="Sun">Sol</option><option value="Rain">Lluvia</option><option value="Sand">Arena</option><option value="Snow">Nieve</option>
        </select>
        <select value={field.terrain} onChange={(e) => set({terrain: e.target.value as FieldOptions['terrain']})}>
          <option value="">Sin campo</option><option value="Electric">Campo Eléctrico</option><option value="Grassy">Campo de Hierba</option><option value="Psychic">Campo Psíquico</option><option value="Misty">Campo de Niebla</option>
        </select>
        <label className="mega-toggle"><input type="checkbox" checked={field.crit} onChange={(e) => set({crit: e.target.checked})} /> Crítico</label>
        <label className="mega-toggle"><input type="checkbox" checked={field.helpingHand} onChange={(e) => set({helpingHand: e.target.checked})} /> Mano Amiga (atacante)</label>
        <span className="sep">Defensor:</span>
        <label className="mega-toggle"><input type="checkbox" checked={field.reflect} onChange={(e) => set({reflect: e.target.checked})} /> Reflejo</label>
        <label className="mega-toggle"><input type="checkbox" checked={field.lightScreen} onChange={(e) => set({lightScreen: e.target.checked})} /> Pantalla de Luz</label>
        <label className="mega-toggle"><input type="checkbox" checked={field.auroraVeil} onChange={(e) => set({auroraVeil: e.target.checked})} /> Velo Aurora</label>
        <label className="mega-toggle"><input type="checkbox" checked={field.friendGuard} onChange={(e) => set({friendGuard: e.target.checked})} /> Compiescolta</label>
      </div>

      <div className="calc-grid">
        <SidePanel title="Pokémon A" team={team} state={left} onChange={onLeft} results={resultsL} onPick={(m) => setSelected({side: 'L', move: m})} selected={selected?.side === 'L' ? selected.move : null} />
        <div className="calc-mid">
          <button className="btn" title="Intercambiar" onClick={() => { onLeft(right); onRight(left); setSelected(null); }}>⇄</button>
        </div>
        <SidePanel title="Pokémon B" team={team} state={right} onChange={onRight} results={resultsR} onPick={(m) => setSelected({side: 'R', move: m})} selected={selected?.side === 'R' ? selected.move : null} />
      </div>

      {detail && detail.desc && <p className="calc-desc card"><b>{MOVES[detail.move]?.nameEs}:</b> {detail.desc}</p>}
      <p className="hint">
        Motor de @smogon/calc en modo Champions, combate doble (los ataques en área hacen un 25 % menos).
        Cinta Elección, Gafas Elección y Chaleco Asalto se simulan y pueden variar ±1 punto.
      </p>
    </div>
  );
}

function SidePanel({title, team, state, onChange, results, onPick, selected}: {
  title: string;
  team: Team;
  state: CalcState | null;
  onChange: (s: CalcState | null) => void;
  results: ReturnType<typeof runCalc>[];
  onPick: (move: string) => void;
  selected: string | null;
}) {
  const loadOptions: Option[] = [
    ...team.members.map((m, i) => ({m, i})).filter(({m}) => m.species).map(({m, i}) => ({
      value: `team:${i}`, label: SPECIES[m.species!].nameEs, sub: 'Mi equipo', left: <PokemonIcon name={SPECIES[m.species!].name} />,
    })),
  ];

  const pickSpecies = (id: string | null) => {
    if (!id) return;
    onChange(calcStateFor(commonSet(SPECIES[id])));
  };

  const head = (
    <div className="calc-load">
      <h3>{title}</h3>
      {loadOptions.length > 0 && (
        <SearchSelect value={null} options={loadOptions} placeholder="Cargar de mi equipo" onChange={(v) => {
          if (!v) return;
          onChange(calcStateFor(structuredClone(team.members[Number(v.split(':')[1])])));
        }} />
      )}
    </div>
  );

  if (!state || !state.set.species) {
    return (
      <div className="card calc-side">
        {head}
        <SearchSelect value={null} options={SPECIES_OPTIONS} placeholder="Buscar Pokémon..." onChange={pickSpecies} />
        <p className="hint">{USAGE.available ? 'Se carga con su set más usado.' : 'Elige un Pokémon o cárgalo de tu equipo.'}</p>
      </div>
    );
  }

  const {set} = state;
  const species = SPECIES[set.species!];
  const mega = megaFor(set);
  const form = mega && state.mega ? mega : species;
  const stats = calcStats(form, set);
  const up = (patch: Partial<PokemonSet>) => onChange({...state, set: {...set, ...patch}});
  const used = spUsed(set.sp);
  const nature = natureById(set.nature);

  const itemOptions: Option[] = ITEM_LIST
    .filter((it) => !it.megaStone || species.megas.some((m) => m.item === it.id))
    .map((it) => ({value: it.id, label: it.nameEs, search: it.name, left: <ItemIcon item={it.id} />}));
  const moveOptions: Option[] = species.moves.map((id) => MOVES[id]).filter(Boolean)
    .sort((a, b) => a.nameEs.localeCompare(b.nameEs, 'es'))
    .map((m) => ({value: m.id, label: m.nameEs, search: m.name, right: <TypeBadge type={m.type} small />}));

  return (
    <div className="card calc-side">
      {head}
      <div className="calc-top">
        <PokemonSprite name={form.name} size={80} />
        <div className="calc-top-main">
          <SearchSelect value={species.id} options={SPECIES_OPTIONS} onChange={(id) => id && id !== species.id && pickSpecies(id)} />
          <div className="types-row">
            {form.types.map((t) => <TypeBadge key={t} type={t} small />)}
            {mega && <label className="mega-toggle"><input type="checkbox" checked={state.mega} onChange={(e) => onChange({...state, mega: e.target.checked})} /> Mega</label>}
          </div>
        </div>
      </div>

      <div className="calc-fields">
        <label>Objeto<SearchSelect value={set.item} options={itemOptions} allowClear placeholder="Sin objeto" onChange={(v) => up({item: v})} /></label>
        <label>Habilidad
          {mega && state.mega
            ? <div className="static-field">{ABILITIES[mega.abilities[0]]?.nameEs}</div>
            : <SearchSelect value={set.ability} options={species.abilities.map((a) => ({value: a, label: ABILITIES[a]?.nameEs ?? a, search: ABILITIES[a]?.name}))} onChange={(v) => up({ability: v})} />}
        </label>
        <label>Naturaleza<SearchSelect value={set.nature} options={NATURE_OPTIONS} onChange={(v) => v && up({nature: v})} /></label>
      </div>

      <table className="calc-stats">
        <thead><tr><th /><th>Puntos <span className={used > SP_TOTAL ? 'bad' : 'muted'}>{used}/{SP_TOTAL}</span></th><th>Cambio</th><th className="num">Stat</th></tr></thead>
        <tbody>
          {STAT_KEYS.map((k) => (
            <tr key={k}>
              <td className={nature.plus === k && nature.minus !== k ? 'plus' : nature.minus === k && nature.plus !== k ? 'minus' : ''}>{STAT_SHORT[k]}</td>
              <td>
                <input type="number" className="sp-input" min={0} max={SP_MAX} value={set.sp[k]}
                  onChange={(e) => up({sp: {...set.sp, [k]: Math.max(0, Math.min(SP_MAX, Number(e.target.value) || 0))}})} />
              </td>
              <td>
                {k !== 'hp' && (
                  <select value={state.boosts[k as (typeof BOOST_KEYS)[number]] ?? 0} onChange={(e) => onChange({...state, boosts: {...state.boosts, [k]: Number(e.target.value)}})}>
                    {Array.from({length: 13}, (_, i) => 6 - i).map((b) => <option key={b} value={b}>{b > 0 ? `+${b}` : b}</option>)}
                  </select>
                )}
              </td>
              <td className="num"><b>{stats[k]}</b></td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="calc-fields two">
        <label>Estado
          <select value={state.status} onChange={(e) => onChange({...state, status: e.target.value as CalcSide['status']})}>
            {STATUS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label>PS actuales (%)
          <input type="number" className="text-input" min={1} max={100} value={state.hpPct} onChange={(e) => onChange({...state, hpPct: Math.max(1, Math.min(100, Number(e.target.value) || 100))})} />
        </label>
      </div>

      <h3>Movimientos → daño al otro</h3>
      <div className="calc-moves">
        {set.moves.map((mv, i) => {
          const r = mv ? results.find((x) => x.move === mv) : null;
          return (
            <div key={i} className={`calc-move${mv && selected === mv ? ' active' : ''}`}>
              <SearchSelect value={mv} options={moveOptions} allowClear placeholder={`Movimiento ${i + 1}`} onChange={(v) => {
                const moves = [...set.moves];
                moves[i] = v;
                up({moves});
              }} />
              {mv && r && (
                <button className="calc-result" onClick={() => onPick(mv)} title={r.desc || r.error}>
                  {r.error ? <span className="bad">Error</span>
                    : r.noDamage ? <span className="muted">{MOVES[mv]?.category === 'Status' ? 'Estado' : 'Sin efecto'}</span>
                    : <>
                      <b>{r.minPct.toLocaleString('es')} – {r.maxPct.toLocaleString('es')} %</b>
                      <span className="calc-bar"><span style={{width: `${Math.min(100, r.maxPct)}%`}} /><span className="min" style={{width: `${Math.min(100, r.minPct)}%`}} /></span>
                      <small>{r.ko}</small>
                    </>}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
