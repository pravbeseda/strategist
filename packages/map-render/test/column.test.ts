import { describe, expect, it } from 'vitest';

import { battleColumn } from '../src/column.ts';
import type { MarkerSide } from '../src/theme.ts';

const army = (side: MarkerSide, name: string = side) => ({ side, name });

describe('battleColumn', () => {
  it("puts the player's garrison above those who attack it", () => {
    const own = army('own');
    const enemies = [army('enemy', 'one'), army('enemy', 'two')];

    expect(battleColumn(own, enemies)).toEqual({ above: [own], below: enemies });
  });

  it('puts an enemy who holds the region below the armies that attack it', () => {
    const holder = army('enemy');
    const others = [army('ordered'), army('other')];

    expect(battleColumn(holder, others)).toEqual({ above: others, below: [holder] });
  });

  it('puts an enemy below a neutral country that attacks it, where the player only looks on', () => {
    const holder = army('enemy');
    const attacker = army('other');

    expect(battleColumn(holder, [attacker])).toEqual({ above: [attacker], below: [holder] });
  });

  it('puts the holder above where none of the armies is an enemy, or all are', () => {
    const holder = army('other', 'holder');
    const attacker = army('other', 'attacker');
    const foes = [army('enemy', 'holder'), army('enemy', 'attacker')] as const;

    expect(battleColumn(holder, [attacker])).toEqual({ above: [holder], below: [attacker] });
    expect(battleColumn(foes[0], [foes[1]])).toEqual({ above: [foes[0]], below: [foes[1]] });
  });

  it('has nobody above for a garrison nobody has seen', () => {
    expect(battleColumn(undefined, [])).toEqual({ above: [], below: [] });
  });
});
