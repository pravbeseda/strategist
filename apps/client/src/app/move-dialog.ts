import {
  Component,
  ElementRef,
  Injector,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  areAllied,
  armiesAbroad,
  availableSoldiers,
  battleOdds,
  captureCulture,
  captureEspionage,
  captureWelfare,
  conquestCost,
  isBetrayal,
  isGuarding,
  knownGarrison,
  REPUTATION_BETRAYAL_COST,
  warsBegunIn,
} from '@strategist/core';
import type { CountryId } from '@strategist/core';

import { oddsText } from './battle-odds';
import { openModal } from './dialog';
import { GameStore } from './game';
import { MoveStore } from './move';
import { Preferences } from './preferences';
import { signed, tenths } from './signed';
import { WorldStore } from './world';

/**
 * Sizes the detachment of a move order with a slider, up to the soldiers not yet ordered out and
 * half of them at first, or all of an army abroad, and sends it; into a battle with the odds of the
 * player's side as far as they know them; anywhere with the countries it begins a war with and what
 * it costs the player's reputation to betray one of them; into the region of no ally, as an attack,
 * or as a liberation where the player was the first owner, with the defenders last sighted there, if any, the allies that guard it, and what its capture costs the player's reputation and does to the welfare, the culture and the spies of
 * their country.
 */
@Component({
  selector: 'app-move-dialog',
  imports: [TranslocoPipe],
  template: `
    <dialog #dialog aria-labelledby="move-title" (close)="closed(dialog.returnValue)">
      @if (details(); as details) {
        <h2 id="move-title">{{ details.title | transloco: { region: details.target } }}</h2>
        @if (details.defenders; as defenders) {
          <p class="defenders">{{ defenders.key | transloco: defenders.params }}</p>
        }
        @if (details.guards; as countries) {
          <p class="guards">{{ 'move.guards' | transloco: { countries } }}</p>
        }
        @if (odds(); as odds) {
          <p class="forces">{{ 'move.forces' | transloco: { odds } }}</p>
        }
        @if (details.wars; as countries) {
          <p class="wars">{{ 'move.wars' | transloco: { countries } }}</p>
        }
        @if (details.betrayal; as reputation) {
          <p class="betrayal">{{ 'move.betrayal' | transloco: { reputation } }}</p>
        }
        @let taking = details.taking | transloco;
        @if (details.capture; as capture) {
          <p class="capture">
            {{ capture.key | transloco: { taking, reputation: capture.reputation } }}
          </p>
        }
        @if (details.welfare; as welfare) {
          <p class="capture-welfare">
            {{ 'move.captureWelfare' | transloco: { taking, welfare } }}
          </p>
        }
        @if (details.culture; as culture) {
          <p class="capture-culture">
            {{ 'move.captureCulture' | transloco: { taking, culture } }}
          </p>
        }
        @if (details.espionage; as espionage) {
          <p class="capture-espionage">
            {{ 'move.captureEspionage' | transloco: { taking, espionage } }}
          </p>
        }
        <label class="size">
          <input
            type="range"
            min="1"
            [max]="details.available"
            [value]="size()"
            (input)="resize($event)"
          />
          <span>{{
            'move.size'
              | transloco: { soldiers: grouped(size()), available: grouped(details.available) }
          }}</span>
        </label>
        <div class="actions">
          <button type="button" (click)="dialog.close('cancel')">
            {{ 'move.cancel' | transloco }}
          </button>
          <button #send type="button" class="confirm" (click)="dialog.close('send')">
            {{ 'move.send' | transloco }}
          </button>
        </div>
      }
    </dialog>
  `,
  styleUrl: './dialog.css',
  styles: `
    .defenders,
    .guards,
    .forces,
    .wars,
    .betrayal,
    .capture,
    .capture-welfare,
    .capture-culture,
    .capture-espionage {
      margin-bottom: 10px;
      font-variant-numeric: tabular-nums;
    }
    .wars,
    .betrayal {
      color: var(--war);
      font-weight: 600;
    }
  `,
})
export class MoveDialog {
  private readonly move = inject(MoveStore);
  private readonly game = inject(GameStore);
  private readonly world = inject(WorldStore);
  private readonly preferences = inject(Preferences);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly sendButton = viewChild<ElementRef<HTMLButtonElement>>('send');
  private readonly injector = inject(Injector);

