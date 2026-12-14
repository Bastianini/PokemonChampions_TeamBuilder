import {useMemo, useState} from 'react';
import {DATA, SPECIES, type Species} from './lib/data';
import {exportTeam, importTeam} from './lib/showdown';
import {useChecklist, useTeams} from './lib/storage';
import {emptySet, megaFor, newTeam, type PokemonSet, type Team} from './lib/team';
import {commonSet} from './lib/usage';
import {dataFreshness} from './lib/freshness';
import {ChecklistEditor} from './components/ChecklistEditor';
import {Calculator, calcStateFor, type CalcState} from './components/Calculator';
import {Meta} from './components/Meta';
import {Pokedex} from './components/Pokedex';
import {Speeds} from './components/Speeds';
import {SubstituteDialog} from './components/SubstituteDialog';
import {SetEditor} from './components/SetEditor';
import {AdviceCard, CoverageCard, SimilarTeamsCard} from './components/TeamAdvice';
import {TeamAnalysis} from './components/TeamAnalysis';
import {Modal, PokemonIcon} from './components/ui';

type Tab = 'team' | 'meta' | 'calc' | 'speed' | 'dex';
const TABS: [Tab, string][] = [['team', 'Equipo'], ['meta', 'Meta'], ['calc', 'Calculadora'], ['speed', 'Velocidades'], ['dex', 'Pokédex']];

