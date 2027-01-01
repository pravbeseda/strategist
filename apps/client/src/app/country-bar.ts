import {
  Component,
  ElementRef,
  computed,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ANNUAL_GROWTH,
  ARMY,
  borderRegions,
  budget,
  countryTotals,
  cultureAfter,
  enemies,
  espionageAfter,
  fortifyingCost,
  freeTreasury,
  growthPerTurn,
  heldCulture,
  heldEspionage,
  heldTraining,
  heldWelfare,
  MISSION_COST,
  mustered,
  nextUpkeep,
  relationsLevel,
  setShares,
  SHARES_LIMIT,
  spiesABorder,
  taxPerPerson,
  TRADE_BY_LEVEL,
  tradePartners,
  trainingAfter,
  unshared,
  welfareAfter,
  welfarePart,
} from '@strategist/core';
import type { CountryId, RelationsLevel, SharedLine } from '@strategist/core';

import { CountryFlag } from './country-flag';
import { GameStore } from './game';
import { GameMenu } from './game-menu';
import { ICONS } from './icons';
import { Preferences } from './preferences';
import { ShareTile } from './share-tile';
import type { ShareLine } from './share-tile';
import { SharesStore } from './shares';
import { signed, tenths } from './signed';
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
}

/** How many partners the trade lists, those that bring the most, before it sums up the rest. */
const PARTNERS_LISTED = 5;

/**
 * The bar at the top of the screen: the menu behind the player's country and, during a game, the
 * country's numbers in compact notation, each opening a card of its details, and the statistics.
 * The treasury is what is left once the recruitment and the forts ordered are paid, and the budget
 * counts the recruits, the levels of the forts, the trade with the partners that bring the most and
 * with the rest and, under it, what the country's reputation withholds and its mission and its army
 * cost. What they leave the treasury's card shares out between welfare, the spies, culture and the
 * training of the army, each with its level now and the one its share holds in the end, the spies
 * also with what falls to a border, and the treasury, with a tile each: all of them follow a share
 * as it moves, and the game takes the shares when it is let go.
 */
