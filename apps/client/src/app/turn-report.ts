import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SHARES_LIMIT } from '@strategist/core';
import type { Battle, CountryId, RebelBattle, RegionId } from '@strategist/core';

import { CountryFlag } from './country-flag';
import { GameStore } from './game';
import type { Report } from './game';
import { GiveBack } from './give-back';
import { ICONS } from './icons';
import type { Icon } from './icons';
import { MoveStore } from './move';
import { OpenBorders } from './open-borders';
import { Preferences } from './preferences';
import { SelectionStore } from './selection';
import { WorldStore } from './world';

/** What a screen reader is told in place of a row: a translation key and its values. */
interface Sentence {
  readonly key: string;
  readonly params: Readonly<Record<string, string>>;
}

interface Country {
  readonly id: CountryId;
  readonly name: string;
}

/** A side of a battle, the player's or the other. */
type Side = 'ours' | 'foes';

/** A battle, a rising or a rebellion from the player's side. */
interface Fight {
  readonly enemy: CountryId;
  /** The soldiers each side began with, which its part of the bar is as wide as. */
  readonly ours: number;
  readonly foes: number;
  readonly won: boolean;
  /**
   * Both sides, each with its strength unless it is 1, and the player's survivors, as the language
   * writes them.
   */
  readonly sides: Readonly<Record<'ours' | 'enemy' | 'survived', string>>;
  /** The level each side's army was trained to, but for partisans and rebels, who have none. */
  readonly training: Sentence | undefined;
  /** The fort that stood and the side it stood with, if one did. */
  readonly fort: { readonly level: number; readonly side: Side } | undefined;
  /** The side the partisans or the rebels fought on, in a rising or a rebellion. */
  readonly partisans: Side | undefined;
  /** The sentence of both sides, which names the fort that stood. */
  readonly sentence: Sentence;
}

/** The battles for a region in the order fought, its rising or rebellion last, and their outcome. */
interface RegionBattles {
  readonly id: RegionId;
  readonly name: string;
  /**
   * Whose the region was before the first fight, and whose it is after the last: `returned` when
   * the player's partisans took back a region of the player's, as the turn or the game began, and
   * `joined` when they, or its rebels, won one that was the player's at neither. Of rebels alone:
   * `crushed` for a rebellion for the player put down, `givenBack` for a region of the player's
   * that the country its rebels joined gave back, and `gaveBack` for one the player did.
   */
  readonly outcome:
    | 'captured'
    | 'returned'
    | 'joined'
    | 'repelled'
    | 'held'
    | 'lost'
    | 'crushed'
    | 'givenBack'
    | 'gaveBack';
  readonly won: boolean;
  readonly sentence: Sentence;
  /** Of a rebellion, whose sentence all are shown: the soldiers that went over to it, if any. */
  readonly rebellion: { readonly wentOver: string | undefined } | undefined;
  /** The player's garrison in the region as the turn ended, as the map shows it; none if lost. */
  readonly garrison: string;
  readonly fights: readonly Fight[];
}

/** A war or a peace between two other countries, the country declaring the war first. */
interface Pair {
  readonly peace: boolean;
  readonly one: Country;
  readonly other: Country;
  readonly sentence: Sentence;
}

/**
 * What the turn just ended tells the player, over the map, in marks, flags and numbers: the shares
 * of the budget lowered as the treasury ran out, the soldiers deserted unpaid, the wars declared on
 * the player, those the player's spies warn of, the treaties of open borders a partner ended, the answers to the player's offers and
 * the offers of others with the button to accept, the rebellions broken off or begun for the player
 * or in a region of the player's, the battles, risings and rebellions fought for each region under
 * a head that tells what they came to and the garrison the turn left there, each a bar of its two
 * sides with their strengths other than 1 and the partisans or rebels marked on theirs, a rebellion
 * with its outcome in words and the button to give the region back, then the other countries' wars,
 * peace and destruction, and last the regions near the player whose favourite changed. Each row
 * carries its sentence for a screen reader, and a tap on a region closes the card and shows the
 * region on the map.
 */
