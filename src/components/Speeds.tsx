import {useMemo, useState} from 'react';
import {ITEMS, NEW_IN_REG, SPECIES, SPECIES_LIST, toID} from '../lib/data';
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

const mod = (spe: number, stage: number, x2: boolean, scarf: boolean, para: boolean) => {
  let v = stage >= 0 ? Math.floor((spe * (2 + stage)) / 2) : Math.floor((spe * 2) / (2 - stage));
  if (scarf) v = Math.floor(v * 1.5);
  if (x2) v *= 2;
  if (para) v = Math.floor(v / 2);
  return v;
};

export function Speeds({team}: {team: Team}) {
  const [scenario, setScenario] = useState<Scenario>('normal');
  const [myBoost, setMyBoost] = useState(false);
  const [foeScarf, setFoeScarf] = useState(false);
  const myTail = scenario === 'myTail';
  const foeTail = scenario === 'foeTail';
  const trickRoom = scenario === 'tr';
  const myStage = myBoost ? 1 : 0;
  const foeStage = scenario === 'foeDrop' ? -1 : 0;
  const [query, setQuery] = useState('');
  const [onlyNear, setOnlyNear] = useState(false);

  const rows = useMemo(() => {
    const mine: Row[] = team.members.map((m, i) => ({m, i})).filter(({m}) => m.species).map(({m, i}) => {
      const bf = battleForm(m, true)!;
      const spe = calcStats(bf.form, m).spe;
      return {
        key: `me${i}`, name: bf.form.name, nameEs: bf.form.nameEs, spe: mod(spe, myStage, myTail, m.item === 'choicescarf', false),
        mine: true, note: `${m.sp.spe} pts${m.item === 'choicescarf' ? ' · Pañuelo' : ''}`, scarf: 0,
      };
    });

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

    const all = [...mine, ...foes].filter((r) => r.mine || !query || toID(r.nameEs).includes(toID(query)) || toID(r.name).includes(toID(query)));
    all.sort((a, b) => (trickRoom ? a.spe - b.spe : b.spe - a.spe) || Number(b.mine) - Number(a.mine));
    if (!onlyNear || mine.length === 0) return all;
    // Solo los rivales cercanos (±10 %) a alguno de los míos
    return all.filter((r) => r.mine || mine.some((m) => Math.abs(r.spe - m.spe) <= m.spe * 0.1));
  }, [team, myTail, myStage, foeTail, foeStage, foeScarf, trickRoom, query, onlyNear]);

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
          <label className="mega-toggle"><input type="checkbox" checked={myBoost} onChange={(e) => setMyBoost(e.target.checked)} /> Mi equipo con +1 de Velocidad (Danza Dragón, Nitrocarga...)</label>
          {USAGE.available && <label className="mega-toggle"><input type="checkbox" checked={foeScarf} onChange={(e) => setFoeScarf(e.target.checked)} /> Rivales con Pañuelo Elección (los que suelen llevarlo)</label>}
          <label className="mega-toggle"><input type="checkbox" checked={onlyNear} onChange={(e) => setOnlyNear(e.target.checked)} /> Solo rivales con velocidad parecida a los míos (±10 %)</label>
          <input className="text-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar rival..." />
        </div>
      </div>
      <p className="hint">
        {USAGE.available
          ? `Rivales: los 50 más usados (${usageLabel()}) con su reparto más común; si al menos un 25 % lleva su megapiedra, se usa la mega. Los nuevos de la regulación actual aún no tienen estadísticas y salen con su velocidad máxima.`
          : 'Aún no hay datos de uso: se muestran todos los Pokémon con velocidad máxima (32 puntos y naturaleza +Vel).'}
      </p>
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
    </div>
  );
}