  protected readonly size = signal(1);
  protected readonly details = computed(() => {
    const from = this.move.from();
    const to = this.move.to();
    const state = this.game.state();
    const world = this.world.loaded()?.world;
    const target = to === undefined ? undefined : world?.regions.get(to);
    if (!state || !world || from === undefined || !target) return undefined;
    const holder = state.ownership[target.id] ?? state.country;
    const language = this.preferences.language();
    const own = holder === state.country;
    const helps = !own && areAllied(state, state.country, holder);
    const foreign = !own && !helps;
    const wars = warsBegunIn(state, target.id);
    const betrayed = wars.filter((country) => isBetrayal(state, state.country, country));
    const names = (countries: readonly CountryId[]) =>
      countries.map((id) => world.countries.get(id)?.names[language] ?? id).join(', ');
    const guards = Object.keys(armiesAbroad(state, target.id)).filter((country) =>
      isGuarding(state, target.id, country),
    );
    // Nothing for a region of the player's own.
    const moved = (change: number) =>
      !foreign || tenths(change) === 0 ? undefined : signed(tenths(change), language);
    const liberates = world.ownership.get(target.id) === state.country;
    return {
      title: foreign
        ? state.abroad[target.id]?.[state.country] === undefined
          ? liberates
            ? 'move.liberate'
            : 'move.attack'
          : 'move.reinforce'
        : helps
          ? 'move.help'
          : 'move.title',
      target: target.names[language],
      available: availableSoldiers(state, from),
      withdraws: state.ownership[from] !== state.country,
      defenders: foreign
        ? defendersLine(knownGarrison(state, target.id), (count) => this.grouped(count))
        : undefined,
      guards: foreign && guards.length > 0 ? names(guards) : undefined,
      wars: wars.length > 0 ? names(wars) : undefined,
      betrayal:
        betrayed.length > 0
          ? signed(-REPUTATION_BETRAYAL_COST * betrayed.length, language)
          : undefined,
      capture: foreign
        ? captureLine(conquestCost(state, world, target.id, state.country), liberates, language)
        : undefined,
      taking: liberates ? 'move.taking.liberation' : 'move.taking.capture',
      welfare: moved(captureWelfare(state, target.id, state.country)),
      culture: moved(captureCulture(state, target.id, state.country)),
      espionage: moved(captureEspionage(state, target.id, state.country)),
    };
  });

  /** What the player's side of the battle at the target would be worth with the detachment in it. */
  protected readonly odds = computed(() => {
    const to = this.move.to();
    const state = this.game.state();
    const odds = state && to !== undefined ? battleOdds(state, to, this.size()) : undefined;
    return odds && oddsText(odds, this.preferences.language());
  });

  constructor() {
    // A chosen target opens the dialog.
    effect(() => {
      const details = this.details();
      const dialog = this.dialog().nativeElement;
      if (!details || dialog.open) return;
      this.size.set(details.withdraws ? details.available : Math.ceil(details.available / 2));
      openModal(dialog, {
        target: () => this.sendButton()?.nativeElement,
        injector: this.injector,
      });
    });
  }

  protected grouped(count: number): string {
    return new Intl.NumberFormat(this.preferences.language()).format(count);
  }

  protected resize(event: Event): void {
    this.size.set(Number((event.target as HTMLInputElement).value));
  }

  protected closed(returnValue: string): void {
    if (returnValue === 'send') this.move.send(this.size());
    else this.move.cancel();
  }
}

/**
 * The dialog's line for a foreign garrison: the one the spies see, a sighting with its turn, or
 * unknown.
 */
function defendersLine(
  known: ReturnType<typeof knownGarrison>,
  grouped: (count: number) => string,
): { key: string; params: Record<string, unknown> } {
  if (!known) return { key: 'move.defendersUnknown', params: {} };
  const soldiers = grouped(known.soldiers);
  return known.turn === undefined
    ? { key: 'move.defenders', params: { soldiers } }
    : { key: 'move.defendersSeen', params: { soldiers, turn: known.turn } };
}

/** The dialog's line for what a capture costs the reputation, or why it costs nothing. */
function captureLine(
  cost: number,
  liberates: boolean,
  language: string,
): { key: string; reputation?: string } {
  if (cost > 0) return { key: 'move.capture', reputation: signed(-cost, language) };
  return { key: liberates ? 'move.captureFree' : 'move.captureSupported' };
}
