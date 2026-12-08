import {useMemo, useState} from 'react';
import {ITEMS, NEW_IN_REG, SPECIES, SPECIES_LIST, toID, type SpeciesBase} from '../lib/data';
import {battleForm, calcStat, calcStats, type Team} from '../lib/team';
import {USAGE, USAGE_BY_ID, usageLabel} from '../lib/usage';
import {PokemonIcon} from './ui';

type Scenario = 'normal' | 'myTail' | 'foeTail' | 'foeDrop' | 'tr';
const SCENARIOS: [Scenario, string, string][] = [
  ['normal', 'Normal', 'Sin cambios de velocidad'],
  ['myTail', 'Tengo Viento Afín', 'Tu equipo va al doble de velocidad'],
  ['foeTail', 'El rival tiene Viento Afín', 'Los rivales van al doble'],
  ['foeDrop', 'Tras mi Viento Hielo', 'Rivales con −1 (Viento Hielo, Electrotela...)'],
  ['tr', 'Espacio Raro', 'Se mueve primero el más lento'],
];

interface Row {
  key: string;
  name: string;
  nameEs: string;
  spe: number;
  mine: boolean;
  note: string;
  scarf: number;
  isNew?: boolean;
}

interface Mine {
  i: number;
  form: SpeciesBase;
  raw: number;
  stage: number;
  scarf: boolean;
  spe: number;
  visible: boolean;
  note: string;
}

const mod = (spe: number, stage: number, x2: boolean, scarf: boolean, para: boolean) => {
  let v = stage >= 0 ? Math.floor((spe * (2 + stage)) / 2) : Math.floor((spe * 2) / (2 - stage));
  if (scarf) v = Math.floor(v * 1.5);
  if (x2) v *= 2;
  if (para) v = Math.floor(v / 2);
  return v;
};

