import {Generations, Pokemon} from '@smogon/calc';
import {describe, expect, it} from 'vitest';
import {exportTeam, importTeam} from './showdown';
import {DEFAULT_CHECKLIST, detectCategory, newRule, runChecklist} from './checks';
import {battleForm, calcStats, effectiveness, newTeam} from './team';

const PASTE = `Incineroar @ Sitrus Berry
Ability: Intimidate
EVs: 252 HP / 4 Atk / 252 SpD
Careful Nature
- Fake Out
- Flare Blitz
- Parting Shot
- Knock Off

Garchomp @ Garchompite
Ability: Rough Skin
EVs: 2 HP / 32 Atk / 32 Spe
Jolly Nature
- Earthquake
- Dragon Claw
- Protect
- Rock Slide

Mewtwo @ Leftovers
- Psychic`;

describe('importar / exportar Showdown', () => {
  const {members, warnings} = importTeam(PASTE);

  it('reconoce los Pokémon legales y descarta los ilegales', () => {
    expect(members.map((m) => m.species)).toEqual(['incineroar', 'garchomp']);
    expect(warnings.some((w) => w.includes('Mewtwo'))).toBe(true);
  });

  it('convierte EVs a puntos de Champions (252 → 32, 4 → 1)', () => {
    expect(members[0].sp).toEqual({hp: 32, atk: 1, def: 0, spa: 0, spd: 32, spe: 0});
  });

  it('respeta los puntos que ya vienen en formato Champions', () => {
    expect(members[1].sp).toEqual({hp: 2, atk: 32, def: 0, spa: 0, spd: 0, spe: 32});
    expect(members[1].item).toBe('garchompite');
  });

  it('exporta y vuelve a importar igual', () => {
    const again = importTeam(exportTeam(members)).members;
    expect(again).toEqual(members);
  });
});

describe('stats de Champions', () => {
  const gen = Generations.get(0);
  const {members} = importTeam(PASTE);
  for (const set of members) {
    for (const mega of [false, true]) {
      const bf = battleForm(set, mega)!;
      it(`${bf.form.name} coincide con @smogon/calc`, () => {
        const nature = set.nature[0].toUpperCase() + set.nature.slice(1);
        const ref = new Pokemon(gen, bf.form.name, {nature, evs: set.sp});
        expect(calcStats(bf.form, set)).toEqual(ref.stats);
      });
    }
  }
});

describe('debilidades', () => {
  it('tabla de tipos y habilidades', () => {
    expect(effectiveness('Ice', ['Dragon', 'Ground'], null)).toBe(4);
    expect(effectiveness('Ground', ['Steel'], 'levitate')).toBe(0);
    expect(effectiveness('Fire', ['Grass'], 'thickfat')).toBe(1);
    expect(effectiveness('Water', ['Fire', 'Rock'], 'solidrock')).toBe(3);
  });
});

describe('resumen del equipo', () => {
  it('detecta Sorpresa, Intimidación y objetos repetidos', () => {
    const t = newTeam();
    const {members} = importTeam(PASTE);
    t.members = [members[0], members[1], {...members[0], species: 'garchomp', item: 'sitrusberry'}, ...t.members.slice(3)];
    const checks = Object.fromEntries(runChecklist(t, DEFAULT_CHECKLIST).map((c) => [c.label, c.ok]));
    expect(checks['Sorpresa']).toBe(true);
    expect(checks['Intimidación']).toBe(true);
    expect(checks['Objetos sin repetir']).toBe(false);
  });

  it('admite comprobaciones propias y ocultar las integradas', () => {
    const t = newTeam();
    t.members = [...importTeam(PASTE).members, ...t.members.slice(2)];
    const protect = {...newRule(), label: 'Protección', moves: ['protect'], required: true};
    const wideGuard = {...newRule(), label: 'Vasta Guardia', moves: ['wideguard'], required: true};
    const res = runChecklist(t, {rules: [protect, wideGuard], hiddenBuiltins: ['megas', 'items', 'weather', 'complete']});
    expect(res.filter((c) => !c.auto).map((c) => [c.label, c.ok])).toEqual([['Protección', true], ['Vasta Guardia', false]]);
  });
});

describe('datos de Champions', () => {
  it('todas las megas tienen su megapiedra en la lista de objetos', async () => {
    const {SPECIES, ITEMS} = await import('./data');
    const missing = Object.values(SPECIES).flatMap((s) => s.megas).filter((m) => !ITEMS[m.item]).map((m) => m.name);
    expect(missing).toEqual([]);
  });
});

