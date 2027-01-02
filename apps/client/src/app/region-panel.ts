import { Component, computed, inject, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ALLIANCE,
  allianceOf,
  alliesOf,
  armiesAbroad,
  attitudesIn,
  BORDERS_PAUSE,
  borderShare,
  bordersOf,
  budget,
  countryTotals,
  cultureAfter,
  defenderStrength,
  disbandable,
  enemies,
  fortLevel,
  freeTreasury,
  isContested,
  isFighting,
  isGuarding,
  knownArmiesAbroad,
  knownGarrison,
  knownTraining,
  knownWarChance,
  MAX_FORT_LEVEL,
  mayRebel,
  mayVisit,
  missionCost,
  mustered,
  nationsIn,
  nextFort,
  orderedOut,
  orderTargets,
  ranking,
  rebelOdds,
  rebelsOf,
  recruitable,
  relationsBetween,
  relationsLevel,
  relationsReasons,
  tradePartners,
  trainingAfter,
  turnsToPeace,
  uprising,
  welfareAfter,
  welfarePart,
  battleOdds,
  ownSoldiers,
} from '@strategist/core';
import type {
  CountryId,
  Defence,
  GameState,
  RegionId,
  RelationsReason,
  World,
} from '@strategist/core';

import { oddsText } from './battle-odds';
import { CallAnswer } from './call-answer';
import { CallButton } from './call-button';
import { CountryFlag } from './country-flag';
import { GameStore } from './game';
import { GiveBack } from './give-back';
import { ICONS } from './icons';
import { MakePeace } from './make-peace';
import { MoveStore } from './move';
import { PetitionAnswer } from './petition-answer';
import { Petitions } from './petitions';
import type { PetitionTold } from './petitions';
import { Preferences } from './preferences';
import { RecruitStore } from './recruit';
import { SelectionStore } from './selection';
import { signed, tenths } from './signed';
import { TreatyButton } from './treaty-button';
import { WorldStore } from './world';

type TabId = 'country' | 'people' | 'army' | 'defence';

/** A button that opens the facts behind its number. */
interface Tab {
  readonly id: TabId;
  /** None for the country, which its flag stands for. */
  readonly icon?: string;
  /** The translation key of what the number is. */
  readonly name: string;
  /** None for a garrison nobody has seen. */
  readonly value: string | undefined;
  /** What stands under the number in place of its name: the fort's levels or a sighting's turn. */
  readonly mark?: 'fort' | 'sighted' | undefined;
  /** How many of the player's orders the tab holds, each with its ✕. */
  readonly ordered?: number;
}

/**
 * The selected region in a game, in the player's language: its name, `At war` for a country at war
 * with the player, the partisans that rise there, the rebels with their chance to win or the
 * chance that its people rebel, and four tabs, each a number with its facts above them while it is
 * open. One tab is always open, the country at first, and stays open from region to region. The
 * country's tab has its reputation, its welfare and its culture with what a turn does to each, its
 * relations with the player and each reason for them, the chance that it attacks the player where
 * their spies see it, their alliance and their open borders or the turns to a new one of either,
 * their trade, the turns to peace, its other wars and its other allies; the people's the part of a foreign region's border that is
 * with the player, its largest nations and the player's, and the attitudes towards the countries
 * they like best and towards the player;
 * the army's the garrison, the armies of others there, that fight for it, guard it or leave, the
 * training of
 * its country's army as far as the player knows it, the orders and the recruitment or the
 * disbanding; the defence's the fort and the factors of a defender's strength. Under the tabs come
 * the player's actions: `Move`, `Recruit`, `Disband` and `Fortify` with the next level's price and
 * strength, disabled while the free treasury does not pay for it, or `Make peace` once the country
 * agrees to it, or what the player's one mission may do there with its cost, what `TreatyButton`
 * gives for open borders and an alliance with the country, or `Give back` for a region that has just joined the
 * player. A country that calls for the player's help, waits for the help pledged or asks to join the
 * player has that above all, with who stands there and the buttons of `CallAnswer` or of
 * `PetitionAnswer`; one the player may call has the
 * `CallButton`. Hidden while no region is selected.
 */