export function Speeds({team}: {team: Team}) {
  const [scenario, setScenario] = useState<Scenario>('normal');
  const [foeScarf, setFoeScarf] = useState(false);
  // Ajustes de cada Pokémon tuyo: si se muestra y sus cambios de Velocidad (+1 tras Danza Dragón...)
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [stages, setStages] = useState<Record<number, number>>({});
  const myTail = scenario === 'myTail';
  const foeTail = scenario === 'foeTail';
  const trickRoom = scenario === 'tr';
  const foeStage = scenario === 'foeDrop' ? -1 : 0;

  // Tus Pokémon con su velocidad final en el escenario elegido
  const mineAll: Mine[] = team.members.map((m, i) => ({m, i})).filter(({m}) => m.species).map(({m, i}) => {
    const bf = battleForm(m, true)!;
    const base = calcStats(bf.form, m).spe;
    const stage = stages[i] ?? 0;
    const scarf = m.item === 'choicescarf';
    const extras = [stage ? `${stage > 0 ? '+' : ''}${stage}` : '', scarf ? 'Pañuelo' : '', myTail ? 'Viento Afín' : ''].filter(Boolean);
    return {
      i, form: bf.form, raw: base, stage, scarf,
      spe: mod(base, stage, myTail, scarf, false),
      visible: !hidden.has(i),
      note: `${m.sp.spe} pts${extras.length ? ` · ${extras.join(', ')}` : ''}`,
    };
  });
  const mine = mineAll.filter((x) => x.visible);
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'base' | 'meta'>('base');
  const [onlyNear, setOnlyNear] = useState(false);

  const rows = useMemo(() => {
    const myRows: Row[] = mine.map((x) => ({
      key: `me${x.i}`, name: x.form.name, nameEs: x.form.nameEs, spe: x.spe, mine: true, note: x.note, scarf: 0,
    }));

    const foes: Row[] = [];
    if (USAGE.available) {
      for (const u of USAGE.pokemon.slice(0, 50)) {
        const s = SPECIES[u.id];
        if (!s) continue;
        // Formas que se usan de verdad: cada mega que lleva al menos un 25 %, y la normal si la lleva al menos un 25 %
        const megaShares = u.items.filter(([i]) => ITEMS[i]?.megaStone);
        const forms: {form: typeof s | (typeof s.megas)[number]; share: number}[] = [];
        for (const [i, pct] of megaShares) {
          const mega = s.megas.find((x) => x.item === i);
          if (mega && pct >= 25) forms.push({form: mega, share: pct});
        }
        const baseShare = 100 - megaShares.reduce((n, [, pct]) => n + pct, 0);
        if (forms.length === 0 || baseShare >= 25) forms.push({form: s, share: baseShare});
        const spread = u.spreads[0];
        const sp = spread ? spread.sp[5] : 0;
        const nature = spread?.nature ?? 'serious';
        const scarf = u.items.find(([i]) => i === 'choicescarf')?.[1] ?? 0;
        for (const {form, share} of forms) {
          const spe = calcStat('spe', form.baseStats.spe, sp, nature);
          const isBase = form.id === s.id;
          foes.push({
            key: form.id, name: form.name, nameEs: form.nameEs,
            spe: mod(spe, foeStage, foeTail, foeScarf && isBase && scarf > 0, false),
            mine: false,
            note: `${u.usage.toLocaleString('es')} % uso${forms.length > 1 ? ` (esta forma ~${Math.round(share)} %)` : ''} · ${sp} pts${isBase && scarf ? ` · Pañuelo ${scarf.toLocaleString('es')} %` : ''}`,
            scarf: isBase ? scarf : 0,
          });
        }
      }
      // Nuevos en esta regulación sin estadísticas todavía: velocidad máxima (32 puntos, +Vel), también su mega
      for (const id of NEW_IN_REG) {
        const s = SPECIES[id];
        if (!s || USAGE_BY_ID[id]) continue;
        for (const form of [s, ...s.megas]) {
          const spe = calcStat('spe', form.baseStats.spe, 32, 'jolly');
          foes.push({key: form.id, name: form.name, nameEs: form.nameEs, spe: mod(spe, foeStage, foeTail, false, false), mine: false, note: 'nuevo en M-D · sin datos (vel. máx.: 32 pts, +Vel)', scarf: 0, isNew: true});
        }
      }
    } else {
      // Sin datos de uso: todos los Pokémon con velocidad máxima (32 puntos y naturaleza +Vel)
      for (const s of SPECIES_LIST) {
        const spe = calcStat('spe', s.baseStats.spe, 32, 'jolly');
        foes.push({key: s.id, name: s.name, nameEs: s.nameEs, spe: mod(spe, foeStage, foeTail, false, false), mine: false, note: 'máx. (32 pts, +Vel)', scarf: 0});
      }
    }

    const all = [...myRows, ...foes].filter((r) => r.mine || !query || toID(r.nameEs).includes(toID(query)) || toID(r.name).includes(toID(query)));
    all.sort((a, b) => (trickRoom ? a.spe - b.spe : b.spe - a.spe) || Number(b.mine) - Number(a.mine));
    if (!onlyNear || myRows.length === 0) return all;
    // Solo los rivales cercanos (±10 %) a alguno de los míos
    return all.filter((r) => r.mine || myRows.some((m) => Math.abs(r.spe - m.spe) <= m.spe * 0.1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [team, myTail, stages, hidden, foeTail, foeStage, foeScarf, trickRoom, query, onlyNear]);

  return (
    <div className="speeds">
      <div className="card">
        <h3>Escenario</h3>
        <div className="scenarios">
          {SCENARIOS.map(([id, label, desc]) => (
            <button key={id} className={`scenario${scenario === id ? ' on' : ''}`} onClick={() => setScenario(id)}>
              <b>{label}</b><small>{desc}</small>
            </button>
          ))}
        </div>
        <div className="speed-controls">
          {view === 'meta' && USAGE.available && <label className="mega-toggle"><input type="checkbox" checked={foeScarf} onChange={(e) => setFoeScarf(e.target.checked)} /> Rivales con Pañuelo Elección (los que suelen llevarlo)</label>}
          <label className="mega-toggle"><input type="checkbox" checked={onlyNear} onChange={(e) => setOnlyNear(e.target.checked)} /> Solo rivales con velocidad parecida a los míos (±10 %)</label>
          <input className="text-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar rival..." />
        </div>
      </div>

      {mineAll.length > 0 && (
        <div className="card">
          <h3>Tus Pokémon</h3>
          <div className="my-speeds">
            {mineAll.map((x) => (
              <div key={x.i} className={`my-speed${x.visible ? '' : ' off'}`}>
                <label className="mega-toggle" title="Mostrar u ocultar en la tabla">
                  <input type="checkbox" checked={x.visible} onChange={() => setHidden((h) => {
                    const n = new Set(h);
                    if (n.has(x.i)) n.delete(x.i); else n.add(x.i);
                    return n;
                  })} />
                  <PokemonIcon name={x.form.name} />{x.form.nameEs}
                </label>
                <select value={x.stage} title="Cambios de Velocidad de este Pokémon" onChange={(e) => setStages((st) => ({...st, [x.i]: Number(e.target.value)}))}>
                  {[2, 1, 0, -1, -2].map((b) => <option key={b} value={b}>{b > 0 ? `+${b}` : b === 0 ? '±0' : b}</option>)}
                </select>
                <b className="num">{x.spe}</b>
                <small className="muted">{x.note}</small>
              </div>
            ))}
          </div>
          <div className="team-actions">
            <button className="link-btn" onClick={() => setHidden(new Set())}>Ver todos</button>
            {mineAll.map((x) => (
              <button key={x.i} className="link-btn" onClick={() => setHidden(new Set(mineAll.filter((y) => y.i !== x.i).map((y) => y.i)))}>Solo {x.form.nameEs}</button>
            ))}
          </div>
          <p className="hint">Marca a quién quieres ver y ajusta sus cambios de Velocidad uno a uno (+1 tras Danza Dragón o Nitrocarga, −1 tras recibir Viento Hielo...). El escenario de arriba se aplica encima.</p>
        </div>
      )}
      <div className="view-switch">
        <button className={view === 'base' ? 'on' : ''} onClick={() => setView('base')}>Todos por velocidad base</button>
        <button className={view === 'meta' ? 'on' : ''} onClick={() => setView('meta')}>Más usados del meta</button>
      </div>
      <p className="hint">
        {view === 'base'
          ? 'Todos los Pokémon legales (y sus megas) agrupados por velocidad base, con los valores de referencia. Cada Pokémon tuyo sale en su propia fila, en el sitio que le corresponde por su velocidad real (comparada con el máximo de cada rival; en Espacio Raro, con el mínimo).'
          : USAGE.available
            ? `Rivales: los 50 más usados (${usageLabel()}) con su reparto más común; si al menos un 25 % lleva su megapiedra, se usa la mega. Los nuevos de la regulación actual aún no tienen estadísticas y salen con su velocidad máxima.`
            : 'Aún no hay datos de uso: se muestran todos los Pokémon con velocidad máxima (32 puntos y naturaleza +Vel).'}
      </p>
      {view === 'base' ? (
        <BaseSpeedTable mine={mine} query={query} trickRoom={trickRoom} onlyNear={onlyNear}
          foe={(v) => mod(v, foeStage, foeTail, false, false)} />
      ) : (
      <div className="card">
          <table className="speed-list">
            <thead><tr><th>#</th><th>Pokémon</th><th className="num">Velocidad</th><th>Detalle</th></tr></thead>
            <tbody>
              {rows.map((r, i) => {
                const prev = rows[i - 1];
                const tie = prev && prev.spe === r.spe;
                return (
                  <tr key={r.key} className={r.mine ? 'mine' : ''}>
                    <td className="muted">{tie ? '=' : i + 1}</td>
                    <td><PokemonIcon name={r.name} />{r.nameEs}{r.mine && <span className="me-tag">tuyo</span>}{r.isNew && <span className="new-tag">nuevo</span>}</td>
                    <td className="num"><b>{r.spe}</b></td>
                    <td className="muted small">{r.note}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}


/** Tabla de todos los Pokémon legales agrupados por velocidad base (como poke-folio) */
function BaseSpeedTable({mine, query, trickRoom, onlyNear, foe}: {
  mine: Mine[];
  query: string;
  trickRoom: boolean;
  onlyNear: boolean;
  foe: (v: number) => number;
}) {
  const myIds = new Set(mine.map((m) => m.form.id));
  const q = toID(query);
  const groups = new Map<number, {id: string; name: string; nameEs: string}[]>();
  for (const s of SPECIES_LIST) {
    for (const form of [s, ...s.megas]) {
      if (q && !toID(form.nameEs).includes(q) && !form.id.includes(q) && !myIds.has(form.id)) continue;
      const b = form.baseStats.spe;
      if (!groups.has(b)) groups.set(b, []);
      groups.get(b)!.push({id: form.id, name: form.name, nameEs: form.nameEs});
    }
  }
  const v = (b: number, sp: number, nat: 'jolly' | 'serious' | 'brave') => foe(calcStat('spe', b, sp, nat));
  const max = (b: number) => v(b, 32, 'jolly');
  const min = (b: number) => v(b, 0, 'brave');
  let bases = [...groups.keys()].sort((a, b) => (trickRoom ? a - b : b - a));
  if (onlyNear && mine.length) {
    bases = bases.filter((b) => [max(b), v(b, 32, 'serious'), v(b, 0, 'serious'), min(b)].some((x) => mine.some((m) => Math.abs(x - m.spe) <= m.spe * 0.1)));
  }

  // Dónde va cada Pokémon tuyo: antes del primer grupo al que supera siempre
  // (sin Espacio Raro: su velocidad es mayor que el máximo del grupo; con Espacio Raro: menor que el mínimo)
  const placeBefore = new Map<number, Mine[]>();
  const atEnd: Mine[] = [];
  for (const m of [...mine].sort((a, b) => (trickRoom ? a.spe - b.spe : b.spe - a.spe))) {
    const idx = bases.findIndex((b) => (trickRoom ? m.spe < min(b) : m.spe > max(b)));
    if (idx === -1) atEnd.push(m);
    else placeBefore.set(bases[idx], [...(placeBefore.get(bases[idx]) ?? []), m]);
  }
  const myRow = (m: Mine) => (
    <tr key={`me${m.i}`} className="my-row">
      <td className="num"><span className="me-tag">tuyo</span></td>
      <td><span className="base-mon me"><PokemonIcon name={m.form.name} />{m.form.nameEs}</span> <small className="muted">{m.note}</small></td>
      <td className="num" colSpan={4}>
        <b>{m.spe}</b>{' '}
        <small className="muted">{trickRoom ? 'en Espacio Raro se mueve antes que todos los de abajo, aunque vayan al mínimo' : 'más rápido que todos los de abajo, aunque vayan a tope'}</small>
      </td>
    </tr>
  );

  return (
    <div className="card">
      <table className="base-speed">
        <thead>
          <tr>
            <th className="num">Base</th>
            <th>Pokémon</th>
            <th className="num" title="32 puntos y naturaleza que sube Velocidad">+Vel 32</th>
            <th className="num" title="32 puntos, naturaleza neutra">Neutra 32</th>
            <th className="num" title="0 puntos, naturaleza neutra">Neutra 0</th>
            <th className="num" title="0 puntos y naturaleza que baja Velocidad (mínima, para Espacio Raro)">−Vel 0</th>
          </tr>
        </thead>
        <tbody>
          {bases.map((b) => [
            ...(placeBefore.get(b) ?? []).map(myRow),
            <tr key={b}>
              <td className="num"><b>{b}</b></td>
              <td>
                <div className="base-mons">
                  {groups.get(b)!.map((p) => (
                    <span key={p.id} className={`base-mon${myIds.has(p.id) ? ' me-base' : ''}`} title={myIds.has(p.id) ? `Tu ${p.nameEs} (su velocidad base; su fila está más arriba o abajo según su velocidad real)` : p.nameEs}>
                      <PokemonIcon name={p.name} />{p.nameEs}{NEW_IN_REG.has(p.id) && <span className="new-tag">nuevo</span>}
                    </span>
                  ))}
                </div>
              </td>
              <td className="num">{max(b)}</td>
              <td className="num">{v(b, 32, 'serious')}</td>
              <td className="num">{v(b, 0, 'serious')}</td>
              <td className="num">{min(b)}</td>
            </tr>,
          ])}
          {atEnd.map(myRow)}
        </tbody>
      </table>
    </div>
  );
}