describe('categorías automáticas', () => {
  it('detecta la categoría por el nombre', () => {
    expect(detectCategory('Prioridad')).toBe('priority');
    expect(detectCategory('Protección')).toBe('protect');
    expect(detectCategory('Ataques en área')).toBe('spread');
    expect(detectCategory('Mi plan raro')).toBe(null);
  });

  it('Golpe Bajo cuenta como prioridad sin añadirlo a mano', () => {
    const {members} = importTeam(`Kingambit @ Black Glasses
Ability: Supreme Overlord
- Sucker Punch
- Kowtow Cleave
- Iron Head
- Protect`);
    const t = newTeam();
    t.members = [members[0], ...t.members.slice(1)];
    const rule = {...newRule(), label: 'Prioridad', auto: detectCategory('Prioridad')};
    const [res] = runChecklist(t, {rules: [rule], hiddenBuiltins: ['megas', 'items', 'weather', 'complete']});
    expect(res.ok).toBe(true);
    expect(res.detail).toContain('Golpe Bajo');
  });
});

describe('sugerencias', () => {
  it('propone Pokémon que resisten la debilidad compartida', async () => {
    const {suggest, sharedWeaknesses} = await import('./suggest');
    const {members} = importTeam(`Garchomp
Ability: Rough Skin
- Earthquake

Salamence
Ability: Intimidate
- Dragon Claw

Dragonite
Ability: Multiscale
- Extreme Speed`);
    const t = newTeam();
    t.members = [...members, ...t.members.slice(3)];
    expect(sharedWeaknesses(t)).toContain('Ice');
    const s = suggest(t);
    expect(s.length).toBeGreaterThan(0);
    expect(s[0].reasons.some((r) => r.kind === 'defensa' && r.text.includes('Hielo'))).toBe(true);
  });
});

describe('roles y combos', () => {
  it('detecta roles por el set', async () => {
    const {rolesOf} = await import('./roles');
    const {members} = importTeam(PASTE);
    expect(rolesOf(members[0])).toEqual(expect.arrayContaining(['fakeout', 'intimidate', 'pivot']));
  });

  it('sugiere atacantes de lluvia si el equipo pone lluvia', async () => {
    const {suggest} = await import('./suggest');
    const {members} = importTeam(`Pelipper
Ability: Drizzle
- Hurricane
- Tailwind
- Protect
- Weather Ball`);
    const t = newTeam();
    t.members = [members[0], ...t.members.slice(1)];
    const s = suggest(t, 40);
    const rain = s.filter((x) => x.reasons.some((r) => r.kind === 'combo' && r.text.includes('lluvia')));
    expect(rain.length).toBeGreaterThan(0);
  });
});

describe('estilos de equipo', () => {
  it('los roles que faltan dependen del estilo', async () => {
    const {teamRoles} = await import('./suggest');
    const t = newTeam();
    t.members = [...importTeam(PASTE).members, ...t.members.slice(2)];
    const balance = teamRoles(t).missing;
    const tr = teamRoles({...t, style: 'trickroom'}).missing;
    expect(tr).toContain('trickroom');
    expect(balance).not.toContain('trickroom');
    expect(teamRoles({...t, roleTarget: ['fakeout']}).missing).toEqual([]);
  });

  it('marca los Pokémon nuevos de la regulación', async () => {
    const {NEW_IN_REG} = await import('./data');
    expect(NEW_IN_REG.has('regieleki')).toBe(true);
    expect(NEW_IN_REG.has('heatran')).toBe(true);
    expect(NEW_IN_REG.has('incineroar')).toBe(false);
  });
});

describe('cambios sugeridos', () => {
  it('propone meter Pokémon en el hueco libre y explica por qué', async () => {
    const {teamAdvice, offensiveCoverage} = await import('./advice');
    const t = newTeam();
    t.members = [...importTeam(PASTE).members, ...t.members.slice(2)];
    const advice = teamAdvice(t, DEFAULT_CHECKLIST);
    expect(advice.length).toBeGreaterThan(0);
    expect(advice[0].kind).toBe('add');
    expect(advice[0].slot).toBe(2);
    expect(advice[0].headline.length).toBeGreaterThan(0);
    const cov = Object.fromEntries(offensiveCoverage(t).map((c) => [c.type, c.best]));
    expect(cov.Grass).toBe(2); // Envite Ígneo
  });
});

