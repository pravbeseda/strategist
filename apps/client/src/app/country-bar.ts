import {
  Component,
  ElementRef,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ANNUAL_GROWTH,
  ARMY,
  borderRegions,
  budget,
  countryTotals,
  enemies,
  fortifyingCost,
  freeTreasury,
  growthPerTurn,
  heldCulture,
  heldTraining,
  heldWelfare,
  MISSION_COST,
  nextUpkeep,
  NO_SHARES,
  paidABorder,
  relationsLevel,
  setShares,
  SHARES_LIMIT,
  taxPerPerson,
  TRADE_BY_LEVEL,
  tradePartners,
  trainingAfter,
  unshared,
  welfarePart,
  withRecruits,
  withShare,
} from '@strategist/core';
import type { CountryId, RelationsLevel, SharedLine } from '@strategist/core';

import { CountryFlag } from './country-flag';
import { GameStore } from './game';
import { GameMenu } from './game-menu';
import { ICONS } from './icons';
import { Preferences } from './preferences';
import { StatisticsDialog } from './statistics-dialog';
import { WorldStore } from './world';

type Stat = 'treasury' | 'population' | 'army';

const STATS: readonly Stat[] = ['treasury', 'population', 'army'];

/** A translation key and its values. */
interface Note {
  readonly key: string;
  readonly params: Readonly<Record<string, string>>;
}

/** A line of a card above its regions: what it counts, how, and how much. */
interface Line {
  readonly key: string;
  readonly label: string;
  readonly note?: Note;
  readonly value: string;
  /**
   * What each of the partners that bring the most of the value brings, and why unless it is
   * neutral, in rows under it.
   */
  readonly partners?: readonly {
    readonly id: CountryId;
    readonly name: string;
    readonly note: Note | undefined;
    readonly value: string;
  }[];
  /** What the rest of the partners bring together, in a row under those, if there are any. */
  readonly others?: { readonly count: string; readonly value: string } | undefined;
  /** The slider that sets the line's share of the budget in percent, in the row under it. */
  readonly slider?: { readonly line: SharedLine; readonly label: string; readonly value: number };
}

/** How many partners the trade lists, those that bring the most, before it sums up the rest. */
const PARTNERS_LISTED = 5;

/**
 * The bar at the top of the screen: the menu behind the player's country and, during a game, the
 * country's numbers in compact notation, each opening a card of its details, and the statistics.
 * The treasury is what is left once the recruitment and the forts ordered are paid, and the budget
 * counts the recruits, the levels of the forts, the trade with the partners that bring the most and
 * with the rest and, under it, what the country's reputation withholds and its mission and its army
 * cost. What they leave the treasury's card shares out between welfare, culture and the training of
 * the army, each with the level its share holds in the end, and the spies, with a slider each: its
 * numbers and the other sliders follow a slider as it moves, and the game takes the shares when it
 * is let go.
 */
