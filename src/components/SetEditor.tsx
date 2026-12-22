import {useMemo, useState} from 'react';
import {
  ABILITIES, ITEM_LIST, ITEMS, MOVES, NATURES, SPECIES, SPECIES_LIST, STAT_KEYS, STAT_LABELS,
  STAT_SHORT, natureById, type StatKey,
} from '../lib/data';
import {SP_MAX, SP_TOTAL, calcStat, calcStats, megaFor, setForSpecies, spUsed, type PokemonSet} from '../lib/team';
import {CategoryBadge, ItemIcon, PokemonIcon, PokemonSprite, SearchSelect, TypeBadge, type Option} from './ui';

const SPECIES_OPTIONS: Option[] = SPECIES_LIST.map((s) => ({
  value: s.id,
  label: s.nameEs,
  search: s.name,
  left: <PokemonIcon name={s.name} />,
  right: <span className="opt-types">{s.types.map((t) => <TypeBadge key={t} type={t} small />)}</span>,
}));

/** "+Atq −AtE" (o "neutra") */
function natureEffect(id: string) {
  const n = natureById(id);
  if (!n.plus || n.plus === n.minus) return <small className="muted">· neutra</small>;
  return <small className="nat-effect">· <b className="plus">+{STAT_SHORT[n.plus]}</b> <b className="minus">−{STAT_SHORT[n.minus!]}</b></small>;
}

const NATURE_OPTIONS: Option[] = NATURES.map((n) => ({
  value: n.id,
  label: n.nameEs,
  search: n.name,
  right: (
    <span className="opt-nature">
      {n.plus && n.plus !== n.minus ? <><b className="plus">+{STAT_SHORT[n.plus]}</b> <b className="minus">−{STAT_SHORT[n.minus!]}</b></> : <i>neutra</i>}
    </span>
  ),
}));

