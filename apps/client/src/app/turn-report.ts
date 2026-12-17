import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { Battle, CountryId, RegionId } from '@strategist/core';

import { CountryFlag } from './country-flag';
import { GameStore } from './game';
import type { Report } from './game';
import { ICONS } from './icons';
import type { Icon } from './icons';
import { Preferences } from './preferences';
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

/** A battle or a rising from the player's side. */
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
  /** The fort that stood and the side it stood with, if one did. */
  readonly fort: { readonly level: number; readonly side: Side } | undefined;
  /** The side the partisans fought on, in a rising. */
  readonly partisans: Side | undefined;
  /** The sentence of both sides, which names the fort that stood. */
  readonly sentence: Sentence;
}

/** The battles for a region in the order fought, then its rising, and what they came to. */
interface RegionBattles {
  readonly id: RegionId;
  readonly name: string;
  /**
   * Whose the region was before the first fight, and whose it is after the last: `returned` when
   * the player's partisans took back a region of the player's, as the turn or the game began, and
   * `joined` when they won one that was the player's at neither.
   */
  readonly outcome: 'captured' | 'returned' | 'joined' | 'repelled' | 'held' | 'lost';
  readonly won: boolean;
  readonly sentence: Sentence;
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
 * What the turn just ended tells the player, over the map, in marks, flags and numbers: the
 * soldiers deserted unpaid, the wars declared on the player, the rebellions for the player or in a
 * region of the player's, the battles and risings for each region under a head that tells what they
 * came to and the garrison the turn left there, each a bar of its two sides with their strengths
 * other than 1 and the partisans marked on theirs, then the other countries' wars, peace and
 * destruction, and last the regions near the player whose largest nation changed. Each row carries
 * its sentence for a screen reader.
 */
@Component({
  selector: 'app-turn-report',
  imports: [CountryFlag, TranslocoPipe],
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
          @if (view.deserters || view.declared.length > 0 || view.rebellions.length > 0) {
            <ul class="mine">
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
              @for (rebellion of view.rebellions; track rebellion.id) {
                <li class="rebellion" [class.hoped]="rebellion.ours">
                  <span class="row">
                    <span class="disk" aria-hidden="true">
                      <svg viewBox="0 0 512 512"><path [attr.d]="icons.partisans.path" /></svg>
                    </span>
                    <span>
                      <b class="land">
                        <app-country-flag [country]="rebellion.holder.id" />{{ rebellion.region }}
                        <span class="unseen">({{ rebellion.holder.name }})</span>
                      </b>
                      <span class="rebels">
                        <app-country-flag [country]="rebellion.nation.id" />{{
                          (rebellion.ours ? 'report.rebelledForUs' : 'report.rebelledAgainstUs')
                            | transloco: { nation: rebellion.nation.name }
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
                  <span class="unseen">{{
                    region.sentence.key | transloco: region.sentence.params
                  }}</span>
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
              @for (shift of view.shifts; track shift.region) {
                <li class="chip">
                  <span class="unseen">{{
                    'report.shift' | transloco: { region: shift.region, nation: shift.nation.name }
                  }}</span>
                  <span class="row" aria-hidden="true">
                    <span class="part">
                      <svg viewBox="0 0 512 512"><path [attr.d]="icons.culture.path" /></svg>
                      {{ shift.region }}
                    </span>
                    <span class="part">
                      <app-country-flag [country]="shift.nation.id" />{{ shift.nation.name }}
                    </span>
                  </span>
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
    .parts {
      min-height: 0;
      margin: 6px 6px 0 0;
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

    .mine {
      display: grid;
      gap: 8px;
    }
    .row {
      display: grid;
      align-items: center;
    }
    .deserters .row {
      grid-template-columns: minmax(0, 1fr) 30px minmax(0, 1fr);
      gap: 8px;
    }
    .word {
      justify-self: end;
    }
    .deserters b,
    .tag {
      color: var(--war);
    }
    .declared .row {
      grid-template-columns: 30px minmax(0, 1fr) auto;
      gap: 10px;
    }
    .rebellion .row {
      grid-template-columns: 30px minmax(0, 1fr);
      gap: 10px;
    }
    .rebellion .disk {
      background: var(--war);
      color: var(--on-war);
    }
    /* Not the green of a region won: the garrison may yet put the rebellion down. */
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
    .deserters .disk {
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

    .battles,
    .region {
      display: grid;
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
      font-weight: 700;
      white-space: nowrap;
    }
    /* Grows by its soldiers from nothing, and never below its number. */
    .bar > span {
      flex: 0 0 0;
      gap: 6px;
      padding: 0 8px;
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
      font-size: 12px;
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
    const decimal = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
    const side = (soldiers: number, strength: number) =>
      grouped.format(soldiers) + (strength === 1 ? '' : ` ×${decimal.format(strength)}`);
    const named = (id: CountryId): Country => ({
      id,
      name: world?.countries.get(id)?.names[language] ?? id,
    });

    const fightOf = (battle: Battle, rising: boolean): Fight => {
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
      const partisans = rising ? (attacked ? 'ours' : 'foes') : undefined;
      const key = {
        ours: 'report.sidesOurPartisans',
        foes: 'report.sidesPartisans',
        none: 'report.sides',
      }[partisans ?? 'none'];
      return {
        enemy: attacked ? battle.defender : battle.attacker,
        ours,
        foes,
        won: attacked === battle.captured,
        sides,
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
    const fought = new Map<RegionId, { wasOurs: boolean; last: Fight; fights: Fight[] }>();
    const all = [
      ...report.battles.map((battle) => ({ battle, rising: false })),
      ...report.risings.map((battle) => ({ battle, rising: true })),
    ];
    for (const { battle, rising } of all) {
      const before = fought.get(battle.region);
      const last = fightOf(battle, rising);
      fought.set(battle.region, {
        wasOurs: before?.wasOurs ?? battle.defender === player,
        last,
        fights: [...(before?.fights ?? []), last],
      });
    }
    const regions = [...fought].map(([id, { wasOurs, last, fights }]): RegionBattles => {
      const name = world?.regions.get(id)?.names[language] ?? id;
      // The player's partisans take back what the turn's battles may have lost first, or win for
      // the player a region of its nation that was not the player's as the turn or the game began.
      const partisansWon = last.won && last.partisans === 'ours';
      const ours = wasOurs || world?.ownership.get(id) === player;
      const kept = wasOurs ? (last.won ? 'held' : 'lost') : last.won ? 'captured' : 'repelled';
      const outcome = partisansWon ? (ours ? 'returned' : 'joined') : kept;
      return {
        id,
        name,
        outcome,
        won: last.won,
        sentence: {
          key: `report.${outcome}`,
          params: { region: name, country: named(last.enemy).name },
        },
        // Not the survivors of the last battle: a detachment may have marched in or out since.
        garrison: grouped.format(last.won ? (state.army[id] ?? 0) : 0),
        fights,
      };
    });

    const nationOf = (id: CountryId): Country => ({
      id,
      name: world?.countries.get(id)?.nation[language] ?? id,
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
      deserters: report.deserters > 0 ? grouped.format(report.deserters) : undefined,
      declared: report.declarations
        .filter(({ enemy }) => enemy === player)
        .map(({ country }) => named(country)),
      regions,
      rebellions: report.rebellions.map(({ region, country, holder }) => ({
        id: region,
        region: world?.regions.get(region)?.names[language] ?? region,
        ours: country === player,
        holder: named(holder),
        nation: nationOf(country),
      })),
      pairs: [
        ...report.declarations
          .filter(({ enemy }) => enemy !== player)
          .map(({ country, enemy }) => pair(false, named(country), named(enemy))),
        ...report.peace.map(([one, other]) => pair(true, named(one), named(other))),
      ],
      destroyed: report.destroyed.map(named),
      shifts: report.shifts.map(({ region, nation }) => ({
        region: world?.regions.get(region)?.names[language] ?? region,
        nation: nationOf(nation),
      })),
    };
  });
}