@Component({
  selector: 'app-country-bar',
  imports: [CountryFlag, GameMenu, NgTemplateOutlet, ShareTile, StatisticsDialog, TranslocoPipe],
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
              <ng-container [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ line }" />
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
        @if (details.shares.length > 0) {
          @for (share of details.shares; track share.key) {
            <app-share-tile
              [tile]="share"
              (moved)="move(share.key, $event)"
              (released)="release()"
              (cancelled)="draft.set(undefined)"
            />
          }
          <button type="button" class="undo" [disabled]="!shares.changed()" (click)="shares.undo()">
            {{ 'country.undoShares' | transloco }}
          </button>
        }
        @if (details.orders.length > 0) {
          <table>
            <tbody>
              @for (line of details.orders; track line.key) {
                <ng-container [ngTemplateOutlet]="row" [ngTemplateOutletContext]="{ line }" />
              }
            </tbody>
          </table>
        }
      </section>
    }
    <ng-template #row let-line="line">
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
    </ng-template>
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
          8px - max(12px, env(safe-area-inset-top)) - max(12px, env(safe-area-inset-bottom)) - var(
            --below,
            0px
          )
      );
      overflow-y: auto;
      /* A share the keyboard moves on to comes clear of the treasury's tile. */
      scroll-padding-bottom: 110px;
    }
    /* The shares are set turn by turn, so on a narrow screen they leave the turn bar in reach. */
    @media (max-width: 719px) {
      .details:has(app-share-tile) {
        --below: 50px;
      }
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
    /* As far from the card's left edge as from its right one, their text in line with the rows'. */
    app-share-tile {
      margin: 6px 0 0 -6px;
    }
    /* In sight however far the card scrolls, since the other shares take from it. */
    app-share-tile[data-line='income'] {
      position: sticky;
      /* Over the card's padding, with a gap above as between the other tiles. */
      bottom: -10px;
      background: linear-gradient(var(--tile), var(--tile)) var(--solid);
      box-shadow: 0 -6px var(--solid);
    }
    .undo {
      width: calc(100% + 6px);
      min-height: 44px;
      margin: 6px 0 0 -6px;
      border: 1px solid var(--border);
      border-radius: 9px;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    .undo:disabled {
      opacity: 0.4;
      cursor: default;
    }
    .undo:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    [data-line='disposable'] td {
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
    '(document:pointerdown)': 'closeOnOutsidePress($event)',
  },
})
export class CountryBar {
  private readonly world = inject(WorldStore);
  protected readonly game = inject(GameStore);
  protected readonly shares = inject(SharesStore);
  private readonly preferences = inject(Preferences);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly statistics = viewChild.required(StatisticsDialog);
  protected readonly shown = signal<Stat | undefined>(undefined);
  /**
   * The share that moves and its percent, before the game takes it; a card that closes or changes
   * drops it.
   */
  protected readonly draft = linkedSignal<
    Stat | undefined,
    { readonly line: SharedLine; readonly percent: number } | undefined
  >({ source: this.shown, computation: () => undefined });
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
    const plus = new Intl.NumberFormat(language, { signDisplay: 'exceptZero' });
    const amount = (value: number) => plus.format(Math.round(value));
    const totals = countryTotals(state, state.country);
    const recruited = mustered(state);
    const next = countryTotals(recruited, state.country);
    const percent = new Intl.NumberFormat(language, { style: 'percent' });
    const { world } = loaded;
    const own = state.countries[state.country];
    const draft = this.draft();
    const shares = draft ? this.shares.moved(draft.line, draft.percent) : this.shares.kept();
    const spent = budget(setShares(recruited, shares), world, state.country);
    const { taxes, trade, sanctions, mission, upkeep, disposable, income } = spent;
    const started = this.shares.started();
    const most = this.shares.most();
    /** The tile of a share: what is spent on it, and what that does, as the note tells. */
    const shared = (line: SharedLine, icon: string, note: Note): ShareLine => ({
      key: line,
      icon,
      label: `country.${line}`,
      note,
      value: amount(-spent[line]),
      percent: shares[line],
      percentText: percent.format(shares[line] / SHARES_LIMIT),
      started: started[line],
      most: most[line],
    });
    /** Where a share takes a level: from where it is, by a turn of it, and in the end. */
    const levels = (level: number, next: number, held: number): Note => ({
      key: 'country.levelBase',
      params: {
        level: whole.format(Math.round(level)),
        change: signed(tenths(next - level), language),
        held: whole.format(Math.round(held)),
      },
    });
    /** For what a soldier costs, since a surcharge is finer, and for the spies of a border. */
    const fine = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
    /** What a soldier costs on average. */
    const each = fine.format(next.army > 0 ? upkeep / next.army : ARMY.upkeep);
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
    const disbanding = Object.values(state.disbanding).reduce((sum, size) => sum + size, 0);
    const forts = fortifyingCost(state);
    const welfare = own?.welfare ?? 0;
    const culture = own?.culture ?? 0;
    const espionage = own?.espionage ?? 0;
    const foes = enemies(state, state.country).length;
    const part = welfarePart(spent);
    const tiles: ShareLine[] = [
      shared(
        'welfare',
        ICONS.welfare.path,
        levels(welfare, welfareAfter(welfare, part, foes), heldWelfare(part, foes)),
      ),
      shared('espionage', ICONS.espionage.path, {
        key: 'country.espionageBase',
        params: {
          ...levels(
            espionage,
            espionageAfter(espionage, spent.espionage),
            heldEspionage(spent.espionage),
          ).params,
          borders: whole.format(borderRegions(state, world, state.country).length),
          each: fine.format(spiesABorder(state, world, state.country)),
        },
      }),
      shared(
        'culture',
        ICONS.culture.path,
        levels(
          culture,
          cultureAfter(culture, spent.culture, next.population),
          heldCulture(spent.culture, next.population),
        ),
      ),
      shared(
        'training',
        ICONS.army.path,
        levels(training, trained, heldTraining(spent.training, next.army)),
      ),
      {
        key: 'income',
        icon: ICONS.treasury.path,
        label: 'country.income',
        note: { key: income < 0 ? 'country.deficitBase' : 'country.incomeBase', params: {} },
        value: amount(income),
        percent: unshared(shares),
        percentText: percent.format(unshared(shares) / SHARES_LIMIT),
        started: unshared(started),
      },
    ];
    const orders: Line[] = [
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
    ];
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
                    reputation: plus.format(reputation),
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
        ...(disbanding > 0
          ? [{ key: 'disbanding', label: 'country.disbanding', value: amount(-disbanding) }]
          : []),
        {
          key: 'upkeep',
          label: 'country.upkeep',
          note: {
            key: 'country.upkeepRate',
            params: {
              coins: each,
              next: fine.format(nextUpkeep(next.army, next.population)),
            },
          },
          value: amount(-upkeep),
        },
        {
          key: 'training',
          label: 'country.trainingLevel',
          note: {
            key: 'country.trainingChange',
            params: { change: signed(tenths(trained - training), language) },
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
      shares: stat.key === 'treasury' ? tiles : [],
      orders: stat.key === 'treasury' ? orders : [],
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

  protected move(share: ShareLine['key'], percent: number): void {
    if (share !== 'income') this.draft.set({ line: share, percent });
  }

  /** Gives the game the share that moved, if one did. */
  protected release(): void {
    const draft = this.draft();
    if (draft) this.shares.set(draft.line, draft.percent);
    this.draft.set(undefined);
  }

  protected openStatistics(): void {
    this.shown.set(undefined);
    this.statistics().open();
  }

  /**
   * Closes the card on a press anywhere but on the numbers, the statistics and the card, the menu
   * included.
   */
  protected closeOnOutsidePress(event: PointerEvent): void {
    const target = event.target;
    const onBar =
      target instanceof Element &&
      this.host.contains(target) &&
      target.closest('.stat, .details') !== null;
    if (!onBar) this.shown.set(undefined);
  }
}
