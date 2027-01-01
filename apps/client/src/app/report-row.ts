import { Component, input, output, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import type { CountryId, RegionId } from '@strategist/core';

import { CountryFlag } from './country-flag';
import { GiveBack } from './give-back';
import { ICONS } from './icons';
import type { Icon } from './icons';

/** Words of the interface: a translation key and its values. */
export interface Sentence {
  readonly key: string;
  readonly params: Readonly<Record<string, string>>;
}

export interface Country {
  readonly id: CountryId;
  readonly name: string;
}

/** Whether news go the player's way, against it, or neither; it colours their icon. */
export type Tone = 'good' | 'war' | 'muted';

/** A side of a battle, the player's or the other. */
export type Side = 'ours' | 'foes';

/** A battle, a rising or a rebellion from the player's side. */
export interface Fight {
  /** The other country, named with the allies that stood by it. */
  readonly enemy: Country;
  /** The soldiers each side began with, which its part of the bar is as wide as. */
  readonly ours: number;
  readonly foes: number;
  readonly won: boolean;
  /** Whether it goes on in the next turn, neither side beaten yet. */
  readonly goesOn: boolean;
  /** The player's soldiers left after it. */
  readonly left: number;
  /** Both sides, each with its strength unless it is 1, as the language writes them. */
  readonly sides: Readonly<Record<Side, string>>;
  /** The level each side's army was trained to, but for people in arms, who have none. */
  readonly training:
    | { readonly levels: Readonly<Partial<Record<Side, string>>>; readonly sentence: Sentence }
    | undefined;
  /** The fort that stood and the side it stood with, if one did. */
  readonly fort: { readonly level: number; readonly side: Side } | undefined;
  /** The people in arms and the side they fought on, in a rising or a rebellion. */
  readonly people: { readonly kind: 'partisans' | 'rebels'; readonly side: Side } | undefined;
  /** The sentence of both sides, which names the fort that stood. */
  readonly sentence: Sentence;
}

/** What a turn brought a region, between the player and another country. */
export interface RegionNews {
  /** Tells the row from those of the other groups and the other turns. */
  readonly key: string;
  readonly region: RegionId;
  readonly name: string;
  /** Whose flag stands on the left: the player's, unless the news is between two others. */
  readonly left: CountryId;
  readonly other: Country;
  /** The player's garrison in the region as the turn ended, if the player holds it after a fight. */
  readonly garrison: string | undefined;
  /** The mark of a region whose favourite changed, and the words for it. */
  readonly heart:
    { readonly icon: Icon; readonly tone: Tone; readonly sentence: Sentence } | undefined;
  /** What the open row says in words. */
  readonly notes: readonly Sentence[];
  /** The fights for the region, in the order fought. */
  readonly fights: readonly Fight[];
  /** Whether the player may give it away: it joined them this turn, or was won for an ally. */
  readonly joined: boolean;
}

/**
 * A region in the turn report: the player on the left and the other country on the right, and
 * between them the region with its garrison or the other country's name. A tap opens it: what the
 * news means, each fight as a bar of its two sides with their strengths other than 1, the people in
 * arms and the fort marked on theirs and the training of the armies under its ends, the button that
 * shows the region on the map, and the one that gives it back.
 */
@Component({
  selector: 'app-report-row',
  imports: [CountryFlag, GiveBack, TranslocoPipe],
  template: `
    @let news = row();
    <button type="button" class="row" [attr.aria-expanded]="open()" (click)="open.set(!open())">
      <app-country-flag [country]="news.left" />
      @if (news.heart; as heart) {
        <svg class="heart" viewBox="0 0 512 512" aria-hidden="true" [attr.data-tone]="heart.tone">
          <path [attr.d]="heart.icon.path" />
        </svg>
      }
      <span class="name">{{ news.name }}</span>
      <span class="chevron"></span>
      @if (news.heart; as heart) {
        <span class="unseen">{{ heart.sentence.key | transloco: heart.sentence.params }}</span>
      }
      @if (news.garrison; as soldiers) {
        <span class="unseen"
          >{{ 'report.garrison' | transloco: { soldiers } }}, {{ news.other.name }}</span
        >
        <span class="side garrison" aria-hidden="true">
          <svg viewBox="0 0 512 512"><path [attr.d]="icons.army.path" /></svg>{{ soldiers }}
        </span>
      } @else {
        <span class="side">{{ news.other.name }}</span>
      }
      <app-country-flag [country]="news.other.id" />
    </button>
    @if (open()) {
      <div class="more">
        @for (note of news.notes; track note.key) {
          <p>{{ note.key | transloco: note.params }}</p>
        }
        @for (fight of news.fights; track $index) {
          <span class="unseen">{{ fight.sentence.key | transloco: fight.sentence.params }}</span>
          <span class="fight" aria-hidden="true">
            <span
              class="ours"
              [class.beaten]="!fight.won && !fight.goesOn"
              [style.flex-grow]="fight.ours"
              >{{ fight.sides.ours }}
              @if (fight.people?.side === 'ours') {
                <span class="partisans-mark"
                  ><svg viewBox="0 0 512 512"><path [attr.d]="icons.partisans.path" /></svg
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
              [class.beaten]="fight.won && !fight.goesOn"
              [style.flex-grow]="fight.foes"
            >
              @if (fight.fort?.side === 'foes') {
                <span class="fort-mark"
                  ><svg viewBox="0 0 512 512"><path [attr.d]="icons.fort.path" /></svg
                  >{{ fight.fort?.level }}</span
                >
              }
              @if (fight.people?.side === 'foes') {
                <span class="partisans-mark"
                  ><svg viewBox="0 0 512 512"><path [attr.d]="icons.partisans.path" /></svg
                ></span>
              }
              {{ fight.sides.foes }}</span
            >
          </span>
          @if (fight.training; as training) {
            <span class="unseen">{{
              training.sentence.key | transloco: training.sentence.params
            }}</span>
          }
          <span class="ends" aria-hidden="true">
            <span>
              @if (fight.people?.side === 'ours') {
                {{ 'report.people.' + fight.people?.kind | transloco }}
              } @else if (fight.training?.levels?.ours; as level) {
                {{ 'report.trained' | transloco: { level } }}
              }
            </span>
            <span>
              @if (fight.people?.side === 'foes') {
                {{ 'report.people.' + fight.people?.kind | transloco }}
              } @else if (fight.training?.levels?.foes; as level) {
                {{ fight.enemy.name }}, {{ 'report.trained' | transloco: { level } }}
              } @else {
                {{ fight.enemy.name }}
              }
            </span>
          </span>
        }
        <button type="button" class="on-map" (click)="shown.emit()">
          {{ 'report.showOnMap' | transloco }}
        </button>
        @if (news.joined) {
          <app-give-back [region]="news.region" />
        }
      </div>
    }
  `,
  styleUrls: ['./tone.css', './unseen.css'],
  styles: `
    /* Holds its sentences, which would not scroll with a row they are not placed in. */
    :host {
      display: block;
      position: relative;
    }
    button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: -2px;
    }
    svg {
      flex: none;
      width: 16px;
      height: 16px;
      fill: currentColor;
    }
    .row {
      display: flex;
      align-items: center;
      gap: 7px;
      width: 100%;
      min-height: 33px;
      padding: 2px 0;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: inherit;
      font: inherit;
      line-height: 1.2;
      text-align: left;
      cursor: pointer;
    }
    app-country-flag {
      width: 18px;
      height: 18px;
    }
    .name {
      min-width: 0;
      font-weight: 600;
    }
    .chevron {
      flex: none;
      border: 4px solid transparent;
      border-left: 5px solid var(--muted);
      border-right: 0;
    }
    .row[aria-expanded='true'] .chevron {
      transform: rotate(90deg);
    }
    .side {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-left: auto;
      color: var(--muted);
      text-align: right;
    }
    .garrison {
      flex: none;
      color: var(--text);
      font-weight: 700;
    }

    /* No wider than the card, so that one long bar cuts no other row short. */
    .more {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 4px;
      padding-bottom: 8px;
    }
    p {
      margin: 0;
      color: var(--muted);
      font-size: 14px;
    }
    .fight {
      display: flex;
      height: 26px;
      border-radius: 7px;
      overflow: hidden;
      /* Two garrisons with their strengths and a fort fit a 320 px phone. */
      font-size: clamp(11.5px, 3.6vw, 14px);
      font-weight: 700;
      white-space: nowrap;
    }
    /* Grows by its soldiers from nothing, and never below its number. */
    .fight > span {
      flex: 0 0 0;
      display: flex;
      align-items: center;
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
    .ends {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      color: var(--muted);
      font-size: 13px;
    }
    .ends > :last-child {
      text-align: right;
    }
    .on-map {
      justify-self: start;
      min-height: 32px;
      padding: 0;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--accent);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    app-give-back {
      margin-top: -4px;
    }
  `,
})
export class ReportRow {
  readonly row = input.required<RegionNews>();
  /** The player asked to see the region on the map. */
  readonly shown = output();

  protected readonly icons = ICONS;
  protected readonly open = signal(false);
}
