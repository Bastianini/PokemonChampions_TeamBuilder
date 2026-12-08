import {Dex} from '@pkmn/dex';
import {describe, expect, it} from 'vitest';
import {SPECIES} from './data';

describe('movimientos de Champions', () => {
  it('ningún Pokémon tiene movimientos fuera de su lista oficial de Champions', async () => {
    // @ts-expect-error: el paquete no expone bien sus tipos
    const mod = await import('@pkmn/mods/champions');
    const dex = Dex.mod('champions' as never, mod as never);
    const wrong: string[] = [];
    for (const s of Object.values(SPECIES)) {
      // Su lista o, si no tiene, la de su forma base
      let sp = dex.species.get(s.id);
      let ls = (await dex.learnsets.get(sp.id))?.learnset;
      for (let i = 0; !ls && i < 3; i++) {
        sp = dex.species.get(sp.changesFrom || sp.baseSpecies);
        ls = (await dex.learnsets.get(sp.id))?.learnset;
      }
      const extra = s.moves.filter((m) => !ls || !(m in ls));
      if (extra.length) wrong.push(`${s.name}: ${extra.join(', ')}`);
    }
    expect(wrong).toEqual([]);
  });

  it('ejemplos: Charizard aprende Avalancha pero no Puño Dinámico', () => {
    expect(SPECIES.charizard.moves).toContain('rockslide');
    expect(SPECIES.charizard.moves).not.toContain('dynamicpunch');
  });
});
