import { Component, computed, inject } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  enemies,
  knownGarrison,
  orderedOut,
  ordersAgainst,
  orderTargets,
  recruitable,
  turnsToPeace,
} from '@strategist/core';

import { ConfirmDialog } from './confirm-dialog';
import { GameStore } from './game';
import { MoveStore } from './move';
import { Preferences } from './preferences';
import { RecruitStore } from './recruit';
import { SelectionStore } from './selection';
import { WorldStore } from './world';

/**
 * The selected region and its country, in the player's language, with the turns to peace when at
 * war with the player, and at 0 the `Make peace` that asks to end the war; for a foreign country,
 * its wars with other countries; for a region of the player's, its orders and recruitment, the
 * `Move` that gives another order and the `Recruit` that sets the recruitment.
 */
@Component({
  selector: 'app-region-panel',
  imports: [ConfirmDialog, TranslocoPipe],
  template: `
    @if (details(); as details) {
      <p class="region">{{ details.region }}</p>
      <p class="country">
        <span class="swatch" [style.background]="details.colour"></span>{{ details.country }}
        @if (details.turnsToPeace !== undefined) {
          <span class="war">{{ 'panel.atWar' | transloco }}</span>
        }
      </p>
      @if (details.turnsToPeace; as turns) {
        <p class="peace">{{ 'panel.turnsToPeace' | transloco: { turns } }}</p>
      }
      @if (details.wars; as countries) {
        <p class="wars">{{ 'panel.wars' | transloco: { countries } }}</p>
      }
      @if (details.population; as people) {
        <p class="population">{{ 'panel.population' | transloco: { people } }}</p>
      }
      @if (details.army; as army) {
        <p class="army">{{ army.key | transloco: army.params }}</p>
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
      @if (details.moving) {
        <p class="hint">{{ 'move.hint' | transloco }}</p>
        <button type="button" class="action" (click)="move.cancel()">
          {{ 'move.cancel' | transloco }}
        </button>
      } @else if (details.canMove || details.canRecruit) {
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
    } @else if (!selection.picked()) {
      <p class="hint">{{ 'panel.hint' | transloco }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
      padding: 10px 14px;
      border-radius: 10px;
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--text);
      box-shadow: var(--shadow);
    }
    :host([hidden]) {
      display: none;
    }
    p {
      margin: 0;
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
    .swatch {
      width: 10px;
      height: 10px;
      border-radius: 2px;
      border: 1px solid var(--border);
    }
    .peace,
    .wars,
    .population,
    .army,
    .ordered-out,
    .order,
    .recruiting {
      margin-top: 2px;
      font-variant-numeric: tabular-nums;
    }
    .order,
    .recruiting {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .actions {
      display: flex;
      gap: 8px;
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
    '[hidden]': '!details() && selection.picked()',
    '(document:keydown.escape)': 'move.cancel()',
  },
})
export class RegionPanel {
  private readonly world = inject(WorldStore);
  protected readonly selection = inject(SelectionStore);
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
    const state = this.game.state();
    const ordered = state ? orderedOut(state, id) : 0;
    const wars =
      state && country.id !== state.country
        ? enemies(state, country.id)
            .filter((enemy) => enemy !== state.country)
            .map((enemy) => loaded.world.countries.get(enemy)?.names[language] ?? enemy)
        : [];
    return {
      id,
      region: region.names[language],
      country: country.names[language],
      owner: country.id,
      colour: country.color,
      turnsToPeace: state && turnsToPeace(state, country.id),
      wars: wars.length > 0 ? wars.join(', ') : undefined,
      cancelsOrders: state !== undefined && ordersAgainst(state, country.id).length > 0,
      population: grouped(state?.population[id]),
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
    };
  });
}

/** The panel's line for a garrison: the player's own, a sighting with its turn, or unknown. */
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