@Component({
  selector: 'app-country-bar',
  imports: [CountryFlag, GameMenu, StatisticsDialog, TranslocoPipe],
  template: `
    <div class="bar">
      <app-game-menu />
      @for (stat of stats(); track stat.key) {
        <button
          type="button"
          class="stat"
          [attr.data-stat]="stat.key"
          [attr.aria-label]="
            'country.stat'
              | transloco: { name: ('country.' + stat.key | transloco), value: stat.whole }
          "
          [attr.aria-expanded]="shown() === stat.key"
          aria-controls="country-details"
          (click)="toggle(stat.key)"
        >
          <svg class="icon" viewBox="0 0 512 512" aria-hidden="true">
            <path [attr.d]="stat.icon" />
          </svg>
          {{ stat.compact }}
        </button>
      }
      @if (game.state()) {
        <button
          type="button"
          class="stat statistics"
          [attr.aria-label]="'statistics.title' | transloco"
          (click)="openStatistics()"
        >
          <svg class="icon" viewBox="0 0 512 512" aria-hidden="true">
            <path [attr.d]="statisticsIcon" />
          </svg>
        </button>
      }
    </div>
    @if (details(); as details) {
      <section id="country-details" class="details card" aria-labelledby="country-details-title">
        <div class="head">
          <h2 id="country-details-title">
            <svg class="icon" viewBox="0 0 512 512" aria-hidden="true">
              <path [attr.d]="details.icon" />
            </svg>
            {{ 'country.' + details.key | transloco }}
          </h2>
          <span class="total">{{ details.whole }}</span>
          <button
            type="button"
            class="close"
            [attr.aria-label]="'country.close' | transloco"
            (click)="shown.set(undefined)"
          >
            ✕
          </button>
        </div>
        <table>
          <tbody>
            @for (line of details.lines; track line.key) {
              <tr [attr.data-line]="line.key">
                <td>
                  {{ line.label | transloco }}
                  @if (line.note; as note) {
                    <span class="note">{{ note.key | transloco: note.params }}</span>
                  }
                </td>
                <td class="number">{{ line.value }}</td>
              </tr>
              @for (partner of line.partners; track partner.id) {
                <tr class="partner">
                  <td>
                    <app-country-flag [country]="partner.id" />
                    {{ partner.name }}
                    @if (partner.note; as note) {
                      <span class="why">({{ note.key | transloco: note.params }})</span>
                    }
                  </td>
                  <td class="number">{{ partner.value }}</td>
                </tr>
              }
              @if (line.others; as others) {
                <tr class="partner others">
                  <td>{{ 'country.otherTrade' | transloco: { count: others.count } }}</td>
                  <td class="number">{{ others.value }}</td>
                </tr>
              }
              @if (line.slider; as slider) {
                <tr class="slider" [attr.data-slider]="slider.line">
                  <td colspan="2">
                    <input
                      type="range"
                      min="0"
                      [max]="sharesLimit"
                      [value]="slider.value"
                      [attr.aria-label]="slider.label | transloco"
                      (input)="draft.set({ line: slider.line, percent: sliderValue($event) })"
                      (change)="set(slider.line, sliderValue($event))"
                    />
                  </td>
                </tr>
              }
            }
            @if (details.regions.length > 0) {
              <tr class="section">
                <th colspan="2" scope="colgroup">{{ 'country.byRegion' | transloco }}</th>
              </tr>
              @for (region of details.regions; track region.id) {
                <tr class="region">
                  <td>{{ region.name }}</td>
                  <td class="number">{{ region.value }}</td>
                </tr>
              }
            }
          </tbody>
        </table>
      </section>
    }
    <app-statistics-dialog />
  `,
  styleUrl: './card.css',
  styles: `
    :host {
      display: block;
    }
    .bar {
      position: relative;
      display: flex;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      box-shadow: var(--shadow);
      color: var(--text);
    }
    /* The icon above the number between narrow sides, so that three numbers and the statistics fit
       beside the menu on a 320 px phone: there the numbers are 12 px, and 14 px from 373 px on. */
    .stat {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      min-height: 40px;
      padding: 4px 5px;
      border: 0;
      border-left: 1px solid var(--border);
      background: transparent;
      color: inherit;
      font: inherit;
      font-size: min(14px, 3.75vw);
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      cursor: pointer;
    }
    .stat:last-child {
      border-radius: 0 9px 9px 0;
    }
    .stat[aria-expanded='true'] {
      background: var(--accent);
      color: var(--on-accent);
    }
    .stat:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }
    .icon {
      flex: none;
      width: 18px;
      height: 18px;
      fill: currentColor;
    }
    .details {
      position: absolute;
      top: calc(100% + 8px);
      left: 0;
      width: min(
        340px,
        calc(100vw - max(12px, env(safe-area-inset-left)) - max(12px, env(safe-area-inset-right)))
      );
      /* Down to the screen's bottom edge, as clear of it as the bar is of the top. */
      max-height: calc(
        100dvh - 100% -
          8px - max(12px, env(safe-area-inset-top)) - max(12px, env(safe-area-inset-bottom))
      );
      overflow-y: auto;
    }
    h2 {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .total {
      margin-left: auto;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
    }
    table {
      width: calc(100% - 6px);
      margin-top: 4px;
      border-collapse: collapse;
      font-variant-numeric: tabular-nums;
    }
    td,
    th {
      padding: 2px 0;
      vertical-align: top;
    }
    .number {
      padding-left: 12px;
      text-align: right;
      white-space: nowrap;
    }
    .note {
      display: block;
      color: var(--muted);
      font-size: 13px;
    }
    .partner td {
      padding: 1px 0;
      font-size: 14px;
    }
    .partner td:first-child {
      padding-left: 14px;
      color: var(--muted);
    }
    .partner app-country-flag {
      display: inline-block;
      width: 14px;
      height: 14px;
      vertical-align: -2px;
    }
    /* Goes to a line of its own whole on a narrow phone. */
    .why {
      white-space: nowrap;
    }
    .slider input {
      box-sizing: border-box;
      width: 100%;
      margin: 2px 0 4px;
      accent-color: var(--accent);
    }
    [data-line='disposable'] td,
    [data-line='income'] td {
      padding-top: 4px;
      border-top: 1px solid var(--border);
      font-weight: 600;
    }
    .section th {
      padding-top: 8px;
      text-align: left;
      font-weight: normal;
      font-size: 13px;
      color: var(--muted);
    }
  `,
  host: {
    '(document:keydown.escape)': 'shown.set(undefined)',
    '(document:click)': 'closeOnOutsideClick($event)',
  },
})
export class CountryBar {
  private readonly world = inject(WorldStore);
  protected readonly game = inject(GameStore);
  private readonly preferences = inject(Preferences);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly statistics = viewChild.required(StatisticsDialog);
  protected readonly shown = signal<Stat | undefined>(undefined);
  /**
   * The slider that moves and its share, before the game takes it; a card that closes or changes
   * drops it.
   */
  protected readonly draft = linkedSignal<
    Stat | undefined,
    { readonly line: SharedLine; readonly percent: number } | undefined
  >({ source: this.shown, computation: () => undefined });
  protected readonly sharesLimit = SHARES_LIMIT;
  protected readonly statisticsIcon = ICONS.statistics.path;