@Component({
  selector: 'app-turn-report',
  imports: [CountryFlag, GiveBack, OpenBorders, TranslocoPipe],
  template: `
    <div class="card">
      <div class="head">
        <h2>{{ 'report.title' | transloco }}</h2>
        <button
          type="button"
          class="close"
          [attr.aria-label]="'report.close' | transloco"
          (click)="closed.emit()"
        >
          ✕
        </button>
      </div>
      @if (view(); as view) {
        <div class="parts">
          @if (
            view.cuts.length > 0 ||
            view.deserters ||
            view.declared.length > 0 ||
            view.warnings.length > 0 ||
            view.treaties.length > 0 ||
            view.brokenOff.length > 0 ||
            view.rebellions.length > 0
          ) {
            <ul class="mine">
              @for (cut of view.cuts; track cut.line) {
                @let line = 'country.' + cut.line | transloco;
                <li class="cut">
                  <span class="unseen">{{
                    'report.cut' | transloco: { line, from: cut.from, to: cut.to }
                  }}</span>
                  <span class="row" aria-hidden="true">
                    <span class="word">{{ line }}</span>
                    <span class="disk">
                      <svg viewBox="0 0 512 512"><path [attr.d]="cut.icon.path" /></svg>
                    </span>
                    <b>{{ cut.from }} → {{ cut.to }}</b>
                  </span>
                </li>
              }
              @if (view.deserters; as soldiers) {
                <li class="deserters">
                  <span class="unseen">{{ 'report.deserted' | transloco: { soldiers } }}</span>
                  <span class="row" aria-hidden="true">
                    <span class="word">{{ 'report.deserters' | transloco }}</span>
                    <span class="disk">
                      <svg viewBox="0 0 512 512"><path [attr.d]="icons.deserters.path" /></svg>
                    </span>
                    <b>−{{ soldiers }}</b>
                  </span>
                </li>
              }
              @for (country of view.declared; track country.id) {
                <li class="declared">
                  <span class="unseen">{{
                    'report.declared' | transloco: { country: country.name }
                  }}</span>
                  <span class="row" aria-hidden="true">
                    <span class="disk">
                      <svg viewBox="0 0 512 512"><path [attr.d]="icons.war.path" /></svg>
                    </span>
                    <span class="who">
                      <app-country-flag [country]="country.id" />{{ country.name }}
                    </span>
                    <span class="tag">{{ 'report.warOnYou' | transloco }}</span>
                  </span>
                </li>
              }
              @for (warning of view.warnings; track warning.country.id) {
                <li class="warning">
                  <span class="unseen">{{
                    'report.warning'
                      | transloco: { country: warning.country.name, chance: warning.chance }
                  }}</span>
                  <span class="row" aria-hidden="true">
                    <span class="disk">
                      <svg viewBox="0 0 512 512"><path [attr.d]="icons.espionage.path" /></svg>
                    </span>
                    <span>
                      <span class="who">
                        <app-country-flag [country]="warning.country.id" />{{
                          warning.country.name
                        }}
                      </span>
                      {{ 'report.mayAttack' | transloco: { chance: warning.chance } }}
                    </span>
                  </span>
                </li>
              }
              @for (treaty of view.treaties; track $index) {
                <li class="treaty" [attr.data-treaty]="treaty.kind">
                  <span class="row">
                    <span class="disk" aria-hidden="true">
                      <svg viewBox="0 0 512 512">
                        <path
                          [attr.d]="(treaty.open ? icons.openBorders : icons.closedBorders).path"
                        />
                      </svg>
                    </span>
                    <span>
                      <b class="land">
                        <app-country-flag [country]="treaty.country.id" />{{ treaty.country.name }}
                      </b>
                      {{ 'report.treaties.' + treaty.kind | transloco }}
                    </span>
                  </span>
                  @if (treaty.kind === 'offered') {
                    <app-open-borders [country]="treaty.country.id" />
                  }
                </li>
              }
              @for (rebellion of view.brokenOff; track rebellion.id) {
                <li class="rebellion hoped broken">
                  <span class="row">
                    <span class="disk" aria-hidden="true">
                      <svg viewBox="0 0 512 512"><path [attr.d]="icons.partisans.path" /></svg>
                    </span>
                    <span>
                      <button
                        type="button"
                        class="land on-map"
                        [title]="'report.onMap' | transloco: { region: rebellion.region }"
                        (click)="showRegion(rebellion.id)"
                      >
                        <app-country-flag [country]="rebellion.holder" />{{ rebellion.region }}
                      </button>
                      {{ rebellion.sentence.key | transloco: rebellion.sentence.params }}
                    </span>
                  </span>
                </li>
              }
              @for (rebellion of view.rebellions; track rebellion.id) {
                <li class="rebellion" [class.hoped]="rebellion.ours">
                  <span class="row">
                    <span class="disk" aria-hidden="true">
                      <svg viewBox="0 0 512 512"><path [attr.d]="icons.partisans.path" /></svg>
                    </span>
                    <span>
                      <button
                        type="button"
                        class="land on-map"
                        [title]="'report.onMap' | transloco: { region: rebellion.region }"
                        (click)="showRegion(rebellion.id)"
                      >
                        <app-country-flag [country]="rebellion.holder.id" />{{ rebellion.region }}
                        <span class="unseen">({{ rebellion.holder.name }})</span>
                      </button>
                      <span class="rebels">
                        <app-country-flag [country]="rebellion.country.id" />{{
                          (rebellion.ours ? 'report.rebelledForUs' : 'report.rebelledAgainstUs')
                            | transloco: { country: rebellion.country.name }
                        }}
                      </span>
                    </span>
                  </span>
                </li>
              }
            </ul>
          }
          @if (view.regions.length > 0) {
            <ul class="battles">
              @for (region of view.regions; track region.id) {
                <li class="region" [class.won]="region.won" [attr.data-outcome]="region.outcome">
                  <button
                    type="button"
                    class="on-map"
                    [title]="'report.onMap' | transloco: { region: region.name }"
                    (click)="showRegion(region.id)"
                  >
                    @if (region.rebellion) {
                      <span class="unseen">{{ region.name }}</span>
                    } @else {
                      <span class="unseen">{{
                        region.sentence.key | transloco: region.sentence.params
                      }}</span>
                    }
                    @if (region.won) {
                      <span class="unseen">{{
                        'report.garrison' | transloco: { soldiers: region.garrison }
                      }}</span>
                    }
                    <span class="where" aria-hidden="true">
                      <svg viewBox="0 0 512 512">
                        <path [attr.d]="outcomeIcons[region.outcome].path" />
                      </svg>
                      <b>{{ region.name }}</b>
                      <span class="left">
                        <svg viewBox="0 0 512 512"><path [attr.d]="icons.army.path" /></svg>
                        {{ region.garrison }}
                      </span>
                    </span>
                  </button>
                  @if (region.rebellion; as rebellion) {
                    <span class="outcome">
                      {{ region.sentence.key | transloco: region.sentence.params }}
                      @if (rebellion.wentOver; as soldiers) {
                        <small>{{ 'report.wentOver' | transloco: { soldiers } }}</small>
                      }
                    </span>
                  }
                  @for (fight of region.fights; track $index) {
                    <span class="unseen">{{
                      fight.sentence.key | transloco: fight.sentence.params
                    }}</span>
                    <span class="fight" aria-hidden="true">
                      <app-country-flag [country]="view.player" />
                      <span class="bar">
                        <span
                          class="ours"
                          [class.beaten]="!fight.won"
                          [style.flex-grow]="fight.ours"
                          >{{ fight.sides.ours }}
                          @if (fight.partisans === 'ours') {
                            <span class="partisans-mark"
                              ><svg viewBox="0 0 512 512">
                                <path [attr.d]="icons.partisans.path" /></svg
                            ></span>
                          }
                          @if (fight.fort?.side === 'ours') {
                            <span class="fort-mark"
                              ><svg viewBox="0 0 512 512"><path [attr.d]="icons.fort.path" /></svg
                              >{{ fight.fort?.level }}</span
                            >
                          }
                        </span>
                        <span
                          class="foes"
                          [class.beaten]="fight.won"
                          [style.flex-grow]="fight.foes"
                        >
                          @if (fight.fort?.side === 'foes') {
                            <span class="fort-mark"
                              ><svg viewBox="0 0 512 512"><path [attr.d]="icons.fort.path" /></svg
                              >{{ fight.fort?.level }}</span
                            >
                          }
                          @if (fight.partisans === 'foes') {
                            <span class="partisans-mark"
                              ><svg viewBox="0 0 512 512">
                                <path [attr.d]="icons.partisans.path" /></svg
                            ></span>
                          }
                          {{ fight.sides.enemy }}</span
                        >
                      </span>
                      <app-country-flag [country]="fight.enemy" />
                    </span>
                    @if (fight.training; as training) {
                      <small class="training">{{
                        training.key | transloco: training.params
                      }}</small>
                    }
                  }
                  @if (region.outcome === 'joined') {
                    <app-give-back [region]="region.id" />
                  }
                </li>
              }
            </ul>
          }
          @if (view.pairs.length > 0 || view.destroyed.length > 0 || view.shifts.length > 0) {
            <ul class="world">
              @for (pair of view.pairs; track $index) {
                <li class="chip">
                  <span class="unseen">{{
                    pair.sentence.key | transloco: pair.sentence.params
                  }}</span>
                  <span class="row" aria-hidden="true">
                    <span class="part">
                      <app-country-flag [country]="pair.one.id" />{{ pair.one.name }}
                    </span>
                    <span class="part">
                      <svg [class.peace]="pair.peace" viewBox="0 0 512 512">
                        <path [attr.d]="(pair.peace ? icons.peace : icons.war).path" />
                      </svg>
                      <app-country-flag [country]="pair.other.id" />{{ pair.other.name }}
                    </span>
                  </span>
                </li>
              }
              @for (country of view.destroyed; track country.id) {
                <li class="chip">
                  <span class="unseen">{{
                    'report.destroyed' | transloco: { country: country.name }
                  }}</span>
                  <span class="row" aria-hidden="true">
                    <svg viewBox="0 0 512 512"><path [attr.d]="icons.destroyed.path" /></svg>
                    <app-country-flag class="gone" [country]="country.id" />
                    <s>{{ country.name }}</s>
                  </span>
                </li>
              }
              @for (shift of view.shifts; track shift.id) {
                <li class="chip">
                  <button
                    type="button"
                    class="on-map"
                    [title]="'report.onMap' | transloco: { region: shift.region }"
                    (click)="showRegion(shift.id)"
                  >
                    <span class="unseen">{{
                      'report.shift'
                        | transloco: { region: shift.region, country: shift.country.name }
                    }}</span>
                    <span class="row" aria-hidden="true">
                      <span class="part">
                        <svg viewBox="0 0 512 512"><path [attr.d]="icons.culture.path" /></svg>
                        {{ shift.region }}
                      </span>
                      <span class="part">
                        <app-country-flag [country]="shift.country.id" />{{ shift.country.name }}
                      </span>
                    </span>
                  </button>
                </li>
              }
            </ul>
          }
        </div>
      }
    </div>
  `,
  styleUrls: ['./card.css', './unseen.css'],
  styles: `
    /* A column, so that the card ends where the host does and its parts scroll inside it. */
    :host {
      display: flex;
      flex-direction: column;
    }
    :host([hidden]) {
      display: none;
    }
    .card {
      display: flex;
      flex-direction: column;
      min-height: 0;
      font-variant-numeric: tabular-nums;
    }
    .head {
      flex: none;
      justify-content: space-between;
    }
    /* The padding leaves room for the edges of the buttons, which reach out of their rows. */
    .parts {
      min-height: 0;
      margin-left: -6px;
      padding: 6px 6px 0;
      overflow-y: auto;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    ul + ul {
      margin-top: 10px;
      padding-top: 10px;
      border-top: 1px solid var(--border);
    }
    /* Holds its sentence, which would not scroll with a row it is not placed in. */
    li {
      position: relative;
    }
    svg {
      flex: none;
      width: 18px;
      height: 18px;
      fill: currentColor;
    }
    app-country-flag {
      width: 20px;
      height: 20px;
    }

    /* A region's own row, as it would look without being a button, with some room around to tap. */
    .on-map {
      margin: -6px;
      padding: 6px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: inherit;
      font: inherit;
      text-align: left;
      cursor: pointer;
    }
    .on-map:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }
    .chip .on-map {
      margin: 0;
      padding: 0;
      border-radius: 15px;
    }
    .land {
      font-weight: 700;
    }

    .mine {
      display: grid;
      gap: 8px;
    }
    .row {
      display: grid;
      align-items: center;
    }
    .cut .row,
    .deserters .row {
      grid-template-columns: minmax(0, 1fr) 30px minmax(0, 1fr);
      gap: 8px;
    }
    .word {
      justify-self: end;
    }
    .cut b,
    .deserters b,
    .tag {
      color: var(--war);
    }
    .declared .row {
      grid-template-columns: 30px minmax(0, 1fr) auto;
      gap: 10px;
    }
    .warning .row,
    .treaty .row,
    .rebellion .row {
      grid-template-columns: 30px minmax(0, 1fr);
      gap: 10px;
    }
    .treaty app-open-borders {
      margin-top: 8px;
    }
    .treaty[data-treaty='agreed'] .disk {
      background: var(--good);
      color: var(--on-good);
    }
    .treaty[data-treaty='closed'] .disk,
    .rebellion .disk {
      background: var(--war);
      color: var(--on-war);
    }
    /* Not the green of a region won: the garrison may yet put the rebellion down. */
    .treaty[data-treaty='refused'] .disk,
    .treaty[data-treaty='offered'] .disk,
    .rebellion.hoped .disk {
      background: color-mix(in srgb, var(--muted) 22%, transparent);
      color: var(--text);
    }
    .land,
    .rebels {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .disk {
      display: grid;
      place-items: center;
      width: 30px;
      height: 30px;
      border-radius: 50%;
    }
    .cut .disk,
    .deserters .disk,
    .warning .disk {
      background: color-mix(in srgb, var(--war) 16%, transparent);
      color: var(--war);
    }
    .declared .disk {
      background: var(--war);
      color: var(--on-war);
    }
    .who {
      display: flex;
      align-items: center;
      gap: 6px;
      font-weight: 700;
    }
    .tag {
      font-weight: 600;
    }

    /* No wider than the card, so that one long bar cuts no other row short. */
    .battles,
    .region {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
    }
    .battles {
      gap: 12px;
    }
    .region {
      gap: 6px;
    }
    .where,
    .left,
    .fight,
    .bar,
    .bar > span {
      display: flex;
      align-items: center;
    }
    .where {
      gap: 8px;
      color: var(--war);
    }
    .won .where {
      color: var(--good);
    }
    .where b {
      flex: 1;
      color: var(--text);
    }
    small {
      display: block;
      color: var(--muted);
      font-size: inherit;
    }
    .left {
      gap: 4px;
      font-size: 17px;
      font-weight: 700;
    }
    .fight {
      gap: 7px;
    }
    .bar {
      flex: 1;
      min-width: 0;
      height: 26px;
      border-radius: 7px;
      overflow: hidden;
      /* Two garrisons with their strengths and a fort fit a 320 px phone. */
      font-size: clamp(10.5px, 3.4vw, 15px);
      font-weight: 700;
      white-space: nowrap;
    }
    /* Grows by its soldiers from nothing, and never below its number. */
    .bar > span {
      flex: 0 0 0;
      gap: min(6px, 1.2vw);
      padding: 0 min(8px, 1.6vw);
    }
    .ours {
      background: var(--good);
      color: var(--on-good);
    }
    .foes {
      justify-content: flex-end;
      background: var(--war);
      color: var(--on-war);
    }
    /* The fort's tower and level, smaller than the soldiers and set apart from them. */
    .fort-mark,
    .partisans-mark {
      display: inline-flex;
      align-items: center;
      gap: 1px;
      padding: 0 4px;
      border-radius: 4px;
      background: rgb(0 0 0 / 18%);
      font-size: 0.8em;
    }
    .fort-mark svg,
    .partisans-mark svg {
      width: 12px;
      height: 12px;
    }
    .ours.beaten {
      background: color-mix(in srgb, var(--good) 22%, transparent);
      color: var(--text);
    }
    .foes.beaten {
      background: color-mix(in srgb, var(--war) 22%, transparent);
      color: var(--text);
    }

    .world {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .chip .row,
    .part {
      display: flex;
      align-items: center;
      gap: 5px;
    }
    /* What does not fit a narrow card beside the first country takes a line of its own. */
    .chip .row {
      flex-wrap: wrap;
      padding: 4px 7px;
      border: 1px solid var(--border);
      border-radius: 15px;
    }
    .chip svg {
      width: 16px;
      height: 16px;
      color: var(--muted);
    }
    .chip .peace {
      color: var(--good);
    }
    .gone {
      filter: grayscale(1);
      opacity: 0.6;
    }
    s {
      color: var(--muted);
    }
  `,
  host: {
    role: 'status',
    '[hidden]': '!report()',
    // Only while the card holds the focus: an Escape meant for a dialog or the menu leaves it open.
    '(keydown.escape)': 'closed.emit()',
  },
})
export class TurnReport {
  private readonly world = inject(WorldStore);
  private readonly game = inject(GameStore);
  private readonly preferences = inject(Preferences);
  private readonly selection = inject(SelectionStore);
  private readonly move = inject(MoveStore);