export default function App() {
  const [teams, setTeams] = useTeams();
  const [checklist, setChecklist] = useChecklist();
  const [teamId, setTeamId] = useState(teams[0].id);
  const [slot, setSlot] = useState(0);
  const [openSearch, setOpenSearch] = useState(false);
  const [tab, setTab] = useState<Tab>('team');
  const [dialog, setDialog] = useState<null | 'import' | 'export' | 'checklist' | 'substitute'>(null);
  const [sidebar, setSidebar] = useState(false);
  const [calcL, setCalcL] = useState<CalcState | null>(null);
  const [calcR, setCalcR] = useState<CalcState | null>(null);

  const team = teams.find((t) => t.id === teamId) ?? teams[0];

  const updateTeam = (patch: Partial<Team>) =>
    setTeams((ts) => ts.map((t) => (t.id === team.id ? {...t, ...patch, updatedAt: Date.now()} : t)));
  const updateMember = (i: number, set: PokemonSet) =>
    updateTeam({members: team.members.map((m, j) => (j === i ? set : m))});

  const usedItems = useMemo(
    () => new Set(team.members.filter((_, i) => i !== slot).map((m) => m.item).filter(Boolean) as string[]),
    [team, slot],
  );

  const addTeam = (t = newTeam()) => {
    setTeams((ts) => [t, ...ts]);
    setTeamId(t.id);
    setSlot(0);
    setTab('team');
    setSidebar(false);
  };
  const deleteTeam = (id: string) => {
    if (!confirm('¿Borrar este equipo? No se puede deshacer.')) return;
    const rest = teams.filter((t) => t.id !== id);
    const next = rest.length ? rest : [newTeam()];
    setTeams(next);
    if (id === team.id) setTeamId(next[0].id);
  };
  const duplicateTeam = () =>
    addTeam({...structuredClone(team), id: crypto.randomUUID(), name: `${team.name} (copia)`, updatedAt: Date.now()});

  const addFromDex = (s: Species) => {
    const free = team.members.findIndex((m) => !m.species);
    const target = free >= 0 ? free : slot;
    if (free < 0 && !confirm(`El equipo está lleno. ¿Sustituir a ${SPECIES[team.members[slot].species!]?.nameEs}?`)) return;
    const used = new Set(team.members.filter((_, i) => i !== target).map((m) => m.item).filter(Boolean) as string[]);
    updateMember(target, commonSet(s, used));
    setSlot(target);
    setTab('team');
  };

  return (
    <div className="app">
      <header className="topbar">
        <button className="icon-btn menu-btn" onClick={() => setSidebar((v) => !v)} aria-label="Equipos">☰</button>
        <h1>Champions <span>TeamBuilder</span></h1>
        <nav className="tabs">
          {TABS.map(([id, label]) => (
            <button key={id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>
          ))}
        </nav>
        <span className="reg" title={dataFreshness().map((f) => `${f.label}: ${f.value}`).join('\n')}>{DATA.regulation} · datos ⓘ</span>
      </header>

      <div className="layout">
        <aside className={`sidebar${sidebar ? ' open' : ''}`}>
          <button className="btn primary block" onClick={() => addTeam()}>+ Nuevo equipo</button>
          <ul className="team-list">
            {[...teams].sort((a, b) => b.updatedAt - a.updatedAt).map((t) => (
              <li key={t.id} className={t.id === team.id ? 'active' : ''}>
                <button className="team-item" onClick={() => { setTeamId(t.id); setSlot(0); setTab('team'); setSidebar(false); }}>
                  <span className="team-name">{t.name}</span>
                  <span className="team-icons">{t.members.map((m, i) => m.species ? <PokemonIcon key={i} name={SPECIES[m.species]?.name ?? ''} /> : null)}</span>
                </button>
                <button className="icon-btn del" title="Borrar equipo" onClick={() => deleteTeam(t.id)}>🗑</button>
              </li>
            ))}
          </ul>
        </aside>
        {sidebar && <div className="sidebar-bg" onClick={() => setSidebar(false)} />}

        <main className="main">
          {tab === 'dex' ? (
            <Pokedex onAdd={addFromDex} />
          ) : tab === 'meta' ? (
            <Meta onAddToTeam={addFromDex} onCalc={(s) => { setCalcR(calcStateFor(commonSet(s))); setTab('calc'); }} />
          ) : tab === 'calc' ? (
            <Calculator team={team} left={calcL} right={calcR} onLeft={setCalcL} onRight={setCalcR} />
          ) : tab === 'speed' ? (
            <Speeds team={team} />
          ) : (
            <>
              <div className="team-bar">
                <input className="team-title" value={team.name} onChange={(e) => updateTeam({name: e.target.value})} aria-label="Nombre del equipo" />
                <div className="team-actions">
                  <button className="btn" onClick={() => setDialog('import')}>Importar</button>
                  <button className="btn" onClick={() => setDialog('export')}>Exportar</button>
                  <button className="btn" onClick={duplicateTeam}>Duplicar</button>
                </div>
              </div>

              <div className="slots">
                {team.members.map((m, i) => {
                  const s = m.species ? SPECIES[m.species] : null;
                  return (
                    <button key={i} className={`slot${i === slot ? ' active' : ''}${s ? '' : ' empty'}`} onClick={() => {
                      // Hueco vacío, o pulsar otra vez el ya elegido: abrir el buscador para escribir directamente
                      setOpenSearch(!s || i === slot);
                      setSlot(i);
                    }}>
                      {s ? <><PokemonIcon name={s.name} /><span>{s.nameEs}</span>{megaFor(m) && <small className="mega-tag">M</small>}</> : <span>+ Hueco {i + 1}</span>}
                    </button>
                  );
                })}
              </div>

              <div className="team-grid">
                <div>
                  <div className="card">
                    <SetEditor key={slot} autoOpen={openSearch} onAutoOpen={() => setOpenSearch(false)} set={team.members[slot]} onChange={(s) => updateMember(slot, s)} usedItems={usedItems} />
                    {team.members[slot].species && (
                      <div className="editor-foot">
                        <button className="link-btn" onClick={() => { setCalcL(calcStateFor(structuredClone(team.members[slot]))); setTab('calc'); }}>Abrir en la calculadora</button>
                        <button className="link-btn" onClick={() => setDialog('substitute')}>Buscar sustituto</button>
                        <button className="link-btn danger" onClick={() => updateMember(slot, emptySet())}>Quitar del equipo</button>
                      </div>
                    )}
                  </div>
                  <AdviceCard team={team} checklist={checklist} onApply={(i, set) => { updateMember(i, set); setSlot(i); }}
                    onMore={(i) => { setSlot(i); setDialog('substitute'); }} />
                  <CoverageCard team={team} />
                  <SimilarTeamsCard team={team} onLoad={(name, sets) => addTeam({...newTeam(name), members: [...sets, ...Array.from({length: Math.max(0, 6 - sets.length)}, emptySet)].slice(0, 6)})} />
                  <div className="card">
                    <h3>Notas</h3>
                    <textarea
                      className="notes"
                      value={team.notes}
                      placeholder="Plan de juego, leads, amenazas..."
                      onChange={(e) => updateTeam({notes: e.target.value})}
                    />
                  </div>
                </div>
                <TeamAnalysis team={team} checklist={checklist} onEditChecklist={() => setDialog('checklist')} onSpeeds={() => setTab('speed')} onUpdateTeam={updateTeam} />
              </div>
            </>
          )}
        </main>
      </div>

      {dialog === 'substitute' && team.members[slot].species && (
        <SubstituteDialog team={team} index={slot} onClose={() => setDialog(null)} onApply={(set) => { updateMember(slot, set); setDialog(null); }} />
      )}
      {dialog === 'checklist' && <ChecklistEditor list={checklist} onChange={setChecklist} onClose={() => setDialog(null)} />}
      {dialog === 'export' && <ExportDialog team={team} onClose={() => setDialog(null)} />}
      {dialog === 'import' && (
        <ImportDialog
          onClose={() => setDialog(null)}
          onImport={(members, asNew) => {
            const full = [...members, ...Array.from({length: 6 - members.length}, emptySet)];
            if (asNew) addTeam({...newTeam('Equipo importado'), members: full});
            else { updateTeam({members: full}); setSlot(0); }
            setDialog(null);
          }}
        />
      )}
    </div>
  );
}

function ExportDialog({team, onClose}: {team: Team; onClose: () => void}) {
  const text = exportTeam(team.members);
  const [copied, setCopied] = useState(false);
  return (
    <Modal title="Exportar (formato Showdown)" onClose={onClose}>
      <textarea className="paste" readOnly value={text} onFocus={(e) => e.target.select()} />
      <div className="modal-actions">
        <button className="btn primary" onClick={async () => {
          try { await navigator.clipboard.writeText(text); setCopied(true); } catch { /* sin permiso */ }
        }}>{copied ? 'Copiado ✓' : 'Copiar'}</button>
      </div>
    </Modal>
  );
}

function ImportDialog({onClose, onImport}: {onClose: () => void; onImport: (m: PokemonSet[], asNew: boolean) => void}) {
  const [text, setText] = useState('');
  const result = useMemo(() => (text.trim() ? importTeam(text) : null), [text]);
  return (
    <Modal title="Importar desde Showdown" onClose={onClose}>
      <textarea className="paste" value={text} onChange={(e) => setText(e.target.value)} placeholder="Pega aquí el equipo en formato Showdown (vale con EVs, se convierten a puntos)" autoFocus />
      {result && (
        <div className="import-preview">
          <p>{result.members.length} Pokémon reconocidos{result.members.length > 0 && ': '}
            {result.members.map((m) => SPECIES[m.species!]?.nameEs).join(', ')}</p>
          {result.warnings.length > 0 && <ul className="warnings">{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>}
        </div>
      )}
      <div className="modal-actions">
        <button className="btn" disabled={!result?.members.length} onClick={() => result && onImport(result.members, false)}>Sustituir equipo actual</button>
        <button className="btn primary" disabled={!result?.members.length} onClick={() => result && onImport(result.members, true)}>Crear equipo nuevo</button>
      </div>
    </Modal>
  );
}
