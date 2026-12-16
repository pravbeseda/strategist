import { Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  attackerStrength,
  defenderStrength,
  enemies,
  fortLevel,
  freeTreasury,
  knownGarrison,
  nationShares,
  nextFort,
  orderedOut,
  ordersAgainst,
  orderTargets,
  rebelsFor,
  REBELLION_CHANCE,
  recruitable,
  relationsBetween,
  relationsLevel,
  turnsToPeace,
  uprising,
  withRecruits,
} from '@strategist/core';
import type { CountryId, Defence, GameState, RegionId, World } from '@strategist/core';

import { ConfirmDialog } from './confirm-dialog';
import { CountryFlag } from './country-flag';
import { GameStore } from './game';
import { MoveStore } from './move';
import { Preferences } from './preferences';
import { RecruitStore } from './recruit';
import { SelectionStore } from './selection';
import { signed } from './signed';
import { WorldStore } from './world';

/**
 * The selected region and its country, in the player's language, with the turns to peace when at
 * war with the player, and at 0 the `Make peace` that asks to end the war; for a foreign country,
 * its relations with the player, in a word and the number, and its wars with other countries; for
 * any country, its reputation once it is not clean and its soldiers' strength by it; for any region
 * in a game, its nations, its fort and a defender's strength, with its factors where motivation
 * adds one, and the partisans that rise there each turn and the turns they still rise for, or the
 * chance that its people rebel; for a region of the player's, its orders, recruitment and fort
 * ordered, the next fort level with its price and the strength a defender would have behind it, the
 * `Move` that gives another order, the `Recruit` that sets the recruitment and the `Fortify` that
 * orders the next level, disabled while the free treasury does not pay for it. Hidden while no
 * region is selected.
 */