  readonly report = input.required<Report | undefined>();
  readonly closed = output();

  protected readonly icons = ICONS;
  protected readonly outcomeIcons = {
    captured: ICONS.captured,
    returned: ICONS.partisans,
    joined: ICONS.partisans,
    repelled: ICONS.repelled,
    held: ICONS.held,
    lost: ICONS.lost,
    crushed: ICONS.repelled,
    givenBack: ICONS.peace,
    gaveBack: ICONS.peace,
  } as const satisfies Record<RegionBattles['outcome'], Icon>;

  /** The report's parts as the card shows them, in the player's language. */
  protected readonly view = computed(() => {
    const report = this.report();
    const state = this.game.state();
    if (!report || !state) return undefined;
    const player = state.country;
    const world = this.world.loaded()?.world;
    const language = this.preferences.language();
    const grouped = new Intl.NumberFormat(language);
    const percent = new Intl.NumberFormat(language, { style: 'percent' });
    const decimal = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
    const side = (soldiers: number, strength: number) =>
      grouped.format(soldiers) + (strength === 1 ? '' : ` ×${decimal.format(strength)}`);
    const named = (id: CountryId): Country => ({
      id,
      name: world?.countries.get(id)?.names[language] ?? id,
    });

    const fightOf = (battle: Battle, people?: 'Partisans' | 'Rebels'): Fight => {
      const attacked = battle.attacker === player;
      const [ours, foes, left, ourStrength, foeStrength] = attacked
        ? [
            battle.attackers,
            battle.defenders,
            battle.attackersLeft,
            battle.attackerStrength,
            battle.defenderStrength,
          ]
        : [
            battle.defenders,
            battle.attackers,
            battle.defendersLeft,
            battle.defenderStrength,
            battle.attackerStrength,
          ];
      const sides = {
        ours: side(ours, ourStrength),
        enemy: side(foes, foeStrength),
        survived: grouped.format(left),
      };
      const partisans = people && (attacked ? 'ours' : 'foes');
      const key = `report.sides${partisans === 'ours' ? 'Our' : ''}${people ?? ''}`;
      return {
        enemy: attacked ? battle.defender : battle.attacker,
        ours,
        foes,
        won: attacked === battle.captured,
        sides,
        training: trainingLine(battle, attacked, people !== undefined, grouped),
        fort:
          battle.fort > 0 ? { level: battle.fort, side: attacked ? 'foes' : 'ours' } : undefined,
        partisans,
        sentence:
          battle.fort > 0
            ? { key: `${key}Fort`, params: { ...sides, fort: String(battle.fort) } }
            : { key, params: sides },
      };
    };
    // In the order the first fight for each region was fought, the risings after the battles.
    const fought = new Map<
      RegionId,
      { wasOurs: boolean; last: Fight; fights: Fight[]; rebels?: RebelBattle }
    >();
    const all: {
      battle: Battle;
      people?: 'Partisans' | 'Rebels';
      rebels?: RebelBattle;
    }[] = [
      ...report.battles.map((battle) => ({ battle })),
      ...report.risings.map((battle) => ({ battle, people: 'Partisans' as const })),
      ...report.rebelBattles.map((battle) => ({
        battle,
        people: 'Rebels' as const,
        rebels: battle,
      })),
    ];
    for (const { battle, people, rebels } of all) {
      const before = fought.get(battle.region);
      const last = fightOf(battle, people);
      fought.set(battle.region, {
        wasOurs: before?.wasOurs ?? battle.defender === player,
        last,
        fights: [...(before?.fights ?? []), last],
        ...(rebels && { rebels }),
      });
    }
    const regions = [...fought].map(([id, { wasOurs, last, fights, rebels }]): RegionBattles => {
      const name = world?.regions.get(id)?.names[language] ?? id;
      // The player's partisans take back what the turn's battles may have lost first, or win for
      // the player a region that likes it best and was not the player's as the turn or the game
      // began.
      const partisansWon = last.won && last.partisans === 'ours';
      const ours = wasOurs || world?.ownership.get(id) === player;
      const kept = wasOurs ? (last.won ? 'held' : 'lost') : last.won ? 'captured' : 'repelled';
      const outcome = rebels
        ? rebellionOutcome(rebels, player, state.ownership[id] === player)
        : partisansWon
          ? ours
            ? 'returned'
            : 'joined'
          : kept;
      const won = last.won || outcome === 'givenBack';
      return {
        id,
        name,
        outcome,
        won,
        rebellion: rebels && {
          wentOver: rebels.wentOver > 0 ? grouped.format(rebels.wentOver) : undefined,
        },
        sentence: {
          key: rebels ? `report.rebels.${outcome}` : `report.${outcome}`,
          params: { region: name, country: named(last.enemy).name },
        },
        // Not the survivors of the last battle: a detachment may have marched in or out since.
        garrison: grouped.format(won && outcome !== 'gaveBack' ? (state.army[id] ?? 0) : 0),
        fights,
      };
    });

    const pair = (peace: boolean, one: Country, other: Country): Pair => ({
      peace,
      one,
      other,
      sentence: peace
        ? { key: 'report.peace', params: { one: one.name, other: other.name } }
        : { key: 'report.war', params: { country: one.name, enemy: other.name } },
    });
    return {
      player,
      cuts: report.cuts.map(({ line, from, to }) => ({
        line,
        icon: line === 'training' ? ICONS.army : ICONS[line],
        from: percent.format(from / SHARES_LIMIT),
        to: percent.format(to / SHARES_LIMIT),
      })),
      deserters: report.deserters > 0 ? grouped.format(report.deserters) : undefined,
      declared: report.declarations
        .filter(({ enemy }) => enemy === player)
        .map(({ country }) => named(country)),
      warnings: report.warnings.map(({ country, chance }) => ({
        country: named(country),
        chance: percent.format(chance),
      })),
      treaties: [
        ...report.closed.map((country) => ({ country, kind: 'closed' as const })),
        ...report.answers.map(({ country, agreed }) => ({
          country,
          kind: agreed ? ('agreed' as const) : ('refused' as const),
        })),
        ...report.offered.map((country) => ({ country, kind: 'offered' as const })),
      ].map(({ country, kind }) => ({
        country: named(country),
        kind,
        open: kind === 'agreed' || kind === 'offered',
      })),
      regions,
      brokenOff: report.brokenOff.map(({ region, country, holder, orphaned }) => ({
        id: region,
        region: world?.regions.get(region)?.names[language] ?? region,
        holder,
        sentence: orphaned
          ? { key: 'report.rebellionOrphaned', params: { country: named(country).name } }
          : { key: 'report.rebellionTaken', params: { country: named(holder).name } },
      })),
      rebellions: report.rebellions.map(({ region, country, holder }) => ({
        id: region,
        region: world?.regions.get(region)?.names[language] ?? region,
        ours: country === player,
        holder: named(holder),
        country: named(country),
      })),
      pairs: [
        ...report.declarations
          .filter(({ enemy }) => enemy !== player)
          .map(({ country, enemy }) => pair(false, named(country), named(enemy))),
        ...report.peace.map(([one, other]) => pair(true, named(one), named(other))),
      ],
      destroyed: report.destroyed.map(named),
      shifts: report.shifts.map(({ region, country }) => ({
        id: region,
        region: world?.regions.get(region)?.names[language] ?? region,
        country: named(country),
      })),
    };
  });

