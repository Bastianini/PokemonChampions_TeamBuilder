import {useState} from 'react';
import {ABILITIES, ITEMS, MOVES, NATURES, NEW_IN_REG, SPECIES, SPECIES_LIST, STAT_KEYS, STAT_SHORT, toID, type Species} from '../lib/data';
import {USAGE, USAGE_BY_ID, usageLabel, type UsagePokemon} from '../lib/usage';
import {dataFreshness} from '../lib/freshness';
import {ItemIcon, PokemonIcon, PokemonSprite, TypeBadge} from './ui';

const pct = (n: number) => `${n.toLocaleString('es', {maximumFractionDigits: n < 1 ? 2 : 1})} %`;

export function Meta({onAddToTeam, onCalc}: {
  onAddToTeam: (s: Species) => void;
  onCalc: (s: Species) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(USAGE.pokemon[0]?.id ?? null);

  if (!USAGE.available) {
    return (
      <div className="card">
        <h3>Meta</h3>
        <p>Todavía no hay datos de uso descargados.</p>
        <p className="hint">
          Se descargan de las estadísticas públicas de Smogon (combates clasificados de Pokémon Showdown) con <code>npm run fetch-usage</code>,
          y en la web publicada se actualizan solos cada semana.
        </p>
      </div>
    );
  }

  const q = toID(query);
  const matches = (s: Species) => !q || toID(s.nameEs).includes(q) || s.id.includes(q) || toID(s.name).includes(q);
  const list = USAGE.pokemon.filter((p) => SPECIES[p.id] && matches(SPECIES[p.id]));
  // Al buscar, también los Pokémon legales que no aparecen en las estadísticas
  const isNew = (s: Species) => NEW_IN_REG.has(s.id);
  // Nuevos en la regulación (siempre visibles) y, al buscar, cualquier otro sin datos
  const unranked = SPECIES_LIST.filter((s) => !USAGE_BY_ID[s.id] && matches(s) && (q || isNew(s)))
    .sort((a, b) => Number(isNew(b)) - Number(isNew(a)));
  const current = USAGE_BY_ID[open ?? ''] ?? null;
  const currentNoData = !current && open && SPECIES[open] ? SPECIES[open] : null;

  return (
    <div className="meta">
      <div className="meta-list card">
        <div className="meta-head">
          <input className="text-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar..." />
          <small className="muted">{usageLabel()} · {USAGE.battles?.toLocaleString('es')} combates</small>
          {dataFreshness().slice(1).map((f) => <small key={f.label} className="muted">{f.label}: {f.value}</small>)}
        </div>
        <ol>
          {list.map((p) => {
            const s = SPECIES[p.id];
            const rank = USAGE.pokemon.indexOf(p) + 1;
            return (
              <li key={p.id} className={p.id === open ? 'active' : ''} onClick={() => setOpen(p.id)}>
                <span className="muted rank">{rank}</span>
                <PokemonIcon name={s.name} />
                <span className="meta-name">{s.nameEs}</span>
                <span className="meta-usage"><span style={{width: `${Math.min(100, p.usage * 2)}%`}} /></span>
                <b className="num">{pct(p.usage)}</b>
              </li>
            );
          })}
          {unranked.map((s) => (
            <li key={s.id} className={s.id === open ? 'active' : ''} onClick={() => setOpen(s.id)}>
              <span className="muted rank">—</span>
              <PokemonIcon name={s.name} />
              <span className="meta-name">{s.nameEs}</span>
              <span />
              {isNew(s) ? <span className="new-tag num">nuevo</span> : <span className="muted small num">sin datos</span>}
            </li>
          ))}
          {list.length + unranked.length === 0 && <li className="muted">Ningún Pokémon legal se llama así.</li>}
        </ol>
        <p className="hint">{USAGE.pokemon.length} Pokémon con datos. Busca cualquier otro Pokémon legal por su nombre en español o inglés.</p>
      </div>
      {current && <MetaDetail p={current} onAddToTeam={onAddToTeam} onCalc={onCalc} onOpen={setOpen} />}
      {currentNoData && (
        <div className="meta-detail card">
          <div className="form-top">
            <PokemonSprite name={currentNoData.name} size={100} />
            <div>
              <h2>{currentNoData.nameEs}</h2>
              <div className="types-row">{currentNoData.types.map((t) => <TypeBadge key={t} type={t} />)}</div>
              <p className="muted">
                {NEW_IN_REG.has(currentNoData.id)
                  ? <>Es <b>nuevo en la regulación actual</b> (no era legal en la anterior), así que aún no hay estadísticas suyas. Saldrán cuando Smogon publique las de esta regulación.</>
                  : <>No aparece en las estadísticas de uso de este periodo: casi nadie lo usa ({usageLabel()}).</>}
              </p>
              <div className="team-actions">
                <button className="btn primary" onClick={() => onAddToTeam(currentNoData)}>Añadir al equipo</button>
                <button className="btn" onClick={() => onCalc(currentNoData)}>Usar en la calculadora</button>
                <a className="btn" href={`https://www.pikalytics.com/pokedex/gen9championsvgc2026regmd/${encodeURIComponent(currentNoData.name)}`} target="_blank" rel="noreferrer">Ver en Pikalytics ↗</a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Bars({rows}: {rows: {key: string; label: React.ReactNode; pct: number}[]}) {
  return (
    <ul className="bars">
      {rows.map((r) => (
        <li key={r.key}>
          <span className="bar-label">{r.label}</span>
          <span className="bar"><span style={{width: `${Math.min(100, r.pct)}%`}} /></span>
          <span className="num">{pct(r.pct)}</span>
        </li>
      ))}
    </ul>
  );
}

function MetaDetail({p, onAddToTeam, onCalc, onOpen}: {
  p: UsagePokemon;
  onAddToTeam: (s: Species) => void;
  onCalc: (s: Species) => void;
  onOpen: (id: string) => void;
}) {
  const s = SPECIES[p.id];
  return (
    <div className="meta-detail card">
      <div className="form-top">
        <PokemonSprite name={s.name} size={100} />
        <div>
          <h2>{s.nameEs}</h2>
          <div className="types-row">{s.types.map((t) => <TypeBadge key={t} type={t} />)}</div>
          <p className="muted">Uso: <b>{pct(p.usage)}</b></p>
          <div className="team-actions">
            <button className="btn primary" onClick={() => onAddToTeam(s)}>Añadir al equipo (set más usado)</button>
            <button className="btn" onClick={() => onCalc(s)}>Usar en la calculadora</button>
            <a className="btn" href={`https://www.pikalytics.com/pokedex/gen9championsvgc2026regmd/${encodeURIComponent(s.name)}`} target="_blank" rel="noreferrer">Ver en Pikalytics ↗</a>
          </div>
        </div>
      </div>
      <div className="meta-cols">
        <section>
          <h3>Movimientos</h3>
          <Bars rows={p.moves.map(([m, v]) => ({key: m, pct: v, label: MOVES[m] ? <><TypeBadge type={MOVES[m].type} small /> {MOVES[m].nameEs}</> : m}))} />
        </section>
        <section>
          <h3>Objetos</h3>
          <Bars rows={p.items.map(([i, v]) => ({key: i, pct: v, label: <><ItemIcon item={i} /> {ITEMS[i]?.nameEs ?? i}</>}))} />
          <h3>Habilidades</h3>
          <Bars rows={p.abilities.map(([a, v]) => ({key: a, pct: v, label: ABILITIES[a]?.nameEs ?? a}))} />
        </section>
        <section>
          <h3>Repartos de puntos</h3>
          <ul className="spreads">
            {p.spreads.map((sp, i) => (
              <li key={i}>
                <b>{NATURES.find((n) => n.id === sp.nature)?.nameEs ?? sp.nature}</b>{' '}
                {STAT_KEYS.map((k, j) => sp.sp[j] ? `${sp.sp[j]} ${STAT_SHORT[k]}` : null).filter(Boolean).join(' / ')}
                <span className="muted"> · {pct(sp.pct)}</span>
              </li>
            ))}
          </ul>
          <h3>Compañeros habituales</h3>
          <ul className="mates">
            {p.teammates.map(([t, v]) => SPECIES[t] && (
              <li key={t} onClick={() => onOpen(t)} title="Ver">
                <PokemonIcon name={SPECIES[t].name} /> {SPECIES[t].nameEs} <span className="muted">{pct(v)}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