@Component({
  selector: 'app-region-panel',
  imports: [ConfirmDialog, CountryFlag, TranslocoPipe],
  template: `
    @if (details(); as details) {
      <div class="card">
        <div class="head">
          <p class="region">{{ details.region }}</p>
          <button
            type="button"
            class="close"
            [attr.aria-label]="'panel.close' | transloco"
            (click)="close()"
          >
            ✕
          </button>
        </div>
        <p class="country">
          <app-country-flag class="flag" [country]="details.owner" />{{ details.country }}
          @if (details.turnsToPeace !== undefined) {
            <span class="war">{{ 'panel.atWar' | transloco }}</span>
          }
        </p>
        @if (details.turnsToPeace; as turns) {
          <p class="peace">{{ 'panel.turnsToPeace' | transloco: { turns } }}</p>
        }
        @if (details.relations; as relations) {
          <p class="relations">
            {{
              'panel.relations'
                | transloco: { level: relations.level | transloco, value: relations.value }
            }}
          </p>
        }
        @if (details.reputation; as reputation) {
          <p class="reputation">{{ 'panel.reputation' | transloco: reputation }}</p>
        }
        @if (details.wars; as countries) {
          <p class="wars">{{ 'panel.wars' | transloco: { countries } }}</p>
        }
        @if (details.population; as people) {
          <p class="population">{{ 'panel.population' | transloco: { people } }}</p>
        }
        @if (details.nations; as nations) {
          <p class="nations">
            {{ 'panel.nations' | transloco }}
            @for (nation of nations; track $index) {
              @if (!$first) {
                ·
              }
              {{ nation.name ?? ('panel.otherNations' | transloco) }} {{ nation.share }}
            }
          </p>
        }
        @if (details.army; as army) {
          <p class="army">{{ army.key | transloco: army.params }}</p>
        }
        @if (details.fort; as fort) {
          <p class="fort">{{ fort.key | transloco: fort.params }}</p>
        }
        @if (details.strength; as strength) {
          <p class="strength">
            {{ 'panel.strength' | transloco: { strength: strength.total } }}
            @for (factor of strength.factors; track factor.key) {
              · {{ factor.key | transloco: factor.params }}
            }
          </p>
        }
        @if (details.partisans; as partisans) {
          <p class="partisans">{{ 'panel.partisans' | transloco: partisans }}</p>
        }
        @if (details.rebels; as rebels) {
          <p class="rebels">{{ rebels.key | transloco: rebels.params }}</p>
        }
        @if (details.orderedOut; as soldiers) {
          <p class="ordered-out">{{ 'panel.orderedOut' | transloco: { soldiers } }}</p>
        }
        @for (order of details.orders; track order.to) {
          <p class="order">
            {{
              'panel.order'
                | transloco
                  : { position: order.position, region: order.target, soldiers: order.soldiers }
            }}
            <button
              type="button"
              class="call-back"
              [attr.aria-label]="'panel.cancelOrder' | transloco: { region: order.target }"
              (click)="game.cancelOrder(details.id, order.to)"
            >
              ✕
            </button>
          </p>
        }
        @if (details.recruiting; as soldiers) {
          <p class="recruiting">
            {{ 'panel.recruiting' | transloco: { soldiers } }}
            <button
              type="button"
              class="call-back"
              [attr.aria-label]="'panel.cancelRecruitment' | transloco"
              (click)="game.recruit(details.id, 0)"
            >
              ✕
            </button>
          </p>
        }
        @if (details.fortifying; as level) {
          <p class="fortifying">
            {{ 'panel.fortifying' | transloco: { level } }}
            <button
              type="button"
              class="call-back"
              [attr.aria-label]="'panel.cancelFortify' | transloco"
              (click)="game.cancelFortify(details.id)"
            >
              ✕
            </button>
          </p>
        }
        @if (details.nextFort; as next) {
          <p class="next-fort">{{ 'panel.nextFort' | transloco: next }}</p>
        }
        @if (details.moving) {
          <p class="hint">{{ 'move.hint' | transloco }}</p>
          <button type="button" class="action" (click)="move.cancel()">
            {{ 'move.cancel' | transloco }}
          </button>
        } @else if (details.canMove || details.canRecruit || details.nextFort) {
          <div class="actions">
            @if (details.canMove) {
              <button type="button" class="action move" (click)="move.start(details.id)">
                {{ 'panel.move' | transloco }}
              </button>
            }
            @if (details.canRecruit) {
              <button type="button" class="action" (click)="recruiting.start(details.id)">
                {{ 'panel.recruit' | transloco }}
              </button>
            }
            @if (details.nextFort; as next) {
              <button
                type="button"
                class="action fortify"
                [disabled]="!next.affordable"
                (click)="game.fortify(details.id)"
              >
                {{ 'panel.fortify' | transloco }}
              </button>
            }
          </div>
        }
        @if (details.turnsToPeace === 0) {
          <button type="button" class="action make-peace" (click)="peace.open()">
            {{ 'panel.makePeace' | transloco }}
          </button>
          <app-confirm-dialog
            #peace
            [title]="'peace.title' | transloco: { country: details.country }"
            [message]="
              (details.cancelsOrders ? 'peace.textCancellingOrders' : 'peace.text') | transloco
            "
            [confirmLabel]="'peace.confirm' | transloco"
            [cancelLabel]="'peace.cancel' | transloco"
            (confirmed)="game.makePeace(details.owner)"
          />
        }
      </div>
    }
  `,
  styleUrl: './card.css',
  styles: `
    :host {
      display: block;
    }
    :host([hidden]) {
      display: none;
    }
    p {
      margin: 0;
    }
    .head {
      justify-content: space-between;
    }
    .region {
      font-weight: 600;
      font-size: 17px;
    }
    .country {
      margin-top: 2px;
      color: var(--muted);
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .war {
      padding: 0 6px;
      border-radius: 4px;
      background: var(--war);
      color: var(--on-war);
      font-size: 12px;
      font-weight: 600;
    }
    .flag {
      width: 16px;
      height: 16px;
    }
    .peace,
    .relations,
    .reputation,
    .wars,
    .population,
    .army,
    .ordered-out,
    .order,
    .recruiting,
    .fort,
    .strength,
    .partisans,
    .rebels,
    .fortifying,
    .next-fort {
      margin-top: 2px;
      font-variant-numeric: tabular-nums;
    }
    .next-fort {
      color: var(--muted);
    }
    .order,
    .recruiting,
    .fortifying {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      column-gap: 8px;
    }
    button {
      border-radius: 8px;
      border: 1px solid var(--border);
      background: transparent;
      color: var(--text);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .call-back {
      min-width: 32px;
      min-height: 32px;
      line-height: 1;
    }
    .action {
      margin-top: 8px;
      min-height: 40px;
      padding: 0 14px;
    }
    .move,
    .make-peace {
      border-color: transparent;
      background: var(--accent);
      color: var(--on-accent);
    }
    button:disabled {
      opacity: 0.5;
      cursor: default;
    }
    button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    .hint {
      color: var(--muted);
    }
  `,
  host: {
    'aria-live': 'polite',
    '[hidden]': '!details()',
    '(document:keydown.escape)': 'move.cancel()',
  },
})
export class RegionPanel {
  private readonly world = inject(WorldStore);
  private readonly selection = inject(SelectionStore);
  private readonly preferences = inject(Preferences);
  protected readonly game = inject(GameStore);
  protected readonly move = inject(MoveStore);
  protected readonly recruiting = inject(RecruitStore);