@Component({
  selector: 'app-region-panel',
  imports: [
    CallAnswer,
    CallButton,
    CountryFlag,
    GiveBack,
    MakePeace,
    PetitionAnswer,
    TranslocoPipe,
    TreatyButton,
  ],
  template: `
    @if (details(); as details) {
      <div class="card">
        <div class="head">
          <p class="region">{{ details.region }}</p>
          @if (details.turnsToPeace !== undefined) {
            <span class="war">{{ 'panel.atWar' | transloco }}</span>
          }
          <button
            type="button"
            class="close"
            [attr.aria-label]="'panel.close' | transloco"
            (click)="close()"
          >
            ✕
          </button>
        </div>
        @if (!details.moving && details.call; as call) {
          <div class="call">
            @for (line of call.lines; track line.key) {
              <p>{{ line.key | transloco: line.params }}</p>
            }
            <p class="sides">
              {{ 'call.armies' | transloco }}
              @for (side of call.sides; track side.id) {
                <span>
                  <app-country-flag [country]="side.id" /><span class="unseen">{{
                    side.name
                  }}</span>
                  {{ side.place }}
                </span>
              }
            </p>
            <app-call-answer [country]="details.owner" />
            <app-petition-answer [country]="details.owner" />
          </div>
        }
        <!-- Out of the way while a march needs its target picked on the map. -->
        <div id="region-details" class="details" [hidden]="details.moving">
          @switch (tab()) {
            @case ('country') {
              <dl>
                <div class="country">
                  <dt>{{ 'panel.country' | transloco }}</dt>
                  <dd>{{ details.country }}</dd>
                </div>
                <div class="reputation">
                  <dt>{{ 'panel.reputation' | transloco }}</dt>
                  <dd>{{ details.reputation }}</dd>
                </div>
                <div class="welfare">
                  <dt>{{ 'panel.welfare' | transloco }}</dt>
                  <dd>{{ details.welfare.key | transloco: details.welfare.params }}</dd>
                </div>
                <div class="culture">
                  <dt>{{ 'panel.culture' | transloco }}</dt>
                  <dd>{{ details.culture.key | transloco: details.culture.params }}</dd>
                </div>
                @if (details.relations; as relations) {
                  <div class="relations">
                    <dt>{{ 'panel.relations' | transloco }}</dt>
                    <dd>{{ relations.level | transloco }} {{ relations.value }}</dd>
                  </div>
                  @for (reason of relations.reasons; track reason.kind) {
                    <div class="reason" [class.against]="reason.against">
                      <dt>{{ reason.key | transloco: reason.params }}</dt>
                      <dd>{{ reason.value }}</dd>
                    </div>
                  }
                }
                @if (details.warChance; as chance) {
                  <div class="war-chance">
                    <dt>{{ 'panel.mayDeclareWar' | transloco }}</dt>
                    <dd>{{ 'panel.aTurn' | transloco: { chance } }}</dd>
                  </div>
                }
                @if (details.alliance === 'stands') {
                  <div class="alliance">
                    <dt>{{ 'panel.alliance' | transloco }}</dt>
                    <dd>{{ 'panel.allianceStands' | transloco }}</dd>
                  </div>
                } @else if (details.alliance; as turns) {
                  <div class="alliance-pause">
                    <dt>{{ 'panel.turnsToAlliance' | transloco }}</dt>
                    <dd>{{ turns }}</dd>
                  </div>
                }
                @if (details.treaty === 'open') {
                  <div class="borders">
                    <dt>{{ 'panel.borders' | transloco }}</dt>
                    <dd>{{ 'panel.bordersOpen' | transloco }}</dd>
                  </div>
                } @else if (details.treaty; as turns) {
                  <div class="pause">
                    <dt>{{ 'panel.turnsToTreaty' | transloco }}</dt>
                    <dd>{{ turns }}</dd>
                  </div>
                }
                @if (details.trade; as trade) {
                  <div class="trade">
                    <dt>{{ 'panel.trade' | transloco }}</dt>
                    <dd>{{ trade }}</dd>
                  </div>
                }
                @if (details.refusesPeace) {
                  <div class="peace">
                    <dt>{{ 'panel.refusesPeace' | transloco }}</dt>
                  </div>
                } @else if (details.turnsToPeace; as turns) {
                  <div class="peace">
                    <dt>{{ 'panel.turnsToPeace' | transloco }}</dt>
                    <dd>{{ turns }}</dd>
                  </div>
                }
                @if (details.assaulting) {
                  <div class="assault">
                    <dt>{{ 'panel.assault' | transloco }}</dt>
                  </div>
                }
                @if (details.wars.length > 0) {
                  <div class="wars">
                    <dt>{{ 'panel.wars' | transloco }}</dt>
                    <dd>
                      @for (enemy of details.wars; track enemy.id) {
                        <span class="enemy">
                          <app-country-flag [country]="enemy.id" />{{ enemy.name }}
                        </span>
                      }
                    </dd>
                  </div>
                }
                @if (details.allies.length > 0) {
                  <div class="allies">
                    <dt>{{ 'panel.allies' | transloco }}</dt>
                    <dd>
                      @for (ally of details.allies; track ally.id) {
                        <span class="ally">
                          <app-country-flag [country]="ally.id" />{{ ally.name }}
                        </span>
                      }
                    </dd>
                  </div>
                }
              </dl>
            }
            @case ('people') {
              <dl>
                <div class="population">
                  <dt>{{ 'panel.population' | transloco }}</dt>
                  <dd>{{ details.population }}</dd>
                </div>
                @if (details.border; as border) {
                  <div class="border">
                    <dt>{{ 'panel.borderWithUs' | transloco }}</dt>
                    <dd>{{ border }}</dd>
                  </div>
                }
                <div class="nations">
                  <dt>{{ 'panel.nations' | transloco }}</dt>
                </div>
                @for (nation of details.nations; track nation.id) {
                  <div class="nation">
                    <dt>
                      @if (nation.id) {
                        <app-country-flag [country]="nation.id" />
                      }
                      {{ nation.name ?? ('panel.otherNations' | transloco) }}
                    </dt>
                    <dd>
                      <span class="bar">
                        <span
                          [style.width.%]="nation.percent"
                          [style.background]="nation.colour"
                        ></span>
                      </span>
                      {{ nation.value }}
                    </dd>
                  </div>
                }
                <div class="attitudes">
                  <dt>{{ 'panel.attitudes' | transloco }}</dt>
                  <dd>{{ 'panel.attitudeScale' | transloco }}</dd>
                </div>
                @for (attitude of details.attitudes; track attitude.id) {
                  <div class="attitude">
                    <dt><app-country-flag [country]="attitude.id" />{{ attitude.name }}</dt>
                    <dd>
                      <span class="bar">
                        <span
                          [style.width.%]="attitude.percent"
                          [style.background]="attitude.colour"
                        ></span>
                      </span>
                      {{ attitude.value }}
                    </dd>
                  </div>
                }
              </dl>
            }
            @case ('army') {
              <dl>
                <div class="garrison">
                  <dt>{{ 'panel.garrison' | transloco }}</dt>
                  <dd>{{ details.garrison?.soldiers ?? ('panel.unknown' | transloco) }}</dd>
                </div>
                @if (details.garrison?.turn; as turn) {
                  <div class="sighted">
                    <dt>{{ 'panel.sighted' | transloco }}</dt>
                    <dd>{{ 'panel.turn' | transloco: { turn } }}</dd>
                  </div>
                }
                @for (group of details.others; track group.key) {
                  <div class="others">
                    <dt>{{ group.key | transloco }}</dt>
                    @if (group.armies.length === 0) {
                      <dd>{{ 'panel.unknown' | transloco }}</dd>
                    }
                  </div>
                  @for (army of group.armies; track army.id) {
                    <div class="abroad">
                      <dt><app-country-flag [country]="army.id" />{{ army.name }}</dt>
                      <dd>{{ army.soldiers }}</dd>
                    </div>
                  }
                }
                @if (details.odds; as odds) {
                  <div class="forces">
                    <dt>{{ 'panel.forces' | transloco }}</dt>
                    <dd>{{ odds }}</dd>
                  </div>
                }
                <div class="training">
                  <dt>{{ 'panel.training' | transloco }}</dt>
                  <dd>{{ details.training.key | transloco: details.training.params }}</dd>
                </div>
                @if (details.orderedOut; as soldiers) {
                  <div class="ordered-out">
                    <dt>{{ 'panel.orderedOut' | transloco }}</dt>
                    <dd>{{ soldiers }}</dd>
                  </div>
                }
              </dl>
              @if (details.unquiet) {
                <p class="hint unquiet">{{ 'panel.unquiet' | transloco }}</p>
              }
              @for (order of details.orders; track order.to) {
                <p class="order">
                  <span class="place">{{ order.position }}.</span>
                  <span class="what">→ {{ order.target }}</span>
                  <b>{{ order.soldiers }}</b>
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
                <p class="order recruiting">
                  <span class="place" aria-hidden="true">+</span>
                  <span class="what">{{ 'panel.recruiting' | transloco }}</span>
                  <b>{{ soldiers }}</b>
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
              @if (details.disbanding; as soldiers) {
                <p class="order disbanding">
                  <span class="place" aria-hidden="true">−</span>
                  <span class="what">{{ 'panel.disbanding' | transloco }}</span>
                  <b>{{ soldiers }}</b>
                  <button
                    type="button"
                    class="call-back"
                    [attr.aria-label]="'panel.cancelDisbanding' | transloco"
                    (click)="game.disband(details.id, 0)"
                  >
                    ✕
                  </button>
                </p>
              }
            }
            @case ('defence') {
              <dl>
                @if (details.fort; as level) {
                  <div class="fort">
                    <dt>{{ 'panel.fortLevel' | transloco }}</dt>
                    <dd>
                      {{ 'panel.fortLevelOf' | transloco: { level, max: fortLevels.length } }}
                    </dd>
                  </div>
                }
                @for (factor of details.strength.factors; track factor.key) {
                  <div class="factor">
                    <dt>{{ factor.key | transloco: factor.params }}</dt>
                    <dd>{{ factor.value ?? ('panel.unknown' | transloco) }}</dd>
                  </div>
                }
                <div class="strength">
                  <dt>{{ 'panel.strength' | transloco }}</dt>
                  <dd>{{ details.strength.key | transloco: details.strength.params }}</dd>
                </div>
              </dl>
              @if (details.fortifying; as level) {
                <p class="order fortifying">
                  <span class="place" aria-hidden="true">+</span>
                  <span class="what">{{ 'panel.fortifying' | transloco: { level } }}</span>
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
            }
          }
        </div>
        @if (details.unrest; as unrest) {
          <p class="unrest" [class.threat]="details.own">
            <svg viewBox="0 0 512 512" aria-hidden="true"><path [attr.d]="unrestIcon" /></svg>
            <span>{{ unrest.key | transloco: unrest.params }}</span>
          </p>
        }
        <div class="tabs">
          @for (item of details.tabs; track item.id) {
            <button
              type="button"
              [attr.data-tab]="item.id"
              [attr.aria-pressed]="tab() === item.id"
              aria-controls="region-details"
              (click)="tab.set(item.id)"
            >
              @if (item.icon) {
                <svg viewBox="0 0 512 512" aria-hidden="true"><path [attr.d]="item.icon" /></svg>
              } @else {
                <app-country-flag [country]="details.owner" />
              }
              @if (item.value) {
                <b>{{ item.value }}</b>
              } @else {
                <b aria-hidden="true">?</b>
                <span class="unseen">{{ 'panel.unknown' | transloco }}</span>
              }
              <!-- A mark takes the place of the name, which a screen reader is told all the same. -->
              <span [class]="item.mark ? 'unseen' : 'caption'">{{ item.name | transloco }}</span>
              @if (item.mark === 'fort') {
                <span class="levels" aria-hidden="true">
                  @for (level of fortLevels; track level) {
                    <span [class.built]="level <= details.fort"></span>
                  }
                </span>
              } @else if (item.mark === 'sighted') {
                <span class="caption">{{
                  'panel.turn' | transloco: { turn: details.garrison?.turn }
                }}</span>
              }
              @if (item.ordered) {
                <span class="badge">
                  <span class="unseen">{{ 'panel.ordered' | transloco }}</span>
                  {{ item.ordered }}
                </span>
              }
            </button>
          }
        </div>
        @if (details.moving) {
          <p class="hint">{{ 'move.hint' | transloco }}</p>
          <div class="actions">
            <button type="button" (click)="move.cancel()">{{ 'move.cancel' | transloco }}</button>
          </div>
        } @else if (
          details.canMove || details.canRecruit || details.canDisband || details.nextFort
        ) {
          <div class="actions">
            @if (details.canMove) {
              <button type="button" class="move" (click)="move.start(details.id)">
                {{ (details.besieging ? 'panel.withdraw' : 'panel.move') | transloco }}
              </button>
            }
            @if (details.canRecruit) {
              <button type="button" (click)="recruiting.start(details.id)">
                {{ 'panel.recruit' | transloco }}
              </button>
            }
            @if (details.canDisband) {
              <button type="button" (click)="recruiting.start(details.id, 'disband')">
                {{ 'panel.disband' | transloco }}
              </button>
            }
            @if (details.nextFort; as next) {
              <button
                type="button"
                class="fortify"
                [attr.aria-label]="'panel.fortifyTo' | transloco: next"
                [disabled]="!next.affordable"
                (click)="game.fortify(details.id)"
              >
                {{ 'panel.fortify' | transloco }}
                <small>{{ next.shortPrice }} → ×{{ next.strength }}</small>
              </button>
            }
          </div>
        }
        @if (details.mission || details.treaty === 'open' || details.alliance === 'stands') {
          <div class="actions">
            @if (details.mission; as mission) {
              <button type="button" class="mission" (click)="game.setMission(mission.to)">
                {{ mission.key | transloco }}
                <small>{{ mission.note.key | transloco: mission.note.params }}</small>
              </button>
            }
            <app-treaty-button treaty="borders" [country]="details.owner" />
            <app-treaty-button treaty="alliance" [country]="details.owner" />
          </div>
        }
        <app-call-button [country]="details.owner" />
        <app-give-back class="give-back" [region]="details.id" />
        <app-make-peace [country]="details.owner" />
      </div>
    }
  `,
  styleUrls: ['./card.css', './unseen.css'],
  styles: `
    :host {
      display: block;
      width: min(360px, 100%);
    }
    :host([hidden]),
    [hidden] {
      display: none;
    }
    p,
    dl,
    dd {
      margin: 0;
    }
    svg {
      flex: none;
      width: 18px;
      height: 18px;
      fill: currentColor;
    }
    app-country-flag {
      width: 16px;
      height: 16px;
    }
    .region {
      flex: 1;
      font-weight: 600;
      font-size: 17px;
      line-height: 1.2;
    }
    .war {
      flex: none;
      padding: 0 6px;
      border-radius: 4px;
      background: var(--war);
      color: var(--on-war);
      font-size: 12px;
      font-weight: 600;
    }
    /* All but the ✕ buttons, which stand under the panel's own, keeps as clear of the right edge as
       of the left. */
    dl,
    .unrest,
    .tabs,
    .actions,
    .give-back {
      margin-right: 6px;
    }
    .details {
      margin-top: 4px;
      font-variant-numeric: tabular-nums;
    }
    dl > div {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 1px 0;
    }
    dt {
      color: var(--muted);
    }
    dd {
      text-align: right;
    }
    dd,
    b {
      font-weight: 600;
    }
    .reason {
      font-size: min(14px, 3.9vw);
    }
    .reason dt {
      padding-left: 14px;
    }
    .reason dd {
      flex: none;
      color: var(--good);
    }
    .reason.against dd {
      color: var(--war);
    }
    .war-chance dd {
      flex: none;
    }
    .wars dd {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0 10px;
    }
    .ally,
    .enemy,
    .abroad dt,
    .nation dt,
    .nation dd,
    .attitude dt,
    .attitude dd,
    .sides > span {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    /* The same width for every name, so that the bars start in one line. */
    .nation dt,
    .attitude dt {
      flex: none;
      width: 46%;
      color: var(--text);
    }
    .nation dd,
    .attitude dd {
      flex: 1;
      justify-content: space-between;
      white-space: nowrap;
    }
    .bar {
      flex: 1;
      max-width: calc(100% - 52px);
    }
    .bar span {
      display: block;
      min-width: 3px;
      height: 8px;
      border-radius: 4px;
    }
    .strength {
      margin-top: 2px;
      border-top: 1px solid var(--border);
    }
    .order {
      display: flex;
      align-items: center;
      gap: 6px;
      min-height: 34px;
    }
    .place {
      flex: none;
      min-width: 16px;
      color: var(--muted);
      font-size: 13px;
    }
    .what {
      flex: 1;
    }
    .unrest {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 8px;
      padding: 5px 10px;
      border-radius: 8px;
      background: color-mix(in srgb, var(--muted) 16%, transparent);
      font-size: min(14px, 3.9vw);
    }
    .unrest.threat {
      background: color-mix(in srgb, var(--war) 12%, transparent);
    }
    .threat svg {
      color: var(--war);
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
      flex: none;
      min-width: 32px;
      min-height: 32px;
      line-height: 1;
    }
    .tabs {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      margin-top: 8px;
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
    }
    .tabs button {
      position: relative;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      min-width: 0;
      padding: 6px 1px 5px;
      border: 0;
      border-radius: 0;
      /* Four numbers fit a 320 px phone at 13 px. */
      font-size: min(15px, 4.1vw);
      line-height: 1.2;
      white-space: nowrap;
    }
    .tabs button + button {
      border-left: 1px solid var(--border);
    }
    .tabs app-country-flag {
      width: 18px;
      height: 18px;
    }
    .caption {
      color: var(--muted);
      font-size: min(12px, 3.4vw);
      font-weight: 400;
      text-transform: lowercase;
    }
    .tabs [aria-pressed='true'] {
      background: var(--accent);
      color: var(--on-accent);
    }
    [aria-pressed='true'] .caption {
      color: inherit;
    }
    .levels {
      display: flex;
      align-items: center;
      gap: 3px;
      height: 14px;
    }
    .levels span {
      box-sizing: border-box;
      width: 9px;
      height: 9px;
      border: 1.5px solid currentColor;
      border-radius: 2px;
    }
    .levels .built {
      background: currentColor;
    }
    .badge {
      position: absolute;
      top: 3px;
      right: 4px;
      min-width: 16px;
      box-sizing: border-box;
      padding: 0 4px;
      border-radius: 8px;
      background: var(--accent);
      color: var(--on-accent);
      font-size: 11px;
      line-height: 16px;
    }
    [aria-pressed='true'] .badge {
      background: var(--on-accent);
      color: var(--accent);
    }
    /* Before the facts, since it waits for the player. */
    .call {
      display: grid;
      gap: 6px;
      margin: 4px 6px 8px 0;
      padding-bottom: 8px;
      border-bottom: 1px solid var(--border);
      font-size: 14px;
    }
    .sides {
      display: flex;
      flex-wrap: wrap;
      gap: 2px 12px;
      color: var(--muted);
    }
    .sides > span {
      color: var(--text);
      font-weight: 600;
    }
    .give-back {
      display: block;
    }
    app-call-button,
    app-make-peace {
      margin: 8px 6px 0 0;
    }
    /* On the lowest screens a panel full of news scrolls, above the turn bar and clear of the top. */
    .card {
      max-height: calc(100dvh - 84px);
      overflow-y: auto;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 8px;
    }
    /* Three actions fit a 320 px phone at 13.5 px; a fourth, or a wider font, starts a new row. */
    .actions app-treaty-button {
      flex: 1 1 0;
    }
    .actions button {
      flex: 1 1 0;
      min-height: 44px;
      padding: 3px 4px;
      font-size: min(15px, 4.2vw);
      line-height: 1.2;
    }
    small {
      display: block;
      color: var(--muted);
      font-size: min(12px, 3.4vw);
      font-weight: 500;
      white-space: nowrap;
    }
    .actions .move {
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
    .tabs button:focus-visible {
      outline-color: var(--text);
      outline-offset: -2px;
    }
    .hint {
      margin-top: 8px;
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
  private readonly petitions = inject(Petitions);
  protected readonly recruiting = inject(RecruitStore);
  protected readonly unrestIcon = ICONS.partisans.path;
  protected readonly fortLevels = Array.from({ length: MAX_FORT_LEVEL }, (_, index) => index + 1);
  protected readonly tab = signal<TabId>('country');

  protected readonly details = computed(() => {
    const loaded = this.world.loaded();
    const state = this.game.state();
    const id = this.selection.selected();
    if (!loaded || !state || id === undefined) return undefined;
    const { world } = loaded;
    const region = world.regions.get(id);
    const country = world.countries.get(state.ownership[id] ?? '');
    if (!region || !country) return undefined;
    const language = this.preferences.language();
    const whole = new Intl.NumberFormat(language);
    const grouped = (count: number) => whole.format(Math.round(count));
    const compact = new Intl.NumberFormat(language, { notation: 'compact' });
    const decimal = new Intl.NumberFormat(language, { maximumFractionDigits: 2 });
    const percent = new Intl.NumberFormat(language, { style: 'percent' });
    const tenthPercent = new Intl.NumberFormat(language, {
      style: 'percent',
      maximumFractionDigits: 1,
    });
    const name = (of: CountryId) => world.countries.get(of)?.names[language] ?? of;
    const own = country.id === state.country;
    const relations = own ? undefined : relationsBetween(state, state.country, country.id);
    // By the people the recruitment ordered leaves, as the treasury card counts it.
    const recruited = mustered(state);
    const partner = tradePartners(recruited, world, state.country).find(
      (other) => other.country === country.id,
    );
    const reputation = signed(state.countries[country.id]?.reputation ?? 0, language);
    const people = state.population[id] ?? 0;
    const garrison = knownGarrison(state, id);
    const soldiers = garrison && grouped(garrison.soldiers);
    const ordered = orderedOut(state, id);
    // Numbered by their place in the whole queue, which is the order they run in.
    const orders = state.orders.flatMap(({ from, to, size }, index) =>
      from === id
        ? [
            {
              to,
              position: index + 1,
              target: world.regions.get(to)?.names[language] ?? to,
              soldiers: grouped(size),
            },
          ]
        : [],
    );
    const recruits = state.recruits[id];
    const disbanding = state.disbanding[id];
    const odds = ownSoldiers(state, id) > 0 ? battleOdds(state, id) : undefined;
    const fort = fortLevel(state, id);
    const training = knownTraining(state, country.id);
    const warChance = knownWarChance(state, world, country.id);
    // Without the training of an army nobody has seen the other factors are the least it can be.
    const strength = strengthOf(
      defenderStrength(state, id, fort, training?.level ?? 0),
      fort,
      training,
      decimal,
    );
    const fortifying = state.fortifying.includes(id) ? fort + 1 : undefined;
    const tabs: Tab[] = [
      relations === undefined
        ? { id: 'country', name: 'panel.reputation', value: reputation }
        : { id: 'country', name: 'panel.relations', value: signed(relations, language) },
      {
        id: 'people',
        icon: ICONS.population.path,
        name: 'panel.population',
        value: compact.format(people),
      },
      {
        id: 'army',
        icon: ICONS.army.path,
        name: 'panel.garrison',
        value: soldiers,
        mark: garrison?.turn === undefined ? undefined : 'sighted',
        // A region either recruits or disbands.
        ordered: orders.length + (recruits || disbanding ? 1 : 0),
      },
      {
        id: 'defence',
        icon: ICONS.fort.path,
        name: 'panel.defence',
        value: `×${strength.params.strength}${training ? '' : '+'}`,
        mark: fort > 0 ? 'fort' : undefined,
        ordered: fortifying ? 1 : 0,
      },
    ];
    return {
      id,
      region: region.names[language],
      country: country.names[language],
      owner: country.id,
      own,
      tabs,
      turnsToPeace: turnsToPeace(state, country.id),
      refusesPeace: turnsToPeace(state, country.id) === Infinity,
      relations:
        relations === undefined
          ? undefined
          : {
              level: `relations.${relationsLevel(state, state.country, country.id)}`,
              value: signed(relations, language),
              reasons: reasonsOf(state, country.id, name, language),
            },
      warChance: warChance === undefined ? undefined : finePercent(warChance, language),
      treaty: own ? undefined : treatyWith(state, country.id),
      alliance: own ? undefined : allianceWith(state, country.id),
      trade: partner && signed(partner.coins, language),
      mission: mayVisit(state, world, state.country, country.id)
        ? missionAction(recruited, world, country.id, name, grouped)
        : undefined,
      reputation,
      ...levelLines(state, world, country.id, whole, language),
      wars: own
        ? []
        : enemies(state, country.id)
            .filter((enemy) => enemy !== state.country)
            .map((enemy) => ({
              id: enemy,
              name: name(enemy),
            })),
      call: requestOf(state, country.id, this.petitions.of(country.id), name, whole),
      allies: alliesOf(state, country.id)
        .filter((ally) => ally !== state.country)
        .map((ally) => ({ id: ally, name: name(ally) })),
      population: grouped(people),
      border: own ? undefined : borderLine(state, world, id, language),
      nations: shownNations(nationsIn(state, id), state.country).map(({ nation: of, part }) => ({
        id: of,
        name: of && (world.countries.get(of)?.nation[language] ?? of),
        colour: (of && world.countries.get(of)?.color) ?? 'var(--muted)',
        percent: part * 100,
        value: tenthPercent.format(part),
      })),
      attitudes: shownAttitudes(attitudesIn(state, id), state.country).map(
        ({ country: of, attitude }) => ({
          id: of,
          name: name(of),
          colour: world.countries.get(of)?.color ?? 'var(--muted)',
          percent: attitude,
          value: whole.format(Math.round(attitude)),
        }),
      ),
      garrison: garrison && { soldiers, turn: garrison.turn },
      others: othersIn(state, id, name, grouped),
      odds: odds === undefined || !isContested(state, id) ? undefined : oddsText(odds, language),
      unquiet: own && isContested(state, id),
      besieging: isFighting(state, id, state.country),
      assaulting: isAssaulting(state, country.id),
      orderedOut: ordered > 0 ? grouped(ordered) : undefined,
      orders,
      canMove: orderTargets(state, world, id).length > 0,
      moving: this.move.from() === id,
      recruiting: recruits ? grouped(recruits) : undefined,
      canRecruit: recruitable(state, id) > 0,
      disbanding: disbanding ? grouped(disbanding) : undefined,
      canDisband: disbandable(state, id) > 0,
      fort,
      strength,
      unrest:
        partisansLine(state, id, grouped) ??
        rebelsLine(state, id, name, grouped, percent) ??
        mayRebelLine(state, world, id, name, language),
      fortifying,
      nextFort: nextFortOf(state, id, grouped, compact, decimal),
    };
  });

  /** Ends a move in the making too: its hint and `Cancel` go with the panel. */
  protected close(): void {
    this.move.cancel();
    this.selection.clear();
  }
}

/**
 * The armies of others in `region` as the player knows them: those that fight for it, with none of
 * them where they are unseen, those that guard it, with their number where it is seen, and those
 * that leave it as the turn ends; a group without an army is left out.
 */
function othersIn(
  state: GameState,
  region: RegionId,
  name: (country: CountryId) => string,
  grouped: (count: number) => string,
): { key: string; armies: { id: CountryId; name: string; soldiers: string }[] }[] {
  const known = knownArmiesAbroad(state, region);
  const armiesOf = (stands: (country: CountryId) => boolean) =>
    Object.keys(armiesAbroad(state, region))
      .filter(stands)
      .map((id) => ({ id, name: name(id), soldiers: known ? grouped(known[id] ?? 0) : '?' }));
  const fights = (country: CountryId) => isFighting(state, region, country);
  const guards = (country: CountryId) => isGuarding(state, region, country);
  const guarding = armiesOf(guards);
  const leaving = known ? armiesOf((country) => !fights(country) && !guards(country)) : [];
  return [
    ...(isContested(state, region)
      ? [{ key: 'panel.battle', armies: known ? armiesOf(fights) : [] }]
      : []),
    ...(guarding.length > 0 ? [{ key: 'panel.guards', armies: guarding }] : []),
    ...(leaving.length > 0 ? [{ key: 'panel.leaving', armies: leaving }] : []),
  ];
}

/**
 * Whether all that keeps `country` from peace is a battle for a region of the player's that it is
 * winning, by the soldiers there as the turn began, whatever the player has ordered since.
 */
function isAssaulting(state: GameState, country: CountryId): boolean {
  const turns = turnsToPeace(state, country) ?? 0;
  if (turns === 0 || turns === Infinity) return false;
  const begun = { ...state, orders: [], recruits: {}, disbanding: {} };
  return Object.keys(state.abroad).some(
    (region) =>
      state.ownership[region] === state.country &&
      isFighting(state, region, country) &&
      (battleOdds(begun, region) ?? 0) < 1,
  );
}

/** `part` in percent to two digits, since it may be far below a percent. */
function finePercent(part: number, language: string): string {
  return new Intl.NumberFormat(language, {
    style: 'percent',
    maximumSignificantDigits: 2,
  }).format(part);
}

/** The part of the border of `region` that is with the player's regions, if any. */
function borderLine(
  state: GameState,
  world: World,
  region: RegionId,
  language: string,
): string | undefined {
  const share = borderShare(state, world, region, state.country);
  return share > 0 ? finePercent(share, language) : undefined;
}

/** The most nations the panel names, the player's aside. */
const NAMED_NATIONS = 3;

/** The least part of a region's people the panel tells: a smaller one would read 0 %. */
const LEAST_TOLD = 0.0005;

/**
 * The nations of a region as the panel lists them, largest first: the first `NAMED_NATIONS`, that
 * of `player` after them where it lives there and is not among them, and the rest as one of no name.
 */
export function shownNations(
  nations: ReturnType<typeof nationsIn>,
  player: CountryId,
): readonly { readonly nation?: CountryId; readonly part: number }[] {
  const named = nations.filter(
    ({ nation, part }, place) => part >= LEAST_TOLD && (place < NAMED_NATIONS || nation === player),
  );
  const others = nations
    .filter((nation) => !named.includes(nation))
    .reduce((sum, { part }) => sum + part, 0);
  return others >= LEAST_TOLD ? [...named, { part: others }] : named;
}

/** The most countries the panel lists the attitudes towards, the player's aside. */
const LISTED_ATTITUDES = 3;

/**
 * The attitudes of a region as the panel lists them, best liked first: the first
 * `LISTED_ATTITUDES`, and the one towards `player` after them when it is not among them, 0 where
 * its people hold none.
 */
export function shownAttitudes(
  attitudes: readonly Attitude[],
  player: CountryId,
): readonly Attitude[] {
  const listed = attitudes.slice(0, LISTED_ATTITUDES);
  if (listed.some(({ country }) => country === player)) return listed;
  const own = attitudes.find(({ country }) => country === player);
  return [...listed, own ?? { country: player, attitude: 0 }];
}

/** The attitude of a region's people towards a country. */
interface Attitude {
  readonly country: CountryId;
  readonly attitude: number;
}

/**
 * A defender's strength and its factors, the fort's always and the others where they are not 1.
 * The training counts as the player knows it: with the turn of an older sighting, and without a
 * value, the strength then the least it can be, for an army never seen.
 */
function strengthOf(
  defence: Defence,
  level: number,
  known: ReturnType<typeof knownTraining>,
  decimal: Intl.NumberFormat,
): Line & {
  params: { strength: string };
  factors: (Line & { value: string | undefined })[];
} {
  const times = (value: number) => `×${decimal.format(value)}`;
  const training = {
    key: known?.turn === undefined ? 'panel.trainingFactor' : 'panel.trainingFactorSeen',
    params: { turn: known?.turn ?? 0 },
  };
  const others = [
    { key: 'panel.homeFactor', params: {}, value: defence.home },
    { key: 'panel.reputation', params: {}, value: defence.reputation },
    { ...training, value: known ? defence.training : undefined },
  ].filter(({ value }) => value !== 1);
  const fort = {
    key: level > 0 ? 'panel.fortFactor' : 'panel.noFortFactor',
    params: {},
    value: defence.fort,
  };
  return {
    key: known ? 'panel.strengthIs' : 'panel.strengthAtLeast',
    params: { strength: decimal.format(defence.total) },
    factors: [fort, ...others].map(({ key, params, value }) => ({
      key,
      params,
      value: value === undefined ? undefined : times(value),
    })),
  };
}

/**
 * The next fort level of the player's `region`, with its price in full and in short and the
 * strength of a defender behind it as the language writes them, and whether the free treasury pays
 * for it; none where `nextFort` gives none.
 */
function nextFortOf(
  state: GameState,
  region: RegionId,
  grouped: (count: number) => string,
  compact: Intl.NumberFormat,
  decimal: Intl.NumberFormat,
):
  | { level: number; price: string; shortPrice: string; strength: string; affordable: boolean }
  | undefined {
  const next = nextFort(state, region);
  return (
    next && {
      level: next.level,
      price: grouped(next.price),
      shortPrice: compact.format(next.price),
      strength: decimal.format(defenderStrength(state, region, next.level).total),
      affordable: next.price <= freeTreasury(state),
    }
  );
}

/** A translation key and its values. */
interface Line {
  readonly key: string;
  readonly params: Readonly<Record<string, string | number>>;
}

/**
 * The reasons for the player's relations with `country`, each with its points, against them when
 * below 0, and an enemy the two share by name for as long as they fight it.
 */
function reasonsOf(
  state: GameState,
  country: CountryId,
  name: (country: CountryId) => string,
  language: string,
): (Line & Pick<RelationsReason, 'kind'> & { value: string; against: boolean })[] {
  const foes = enemies(state, country);
  const shared = enemies(state, state.country)
    .filter((enemy) => foes.includes(enemy))
    .map(name)
    .join(', ');
  return relationsReasons(state, state.country, country).map(({ kind, value }) => ({
    kind,
    ...(kind === 'sharedEnemy' && shared !== ''
      ? { key: 'reasons.sharedEnemyNamed', params: { enemies: shared } }
      : { key: `reasons.${kind}`, params: {} }),
    value: signed(value, language),
    against: value < 0,
  }));
}

/**
 * What a treaty of open borders with `country` has come to: it is open, or the turns before the two
 * may sign another after a refusal or a closing; nothing without either.
 */
function treatyWith(state: GameState, country: CountryId): 'open' | number | undefined {
  const borders = bordersOf(state, state.country, country);
  return borders?.kind === 'open' ? 'open' : borders && borders.since + BORDERS_PAUSE - state.turn;
}

/**
 * What `country` asks of the player or waits for: its `petition` with what it brings, its call for
 * help or the help they have pledged it, with the turns left where it waits for some; and who stands
 * there, each side by the place of its army in the world, which everyone may know.
 */
function requestOf(
  state: GameState,
  country: CountryId,
  petition: PetitionTold | undefined,
  name: (country: CountryId) => string,
  whole: Intl.NumberFormat,
): { lines: Line[]; sides: { id: CountryId; name: string; place: string }[] } | undefined {
  const lines = petition ? petitionLines(petition) : callLines(state, country, name, whole);
  if (lines.length === 0) return undefined;
  const places = new Map(ranking(state, 'army').map(({ country: id, place }) => [id, place]));
  return {
    lines,
    sides: [country, ...enemies(state, country), state.country].map((id) => ({
      id,
      name: name(id),
      place: whole.format(places.get(id) ?? 0),
    })),
  };
}

function petitionLines({ agreed, brings, params }: PetitionTold): Line[] {
  return [
    { key: agreed ? 'petition.agreed' : 'petition.asks', params },
    { key: 'petition.dowry', params },
    ...(brings === 'war' ? [{ key: 'petition.wars', params }] : []),
    { key: 'petition.liking', params },
  ];
}

function callLines(
  state: GameState,
  country: CountryId,
  name: (country: CountryId) => string,
  whole: Intl.NumberFormat,
): Line[] {
  const call = state.calls.find((other) => other.country === country);
  const pledge = state.pledges.find((other) => other.country === country);
  const help = call ?? pledge;
  if (!help) return [];
  const until = pledge?.until ?? (call?.obliged ? call.since + ALLIANCE.callTurns : undefined);
  const params = {
    enemy: name(help.enemy),
    turns: until === undefined ? '' : whole.format(until - state.turn),
    unanswered: whole.format(ALLIANCE.unanswered),
    refusing: whole.format(ALLIANCE.refusing),
    breaking: whole.format(ALLIANCE.breaking),
  };
  return [
    { key: pledge ? 'call.pledged' : call?.obliged ? 'call.ally' : 'call.neighbour', params },
  ];
}

/** The same of an alliance with `country`: it stands, or the turns before the two may sign another. */
function allianceWith(state: GameState, country: CountryId): 'stands' | number | undefined {
  const alliance = allianceOf(state, state.country, country);
  return alliance?.kind === 'standing'
    ? 'stands'
    : alliance && alliance.since + ALLIANCE.pause - state.turn;
}

/**
 * What the player may do with their one mission at `country`: send it there, move it there from
 * another, or recall it, with the country to send it to, none to recall it, and what it costs.
 */
function missionAction(
  state: GameState,
  world: World,
  country: CountryId,
  name: (country: CountryId) => string,
  grouped: (count: number) => string,
): { key: string; note: Line; to: CountryId | undefined } {
  const visited = state.missions[state.country];
  if (visited !== undefined && visited !== country) {
    const note = { key: 'panel.missionNow', params: { country: name(visited) } };
    return { key: 'panel.moveMission', note, to: country };
  }
  const coins = grouped(missionCost(budget(state, world, state.country)));
  return visited === country
    ? {
        key: 'panel.recallMission',
        note: { key: 'panel.missionSaves', params: { coins } },
        to: undefined,
      }
    : {
        key: 'panel.sendMission',
        note: { key: 'panel.missionCost', params: { coins } },
        to: country,
      };
}

/**
 * The panel's line for the partisans of `region`: how many rise as the turn ends, the player's
 * recruitment there counted, and for how many turns.
 */
function partisansLine(
  state: GameState,
  region: RegionId,
  grouped: (count: number) => string,
): Line | undefined {
  // The player's recruits leave the people before the partisans rise.
  const rising = uprising(mustered(state), region);
  return (
    rising && {
      key: 'panel.partisans',
      params: { partisans: grouped(rising.partisans), turns: rising.turns },
    }
  );
}

/**
 * The welfare and the culture of `country` and the training of its army, and what a turn of its
 * shares, and for the welfare of its wars, does to each, if anything. Of the culture of another
 * country only the level: it sets its share for culture as the turn ends. Of its training what the
 * player knows of it.
 */
function levelLines(
  state: GameState,
  world: World,
  country: CountryId,
  whole: Intl.NumberFormat,
  language: string,
): Record<'welfare' | 'culture' | 'training', { key: string; params: Record<string, unknown> }> {
  const { welfare = 0, culture = 0, training = 0 } = state.countries[country] ?? {};

  // The player's recruits are soldiers to pay by the time the turn ends.
  const recruited = mustered(state);
  const spent = budget(recruited, world, country);
  const foes = enemies(state, country).length;
  const { population, army } = countryTotals(recruited, country);
  const known = knownTraining(state, country);
  const thinned = recruited.countries[country]?.training ?? 0;
  const seen = { level: whole.format(Math.round(known?.level ?? 0)), turn: known?.turn };
  const line = (level: number, next: number) => {
    const change = tenths(next - level);
    return {
      key: change === 0 ? 'panel.levelStill' : 'panel.levelMoving',
      params: { level: whole.format(Math.round(level)), change: signed(change, language) },
    };
  };
  return {
    welfare: line(welfare, welfareAfter(welfare, welfarePart(spent), foes)),
    culture: line(
      culture,
      country === state.country ? cultureAfter(culture, spent.culture, population) : culture,
    ),
    training:
      country === state.country
        ? line(training, trainingAfter(thinned, spent.training, army))
        : known === undefined
          ? { key: 'panel.unknown', params: {} }
          : {
              key: known.turn === undefined ? 'panel.levelStill' : 'panel.trainingSeen',
              params: seen,
            },
  };
}

/**
 * The panel's line for a region up in rebellion, for the player or for which other country: its
 * militia, and the chance that it wins where the player knows the garrison it will meet and its
 * training.
 */
function rebelsLine(
  state: GameState,
  region: RegionId,
  name: (country: CountryId) => string,
  grouped: (count: number) => string,
  percent: Intl.NumberFormat,
): Line | undefined {
  // The player's recruits leave the people before the rebels rise.
  const recruited = mustered(state);
  const rebels = rebelsOf(recruited, region);
  if (!rebels) return undefined;
  const { country, militia } = rebels;
  const garrison = garrisonMet(recruited, region);
  const training = knownTraining(recruited, state.ownership[region] ?? state.country);
  const level = fortLevel(state, region) + (state.fortifying.includes(region) ? 1 : 0);
  const odds =
    garrison === undefined || !training || training.turn !== undefined
      ? undefined
      : rebelOdds(militia, garrison, defenderStrength(state, region, level, training.level).total);
  const key = country === state.country ? 'panel.rebelsForUs' : 'panel.rebels';
  const params = { country: name(country), militia: grouped(militia) };
  if (odds === undefined) return { key, params };
  // Short of a certainty the chance is never told as one.
  const shown = percent.format(odds < 1 ? Math.min(0.99, odds) : 1);
  return { key: `${key}Odds`, params: { ...params, odds: shown } };
}

/**
 * The garrison the rebels of `region` meet as the turn ends, by what the player knows: in a region
 * of theirs with their recruits, given in `recruited`, and by their marches; none for a garrison
 * their spies do not see.
 */
function garrisonMet(recruited: GameState, region: RegionId): number | undefined {
  const known = knownGarrison(recruited, region);
  if (known === undefined || known.turn !== undefined) return undefined;
  if (recruited.ownership[region] !== recruited.country) return known.soldiers;
  const joining = recruited.orders.reduce(
    (sum, { to, size }) => sum + (to === region ? size : 0),
    0,
  );
  return known.soldiers - orderedOut(recruited, region) + joining;
}

/** The panel's line for a region that may rebel: for the player or for which other country. */
function mayRebelLine(
  state: GameState,
  world: World,
  region: RegionId,
  name: (country: CountryId) => string,
  language: string,
): Line | undefined {
  const risk = mayRebel(state, world, region);
  if (!risk) return undefined;
  const chance = finePercent(risk.chance, language);
  return risk.country === state.country
    ? { key: 'panel.mayRebelForUs', params: { chance } }
    : { key: 'panel.mayRebel', params: { country: name(risk.country), chance } };
}