describe('equipos de torneo', () => {
  it('detecta arquetipos con reglas objetivas', async () => {
    const {archetypeOf} = await import('./teams');
    const tr = importTeam(`Farigiraf
Ability: Armor Tail
- Trick Room

Torkoal
Ability: Drought
- Eruption`).members;
    expect(archetypeOf(tr)).toBe('trickroom');
    const sun = importTeam(`Charizard @ Charizardite Y
Ability: Blaze
- Heat Wave`).members;
    expect(archetypeOf(sun)).toBe('weather'); // Sequía de la mega
    const tw = importTeam(`Whimsicott
Ability: Prankster
- Tailwind`).members;
    expect(archetypeOf(tw)).toBe('tailwind');
  });

  it('los roles de cada estilo salen de los equipos de torneo', async () => {
    const {styleStats, TOUR_TEAMS} = await import('./teams');
    if (TOUR_TEAMS.length < 50) return; // sin datos descargados
    const tr = styleStats().find((s) => s.id === 'trickroom')!;
    expect(tr.roles).toContain('trickroom');
    expect(tr.counts.slow).toBeGreaterThanOrEqual(2);
  });
});

describe('resumen automático', () => {
  it('añade prioridad y pantallas solo si alguien las tiene, sin duplicar', () => {
    const {members} = importTeam(`Kingambit
Ability: Supreme Overlord
- Sucker Punch

Ninetales-Alola
Ability: Snow Warning
- Aurora Veil`);
    const t = newTeam();
    t.members = [...members, ...t.members.slice(2)];
    const res = runChecklist(t, DEFAULT_CHECKLIST);
    const labels = res.filter((c) => c.auto).map((c) => c.label);
    expect(labels).toContain('Prioridad');
    expect(labels).toContain('Pantallas');
    expect(labels).not.toContain('Curación');
    // Si ya hay una comprobación propia de prioridad, no se repite
    const withRule = runChecklist(t, {...DEFAULT_CHECKLIST, rules: [...DEFAULT_CHECKLIST.rules, {...newRule(), label: 'Priodidad', auto: detectCategory('Priodidad')}]});
    expect(withRule.filter((c) => c.auto && c.label === 'Prioridad')).toHaveLength(0);
  });
});

describe('sustituciones', () => {
  const MARCOS = `Heatran @ Heatranite
Ability: Flash Fire
- Heat Wave
- Earth Power
- Protect
- Flash Cannon

Latias @ Latiasite
Ability: Levitate
- Draco Meteor
- Tailwind
- Protect
- Psychic

Rillaboom @ Miracle Seed
Ability: Grassy Surge
- Fake Out
- Grassy Glide
- Wood Hammer
- U-turn

Palafin @ Mystic Water
Ability: Zero to Hero
- Jet Punch
- Wave Crash
- Close Combat
- Protect

Terrakion @ Life Orb
Ability: Justified
- Rock Slide
- Close Combat
- Protect
- Stone Edge

Maushold-Four @ Wide Lens
Ability: Friend Guard
- Follow Me
- Population Bomb
- Protect
- Helping Hand`;

  it('sabe qué aporta cada miembro', async () => {
    const {memberJobs} = await import('./replace');
    const t = newTeam();
    t.members = importTeam(MARCOS).members;
    expect(memberJobs(t, 5).map((j) => j.key)).toContain('rol:redirect'); // Maushold: Señuelo
    expect(memberJobs(t, 2).map((j) => j.key)).toContain('rol:fakeout'); // Rillaboom: Sorpresa
  });

  it('los sustitutos hacen un trabajo parecido y mejoran algo', async () => {
    const {substitutesFor} = await import('./replace');
    const t = newTeam();
    t.members = importTeam(MARCOS).members;
    const subs = substitutesFor(t, 5);
    expect(subs.length).toBeGreaterThan(0);
    for (const s of subs) {
      expect(s.coverage).toBeGreaterThanOrEqual(0.5);
      expect(s.species.id).not.toBe('maushold');
    }
  });

  it('Palafin cuenta como atacante físico (forma Heroica)', async () => {
    const {rolesOf} = await import('./roles');
    const [palafin] = importTeam(`Palafin
Ability: Zero to Hero
- Jet Punch
- Wave Crash`).members;
    expect(rolesOf(palafin)).toContain('physical');
  });
});

describe('estadísticas de torneo', () => {
  it('se calculan a partir de los equipos top de la regulación actual', async () => {
    const {tournamentUsage} = await import('./tourUsage');
    const {CURRENT_TEAMS} = await import('./teams');
    if (CURRENT_TEAMS.length < 10) return; // sin datos descargados
    const u = tournamentUsage();
    expect(u.battles).toBe(CURRENT_TEAMS.length);
    const first = u.pokemon[0];
    // El % de uso es el % de equipos que lo llevan
    const real = CURRENT_TEAMS.filter((t) => t.m.some((m) => m.s === first.id)).length;
    expect(first.usage).toBeCloseTo((real / CURRENT_TEAMS.length) * 100, 0);
    expect(first.moves.length).toBeGreaterThan(0);
  });
});