  protected readonly details = computed(() => {
    const loaded = this.world.loaded();
    const id = this.selection.selected();
    if (!loaded || id === undefined) return undefined;
    const region = loaded.world.regions.get(id);
    const owner = this.game.ownership()?.get(id);
    const country = owner === undefined ? undefined : loaded.world.countries.get(owner);
    if (!region || !country) return undefined;
    const language = this.preferences.language();
    const grouped = (count: number | undefined) =>
      count === undefined ? undefined : new Intl.NumberFormat(language).format(Math.round(count));
    const decimal = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
    const percent = new Intl.NumberFormat(language, { style: 'percent' });
    const nation = (of: CountryId) => loaded.world.countries.get(of)?.nation[language] ?? of;
    const state = this.game.state();
    const ordered = state ? orderedOut(state, id) : 0;
    const foreign = state !== undefined && country.id !== state.country;
    const wars = foreign
      ? enemies(state, country.id)
          .filter((enemy) => enemy !== state.country)
          .map((enemy) => loaded.world.countries.get(enemy)?.names[language] ?? enemy)
      : [];
    const reputation = state?.countries[country.id]?.reputation;
    return {
      id,
      region: region.names[language],
      country: country.names[language],
      owner: country.id,
      turnsToPeace: state && turnsToPeace(state, country.id),
      relations: foreign
        ? relationsLine(relationsBetween(state, state.country, country.id), language)
        : undefined,
      reputation:
        state && reputation
          ? {
              value: signed(reputation, language),
              strength: decimal.format(attackerStrength(state, country.id)),
            }
          : undefined,
      wars: wars.length > 0 ? wars.join(', ') : undefined,
      cancelsOrders: state !== undefined && ordersAgainst(state, country.id).length > 0,
      population: grouped(state?.population[id]),
      nations: state && nationsLine(nationShares(state, id), nation, percent),
      army: state && armyLine(knownGarrison(state, id), grouped),
      orderedOut: ordered > 0 ? grouped(ordered) : undefined,
      // Numbered by their place in the whole queue, which is the order they run in.
      orders: (state?.orders ?? []).flatMap(({ from, to, size }, index) =>
        from === id
          ? [
              {
                to,
                position: index + 1,
                target: loaded.world.regions.get(to)?.names[language] ?? to,
                soldiers: grouped(size),
              },
            ]
          : [],
      ),
      canMove: state !== undefined && orderTargets(state, loaded.world, id).length > 0,
      moving: this.move.from() === id,
      recruiting: grouped(state?.recruits[id]),
      canRecruit: state !== undefined && recruitable(state, id) > 0,
      fort: state && fortLine(fortLevel(state, id)),
      strength: state && strengthLine(defenderStrength(state, id), fortLevel(state, id), decimal),
      partisans: state && partisansLine(state, id, grouped),
      rebels: state && rebelsLine(state, loaded.world, id, nation, percent),
      fortifying: state?.fortifying.includes(id) ? fortLevel(state, id) + 1 : undefined,
      nextFort: state && nextFortLine(state, id, grouped, decimal),
    };
  });

  /** Ends a move in the making too: its hint and `Cancel` go with the panel. */
  protected close(): void {
    this.move.cancel();
    this.selection.clear();
  }
}

/** The most nations the panel names; the rest share one entry. */
const NAMED_NATIONS = 3;

/**
 * The panel's line for the nations of a region, largest first: the first `NAMED_NATIONS` by name,
 * and the rest as one share without a name.
 */