export function SetEditor({
  set, onChange, usedItems, autoOpen, onAutoOpen,
}: {
  set: PokemonSet;
  onChange: (s: PokemonSet) => void;
  /** Objetos que ya llevan otros miembros del equipo */
  usedItems: Set<string>;
  /** Abre el buscador de Pokémon (al pulsar un hueco) */
  autoOpen?: boolean;
  onAutoOpen?: () => void;
}) {
  const species = set.species ? SPECIES[set.species] : null;
  const mega = megaFor(set);
  const [showMega, setShowMega] = useState(true);
  const [pending, setPending] = useState<{plus?: StatKey; minus?: StatKey}>({});
  const form = mega && showMega ? mega : species;

  const itemOptions = useMemo<Option[]>(() => {
    return ITEM_LIST
      .filter((it) => !it.megaStone || species?.megas.some((m) => m.item === it.id))
      .map((it) => ({
        value: it.id,
        label: it.nameEs,
        search: it.name,
        sub: it.desc,
        title: it.descEn,
        left: <ItemIcon item={it.id} />,
        disabled: usedItems.has(it.id),
        right: usedItems.has(it.id) ? <small className="muted">en uso</small> : it.megaStone ? <small className="mega-tag">MEGA</small> : undefined,
      }))
      // Piedras activadoras primero
      .sort((a, b) => Number(!ITEMS[a.value].megaStone) - Number(!ITEMS[b.value].megaStone));
  }, [species, usedItems]);

  const moveOptions = useMemo<Option[]>(() => {
    if (!species) return [];
    // Los que aprende en Champions, más los que ya lleva aunque no sean válidos (para poder verlos y cambiarlos)
    const invalid = set.moves.filter((m) => m && !species.moves.includes(m) && MOVES[m]) as string[];
    return [...species.moves, ...invalid]
      .map((id) => MOVES[id])
      .filter(Boolean)
      .sort((a, b) => a.nameEs.localeCompare(b.nameEs, 'es'))
      .map((m) => ({
        value: m.id,
        label: m.nameEs,
        search: m.name,
        sub: m.desc,
        title: m.descEn,
        disabled: set.moves.includes(m.id),
        right: (
          <span className="opt-move">
            <TypeBadge type={m.type} small />
            <CategoryBadge category={m.category} />
            <span className="bp">{m.basePower || '—'}</span>
          </span>
        ),
      }));
  }, [species, set.moves]);

  if (!species) {
    return (
      <div className="set-editor empty-slot">
        <p>Hueco libre. Elige un Pokémon:</p>
        <SearchSelect value={null} options={SPECIES_OPTIONS} placeholder="Buscar Pokémon..." autoOpen={autoOpen} onAutoOpen={onAutoOpen} onChange={(id) => id && onChange(setForSpecies(SPECIES[id]))} />
      </div>
    );
  }

  const stats = calcStats(form!, set);
  const used = spUsed(set.sp);
  const nature = natureById(set.nature);
  const neutral = !nature.plus || nature.plus === nature.minus;

  /** Pulsar + o − en una stat: elige la naturaleza como en Showdown */
  const pickNature = (which: 'plus' | 'minus', k: StatKey) => {
    const cur = {plus: neutral ? pending.plus : nature.plus!, minus: neutral ? pending.minus : nature.minus!};
    // Pulsar otra vez el mismo: quitarlo (vuelve a neutra)
    if (cur[which] === k) {
      setPending({});
      onChange({...set, nature: 'serious'});
      return;
    }
    const next = {...cur, [which]: k};
    if (next.plus && next.minus && next.plus === next.minus) next[which === 'plus' ? 'minus' : 'plus'] = undefined;
    if (next.plus && next.minus) {
      const n = NATURES.find((x) => x.plus === next.plus && x.minus === next.minus);
      setPending({});
      if (n) onChange({...set, nature: n.id});
    } else {
      // Falta la otra mitad: se guarda hasta que la elija
      setPending(next);
      if (!neutral) onChange({...set, nature: 'serious'});
    }
  };
  const abilityOptions: Option[] = species.abilities.map((a) => ({
    value: a, label: ABILITIES[a]?.nameEs ?? a, search: ABILITIES[a]?.name, sub: ABILITIES[a]?.desc, title: ABILITIES[a]?.descEn,
  }));

  const setSP = (k: keyof typeof set.sp, v: number) => {
    const others = used - set.sp[k];
    const val = Math.max(0, Math.min(SP_MAX, SP_TOTAL - others, Math.round(v) || 0));
    onChange({...set, sp: {...set.sp, [k]: val}});
  };

  return (
    <div className="set-editor">
      <div className="set-head">
        <div className="set-sprite">
          <PokemonSprite name={form!.name} size={120} />
          {mega && (
            <label className="mega-toggle">
              <input type="checkbox" checked={showMega} onChange={(e) => setShowMega(e.target.checked)} /> Ver mega
            </label>
          )}
        </div>
        <div className="set-main">
          <SearchSelect
            value={species.id}
            options={SPECIES_OPTIONS}
            autoOpen={autoOpen} onAutoOpen={onAutoOpen}
            onChange={(id) => id && id !== species.id && onChange(setForSpecies(SPECIES[id]))}
          />
          <div className="types-row">
            {form!.types.map((t) => <TypeBadge key={t} type={t} />)}
            {mega && showMega && <span className="mega-tag">{mega.nameEs}</span>}
          </div>
          <div className="field-grid">
            <label>Objeto
              <SearchSelect
                value={set.item}
                options={itemOptions}
                allowClear
                placeholder="Sin objeto"
                onChange={(it) => onChange({...set, item: it})}
              />
            </label>
            <label>Habilidad
              {mega && showMega ? (
                <div className="static-field" title={ABILITIES[mega.abilities[0]]?.desc}>
                  {ABILITIES[mega.abilities[0]]?.nameEs} <small className="muted">(mega)</small>
                </div>
              ) : (
                <SearchSelect value={set.ability} options={abilityOptions} onChange={(a) => onChange({...set, ability: a})} />
              )}
            </label>
            <label>Naturaleza
              <SearchSelect value={set.nature} options={NATURE_OPTIONS} onChange={(n) => { setPending({}); if (n) onChange({...set, nature: n}); }}
                renderValue={(o) => <span className="ss-value">{o.label} {natureEffect(o.value)}</span>} />
            </label>
          </div>
          {(set.item && ITEMS[set.item]) && <p className="hint">{ITEMS[set.item].desc}</p>}
        </div>
      </div>

      <h3>Movimientos</h3>
      {set.moves.some((m) => m && !species.moves.includes(m)) && (
        <p className="warn small-warn">
          No aprende en Champions: {set.moves.filter((m) => m && !species.moves.includes(m)).map((m) => MOVES[m!]?.nameEs ?? m).join(', ')}. Cámbialo por otro.
        </p>
      )}
      <div className="moves-grid">
        {set.moves.map((mv, i) => (
          <SearchSelect
            key={i}
            value={mv}
            options={moveOptions}
            allowClear
            placeholder={`Movimiento ${i + 1}`}
            onChange={(id) => {
              const moves = [...set.moves];
              moves[i] = id;
              onChange({...set, moves});
            }}
            renderValue={(o) => (
              <>
                {!species.moves.includes(o.value) && <span className="bad" title="No lo aprende en Champions">⚠</span>}
                <TypeBadge type={MOVES[o.value].type} small />
                <span className="ss-value">{o.label}</span>
                <span className="bp">{MOVES[o.value].basePower || ''}</span>
              </>
            )}
          />
        ))}
      </div>

      <h3>
        Puntos de stats <span className={`sp-total${used === SP_TOTAL ? ' full' : ''}`}>{used}/{SP_TOTAL}</span>
        <button className="link-btn" onClick={() => onChange({...set, sp: {hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0}})}>Reiniciar</button>
      </h3>
      {(pending.plus || pending.minus) && (
        <p className="hint nature-pending">
          {pending.plus ? `Sube ${STAT_LABELS[pending.plus]}: ahora pulsa − en la stat que quieres que baje.` : `Baja ${STAT_LABELS[pending.minus!]}: ahora pulsa + en la stat que quieres que suba.`}
          {' '}<button className="link-btn" onClick={() => setPending({})}>Cancelar</button>
        </p>
      )}
      <div className="stats">
        {STAT_KEYS.map((k) => {
          const isPlus = nature.plus === k && nature.minus !== k;
          const isMinus = nature.minus === k && nature.plus !== k;
          // Diferencia con una naturaleza neutra
          const delta = k === 'hp' ? 0 : stats[k] - calcStat(k, form!.baseStats[k], set.sp[k], 'serious');
          return (
            <div className={`stat-row${isPlus ? ' nat-plus' : isMinus ? ' nat-minus' : ''}`} key={k}>
              <span className={`stat-name${isPlus ? ' plus' : isMinus ? ' minus' : ''}`}>
                {STAT_LABELS[k]}
                {k !== 'hp' && (
                  <span className="nat-btns">
                    <button className={`nat-btn up${isPlus || pending.plus === k ? ' on' : ''}`} title={`Naturaleza que sube ${STAT_LABELS[k]}`} onClick={() => pickNature('plus', k)}>+</button>
                    <button className={`nat-btn down${isMinus || pending.minus === k ? ' on' : ''}`} title={`Naturaleza que baja ${STAT_LABELS[k]}`} onClick={() => pickNature('minus', k)}>−</button>
                  </span>
                )}
              </span>
              <span className="stat-base" title="Stat base">{form!.baseStats[k]}</span>
              <input
                type="range" min={0} max={SP_MAX} value={set.sp[k]}
                onChange={(e) => setSP(k, Number(e.target.value))}
                aria-label={`Puntos en ${STAT_LABELS[k]}`}
              />
              <input
                type="number" className="sp-input" min={0} max={SP_MAX} value={set.sp[k]}
                onChange={(e) => setSP(k, Number(e.target.value))}
              />
              <span className={`stat-final${isPlus ? ' plus' : isMinus ? ' minus' : ''}`}>
                {stats[k]}
                {delta !== 0 && <small className="nat-delta">{delta > 0 ? `▲ +${delta}` : `▼ ${delta}`}</small>}
              </span>
              <span className="stat-bar"><span style={{width: `${Math.min(100, (stats[k] / 250) * 100)}%`}} /></span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