  /** Ends a move in the making too, whose targets the map would highlight instead. */
  protected showRegion(region: RegionId): void {
    this.move.cancel();
    this.selection.showRegion(region);
    this.closed.emit();
  }
}

/** What the battle of a rebellion came to for `player`, who holds the region now when `ours`. */
function rebellionOutcome(
  { attacker, captured, returned }: RebelBattle,
  player: CountryId,
  ours: boolean,
): RegionBattles['outcome'] {
  if (attacker === player) return captured ? (ours ? 'joined' : 'gaveBack') : 'crushed';
  if (!captured) return 'held';
  return returned ? 'givenBack' : 'lost';
}

/**
 * The levels the armies of `battle` were trained to, the player's first: of the garrison alone
 * against the `people` of its region up in arms, and nothing between two armies without any.
 */
function trainingLine(
  battle: Battle,
  attacked: boolean,
  people: boolean,
  whole: Intl.NumberFormat,
): Sentence | undefined {
  const { attackerTraining, defenderTraining } = battle;
  if (attackerTraining === 0 && defenderTraining === 0) return undefined;
  const attacker = whole.format(Math.round(attackerTraining));
  const defender = whole.format(Math.round(defenderTraining));
  if (people) {
    return attacked
      ? { key: 'report.trainingEnemy', params: { enemy: defender } }
      : { key: 'report.trainingOurs', params: { ours: defender } };
  }
  const [ours, enemy] = attacked ? [attacker, defender] : [defender, attacker];
  return { key: 'report.training', params: { ours, enemy } };
}