export function nationsLine(
  shares: readonly { readonly nation: CountryId; readonly share: number }[],
  name: (nation: CountryId) => string,
  percent: Intl.NumberFormat,
): { readonly name?: string; readonly share: string }[] {
  const named = shares
    .slice(0, NAMED_NATIONS)
    .map(({ nation, share }) => ({ name: name(nation), share: percent.format(share) }));
  const rest = shares.slice(NAMED_NATIONS).reduce((sum, { share }) => sum + share, 0);
  return rest > 0 ? [...named, { share: percent.format(rest) }] : named;
}

/** The panel's line for a fort: its level, if any. */
function fortLine(level: number): { key: string; params: Record<string, unknown> } {
  return level > 0 ? { key: 'panel.fort', params: { level } } : { key: 'panel.noFort', params: {} };
}

/**
 * The panel's line for a defender's strength: the total, and its factors other than 1 with the
 * fort's among them, or none while motivation adds no factor.
 */
function strengthLine(
  defence: Defence,
  level: number,
  decimal: Intl.NumberFormat,
): { total: string; factors: { key: string; params: Record<string, string> }[] } {
  const motivation = [
    { key: 'panel.homeFactor', value: defence.home },
    { key: 'panel.reputationFactor', value: defence.reputation },
  ].filter(({ value }) => value !== 1);
  const fort = {
    key: level > 0 ? 'panel.fortFactor' : 'panel.noFortFactor',
    value: defence.fort,
  };
  return {
    total: decimal.format(defence.total),
    factors: (motivation.length > 0 ? [fort, ...motivation] : []).map(({ key, value }) => ({
      key,
      params: { value: decimal.format(value) },
    })),
  };
}

/**
 * The next fort level of the player's `region`, with its price and the strength of a defender
 * behind it as the language writes them, and whether the free treasury pays for it; none where
 * `nextFort` gives none.
 */
function nextFortLine(
  state: GameState,
  region: RegionId,
  grouped: (count: number) => string | undefined,
  decimal: Intl.NumberFormat,
): { level: number; price: string | undefined; strength: string; affordable: boolean } | undefined {
  const next = nextFort(state, region);
  return (
    next && {
      level: next.level,
      price: grouped(next.price),
      strength: decimal.format(defenderStrength(state, region, next.level).total),
      affordable: next.price <= freeTreasury(state),
    }
  );
}

/**
 * The panel's line for the partisans of `region`: how many rise as the turn ends, the player's
 * recruitment there counted, and for how many turns.
 */
function partisansLine(
  state: GameState,
  region: RegionId,
  grouped: (count: number) => string | undefined,
): { partisans: string | undefined; turns: number } | undefined {
  // The player's recruits leave the people before the partisans rise.
  const rising = uprising(withRecruits(state, state.recruits), region);
  return rising && { partisans: grouped(rising.partisans), turns: rising.turns };
}

/** The panel's line for a region that may rebel: for the player or for which nation's country. */
function rebelsLine(
  state: GameState,
  world: World,
  region: RegionId,
  name: (nation: CountryId) => string,
  percent: Intl.NumberFormat,
): { key: string; params: Record<string, string> } | undefined {
  const country = rebelsFor(state, world, region);
  if (country === undefined) return undefined;
  const chance = percent.format(REBELLION_CHANCE);
  return country === state.country
    ? { key: 'panel.mayRebelForUs', params: { chance } }
    : { key: 'panel.mayRebel', params: { nation: name(country), chance } };
}

/** The panel's line for relations: the key of their word, and the number with its sign. */
function relationsLine(relations: number, language: string): { level: string; value: string } {
  return { level: `relations.${relationsLevel(relations)}`, value: signed(relations, language) };
}

/**
 * The panel's line for a garrison: the player's own or one their spies see, a sighting with its
 * turn, or unknown.
 */
function armyLine(
  known: ReturnType<typeof knownGarrison>,
  grouped: (count: number) => string | undefined,
): { key: string; params: Record<string, unknown> } {
  if (!known) return { key: 'panel.armyUnknown', params: {} };
  const soldiers = grouped(known.soldiers);
  return known.turn === undefined
    ? { key: 'panel.army', params: { soldiers } }
    : { key: 'panel.armySeen', params: { soldiers, turn: known.turn } };
}
