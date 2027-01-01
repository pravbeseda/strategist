import { inject, Injectable } from '@angular/core';
import { ALLIANCE, dowryOf, likingOf } from '@strategist/core';
import type { CountryId } from '@strategist/core';

import { GameStore } from './game';
import { Preferences } from './preferences';
import { signed } from './signed';
import { WorldStore } from './world';

/** The petition of a country to join the player. */
export interface PetitionTold {
  readonly agreed: boolean;
  /** Whether it brings a war the player is not in. */
  readonly brings: 'war' | 'peace';
  /**
   * For the words of it, as the language writes them: the name of the country, what it brings, the
   * enemies the player would be at war with by it, how its people like the player, and what silence
   * takes from the relations.
   */
  readonly params: Readonly<
    Record<
      'country' | 'regions' | 'people' | 'soldiers' | 'coins' | 'enemies' | 'liking' | 'unanswered',
      string
    >
  >;
}

/** Tells the petitions that wait for the player. */
@Injectable({ providedIn: 'root' })
export class Petitions {
  private readonly game = inject(GameStore);
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);

  /** The petition of `country`; `undefined` without one. */
  of(country: CountryId): PetitionTold | undefined {
    const state = this.game.state();
    const petition = state?.petitions.find((other) => other.country === country);
    if (!state || !petition) return undefined;
    const language = this.preferences.language();
    const name = (id: CountryId) =>
      this.world.loaded()?.world.countries.get(id)?.names[language] ?? id;
    const whole = new Intl.NumberFormat(language, { maximumFractionDigits: 0 });
    const short = new Intl.NumberFormat(language, {
      notation: 'compact',
      maximumSignificantDigits: 2,
    });
    const { regions, people, soldiers, coins, enemies } = dowryOf(state, country, state.country);
    return {
      agreed: petition.agreed,
      brings: enemies.length > 0 ? 'war' : 'peace',
      params: {
        country: name(country),
        regions: whole.format(regions.length),
        people: short.format(people),
        soldiers: short.format(soldiers),
        coins: short.format(coins),
        enemies: enemies.map(name).join(', '),
        liking: signed(Math.round(likingOf(state, country, state.country)), language),
        unanswered: whole.format(ALLIANCE.unanswered),
      },
    };
  }
}
