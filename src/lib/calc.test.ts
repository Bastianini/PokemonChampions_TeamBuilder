import {Field, Generations, Move, Pokemon, calculate} from '@smogon/calc';
import {describe, expect, it} from 'vitest';
import {SPECIES} from './data';
import {DEFAULT_FIELD, runCalc, type CalcSide} from './calc';
import {emptySP, setForSpecies, type PokemonSet} from './team';

function side(id: string, patch: Partial<PokemonSet>, mega = false): CalcSide {
  const s = SPECIES[id];
  const set = {...setForSpecies(s), sp: emptySP(), ...patch};
  const form = mega ? s.megas.find((m) => m.item === set.item)! : s;
  return {set, form, ability: mega ? form.abilities[0] : set.ability, boosts: {}, status: '', hpPct: 100};
}

const rilla = (item: string | null) => side('rillaboom', {item, ability: 'grassysurge', nature: 'adamant', sp: {...emptySP(), hp: 32, atk: 32}});
const incin = side('incineroar', {ability: 'intimidate', nature: 'careful', sp: {...emptySP(), hp: 32, spd: 32}});

describe('calculadora', () => {
  it('daño normal coincide con @smogon/calc', () => {
    const r = runCalc(rilla(null), incin, 'woodhammer', {...DEFAULT_FIELD, terrain: 'Grassy'});
    expect([r.min, r.max]).toEqual([78, 92]);
  });

  it('Cinta Elección se aplica (comparado con el motor de Escarlata/Púrpura)', () => {
    const g9 = Generations.get(9);
    const ev = (sp: Record<string, number>) => Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, v > 0 ? v * 8 - 4 : 0]));
    const ref = calculate(g9,
      new Pokemon(g9, 'Rillaboom', {item: 'Choice Band', ability: 'Grassy Surge', nature: 'Adamant', level: 50, evs: ev({hp: 32, atk: 32})}),
      new Pokemon(g9, 'Incineroar', {ability: 'Intimidate', nature: 'Careful', level: 50, evs: ev({hp: 32, spd: 32})}),
      new Move(g9, 'Wood Hammer'), new Field({gameType: 'Doubles', terrain: 'Grassy'})).range();
    const r = runCalc(rilla('choiceband'), incin, 'woodhammer', {...DEFAULT_FIELD, terrain: 'Grassy'});
    expect(Math.abs(r.min - ref[0])).toBeLessThanOrEqual(1);
    expect(Math.abs(r.max - ref[1])).toBeLessThanOrEqual(1);
  });

  it('funciona con Pokémon que la librería aún no tiene (Mega Heatran)', () => {
    const ht = side('heatran', {item: 'heatranite', nature: 'modest', sp: {...emptySP(), hp: 32, spa: 32}}, true);
    const r = runCalc(ht, rilla(null), 'heatwave', DEFAULT_FIELD);
    expect(r.error).toBeUndefined();
    expect(r.max).toBeGreaterThan(0);
    expect(r.ko).not.toBe('');
  });

  it('los ataques en área hacen menos en dobles que a un solo objetivo', () => {
    const chomp = side('garchomp', {item: 'garchompite', nature: 'jolly', sp: {...emptySP(), atk: 32, spe: 32}}, true);
    const spread = runCalc(chomp, incin, 'earthquake', DEFAULT_FIELD);
    const single = runCalc(chomp, incin, 'earthquake', {...DEFAULT_FIELD, singleTarget: true});
    expect(spread.max).toBeLessThan(single.max);
    expect(Math.abs(spread.max / single.max - 0.75)).toBeLessThan(0.02);
  });

  it('Intimidación (-1 Atq) reduce el daño', () => {
    const a = rilla(null);
    const normal = runCalc(a, incin, 'woodhammer', DEFAULT_FIELD);
    const intim = runCalc({...a, boosts: {atk: -1}}, incin, 'woodhammer', DEFAULT_FIELD);
    expect(intim.max).toBeLessThan(normal.max);
  });
});