  protected readonly stats = computed(() => {
    const state = this.game.state();
    if (!state) return [];
    const language = this.preferences.language();
    const counts: Record<Stat, number> = {
      treasury: freeTreasury(state),
      ...countryTotals(state, state.country),
    };
    const compact = new Intl.NumberFormat(language, { notation: 'compact' });
    const whole = new Intl.NumberFormat(language);
    return STATS.map((key) => ({
      key,
      icon: ICONS[key].path,
      compact: compact.format(counts[key]),
      whole: whole.format(Math.round(counts[key])),
    }));
  });

  protected readonly details = computed(() => {
    const shown = this.shown();
    const stat = this.stats().find(({ key }) => key === shown);
    const state = this.game.state();
    const loaded = this.world.loaded();
    if (!stat || !state || !loaded) return undefined;
    const language = this.preferences.language();
    const whole = new Intl.NumberFormat(language);
    // Two digits of a tax far below a coin too.
    const rate = new Intl.NumberFormat(language, {
      maximumFractionDigits: 2,
      maximumSignificantDigits: 2,
      roundingPriority: 'morePrecision',
    });
    const signed = new Intl.NumberFormat(language, { signDisplay: 'exceptZero' });
    const amount = (value: number) => signed.format(Math.round(value));
    const tenth = new Intl.NumberFormat(language, {
      signDisplay: 'exceptZero',
      maximumFractionDigits: 1,
    });
    const totals = countryTotals(state, state.country);
    const recruited = withRecruits(state, state.recruits);
    const next = countryTotals(recruited, state.country);
    const percent = new Intl.NumberFormat(language, { style: 'percent' });
    const { world } = loaded;
    const own = state.countries[state.country];
    const draft = this.draft();
    const kept = own?.shares ?? NO_SHARES;
    const shares = draft ? withShare(kept, draft.line, draft.percent) : kept;
    const spent = budget(setShares(recruited, shares), world, state.country);
    const { taxes, trade, sanctions, mission, upkeep, disposable, income } = spent;
    /** The line of a share: what is spent on it, by the slider, as the note tells. */
    const shared = (line: SharedLine, params: Record<string, string>): Line => ({
      key: line,
      label: `country.${line}`,
      note: {
        key: `country.${line}Base`,
        params: { share: percent.format(shares[line] / SHARES_LIMIT), ...params },
      },
      value: amount(-spent[line]),
      slider: { line, label: `country.${line}Share`, value: shares[line] },
    });
    const left = unshared(shares);
    /** What a soldier costs on average, and one more would; tenths, since a surcharge is finer. */
    const coins = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
    const each = coins.format(next.army > 0 ? upkeep / next.army : ARMY.upkeep);
    const training = own?.training ?? 0;
    // The recruits thin the level before the turn's spending raises it.
    const thinned = recruited.countries[state.country]?.training ?? 0;
    const trained = trainingAfter(thinned, spent.training, next.army);
    const visited = state.missions[state.country];
    const name = (country: CountryId) => world.countries.get(country)?.names[language] ?? country;
    const notes: Record<RelationsLevel, Note | undefined> = {
      hostile: { key: 'country.hostileTrade', params: {} },
      neutral: undefined,
      friendly: {
        key: 'country.friendlyTrade',
        params: { times: whole.format(TRADE_BY_LEVEL.friendly) },
      },
    };
    const traders = tradePartners(recruited, world, state.country);
    const partners = traders.slice(0, PARTNERS_LISTED).map(({ country, coins }) => ({
      id: country,
      name: name(country),
      note: notes[relationsLevel(recruited, state.country, country)],
      value: amount(coins),
    }));
    const rest = traders.slice(PARTNERS_LISTED);
    const others =
      rest.length > 0
        ? {
            count: whole.format(rest.length),
            value: amount(rest.reduce((sum, { coins }) => sum + coins, 0)),
          }
        : undefined;
    const reputation = own?.reputation ?? 0;
    const recruits = Object.values(state.recruits).reduce((sum, size) => sum + size, 0);
    const forts = fortifyingCost(state);
    const lines: Record<Stat, Line[]> = {
      treasury: [
        {
          key: 'taxes',
          label: 'country.taxes',
          note: {
            key: 'country.taxBase',
            params: {
              people: whole.format(Math.round(next.population)),
              rate: rate.format(taxPerPerson(own?.welfare ?? 0)),
              welfare: whole.format(Math.round(own?.welfare ?? 0)),
            },
          },
          value: amount(taxes),
        },
        ...(partners.length > 0
          ? [{ key: 'trade', label: 'country.trade', value: amount(trade), partners, others }]
          : []),
        ...(reputation < 0
          ? [
              {
                key: 'sanctions',
                label: 'country.sanctions',
                note: {
                  key: 'country.sanctionsBase',
                  params: {
                    reputation: signed.format(reputation),
                    share: percent.format(taxes + trade > 0 ? sanctions / (taxes + trade) : 0),
                  },
                },
                value: amount(-sanctions),
              },
            ]
          : []),
        ...(visited !== undefined
          ? [
              {
                key: 'mission',
                label: 'country.mission',
                note: {
                  key: 'country.missionBase',
                  params: { country: name(visited), share: percent.format(MISSION_COST) },
                },
                value: amount(-mission),
              },
            ]
          : []),
        {
          key: 'upkeep',
          label: 'country.armyUpkeep',
          note: {
            key: 'country.upkeepBase',
            params: { soldiers: whole.format(next.army), rate: each },
          },
          value: amount(-upkeep),
        },
        { key: 'disposable', label: 'country.disposable', value: amount(disposable) },
        shared('welfare', {
          held: whole.format(
            Math.round(heldWelfare(welfarePart(spent), enemies(state, state.country).length)),
          ),
        }),
        shared('espionage', {
          borders: whole.format(borderRegions(state, world, state.country).length),
          sum: whole.format(paidABorder(state, world, state.country, spent.espionage)),
        }),
        shared('culture', {
          held: whole.format(Math.round(heldCulture(spent.culture, next.population))),
        }),
        shared('training', {
          held: whole.format(Math.round(heldTraining(spent.training, next.army))),
        }),
        {
          key: 'income',
          label: 'country.income',
          note: {
            key: 'country.incomeBase',
            params: { share: percent.format(left / SHARES_LIMIT) },
          },
          value: amount(income),
        },
        ...(recruits > 0
          ? [
              {
                key: 'recruitment',
                label: 'country.recruitment',
                note: {
                  key: 'country.recruitBase',
                  params: {
                    soldiers: whole.format(recruits),
                    price: whole.format(ARMY.recruitPrice),
                  },
                },
                value: amount(-recruits * ARMY.recruitPrice),
              },
            ]
          : []),
        ...(forts > 0
          ? [
              {
                key: 'forts',
                label: 'country.forts',
                note: {
                  key: 'country.fortsBase',
                  params: { levels: whole.format(state.fortifying.length) },
                },
                value: amount(-forts),
              },
            ]
          : []),
      ],
      population: [
        {
          key: 'growth',
          label: 'country.growth',
          note: {
            key: 'country.growthRate',
            params: {
              rate: new Intl.NumberFormat(language, {
                style: 'percent',
                maximumFractionDigits: 1,
              }).format(ANNUAL_GROWTH),
            },
          },
          value: amount(growthPerTurn(totals.population)),
        },
      ],
      army: [
        ...(recruits > 0
          ? [{ key: 'recruits', label: 'country.recruits', value: amount(recruits) }]
          : []),
        {
          key: 'upkeep',
          label: 'country.upkeep',
          note: {
            key: 'country.upkeepRate',
            params: {
              coins: each,
              next: coins.format(nextUpkeep(next.army, next.population)),
            },
          },
          value: amount(-upkeep),
        },
        {
          key: 'training',
          label: 'country.trainingLevel',
          note: {
            key: 'country.trainingChange',
            params: { change: tenth.format(trained - training) },
          },
          value: whole.format(Math.round(training)),
        },
      ],
    };
    const counts = stat.key === 'treasury' ? undefined : state[stat.key];
    const regions = counts
      ? Object.entries(state.ownership)
          .filter(([, owner]) => owner === state.country)
          .map(([id]) => ({
            id,
            name: loaded.world.regions.get(id)?.names[language] ?? id,
            count: counts[id] ?? 0,
          }))
          .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, language))
      : [];
    return {
      ...stat,
      lines: lines[stat.key],
      regions: regions.map(({ id, name, count }) => ({
        id,
        name,
        value: whole.format(Math.round(count)),
      })),
    };
  });

  protected toggle(stat: Stat): void {
    this.shown.update((shown) => (shown === stat ? undefined : stat));
  }

  protected sliderValue(event: Event): number {
    return Number((event.target as HTMLInputElement).value);
  }

  protected set(line: SharedLine, percent: number): void {
    this.game.setShare(line, percent);
    this.draft.set(undefined);
  }

  protected openStatistics(): void {
    this.shown.set(undefined);
    this.statistics().open();
  }

  /**
   * Closes the card on a click anywhere but on the numbers, the statistics and the card, the menu
   * included.
   */
  protected closeOnOutsideClick(event: MouseEvent): void {
    const target = event.target;
    const onBar =
      target instanceof Element &&
      this.host.contains(target) &&
      target.closest('.stat, .details') !== null;
    if (!onBar) this.shown.set(undefined);
  }
}
