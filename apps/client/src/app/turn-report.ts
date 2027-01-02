import { Component, computed, inject, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import {
  ALLIANCE,
  areAllied,
  armiesAbroad,
  budget,
  enemies,
  isContested,
  isFighting,
  isGuarding,
  makePeace,
  mayRebel,
  mustered,
  ownSoldiers,
  SHARES_LIMIT,
  turnsToPeace,
  welfareAfter,
  welfarePart,
} from '@strategist/core';
import type {
  Battle,
  CountryId,
  FavouriteShift,
  GameState,
  RebelBattle,
  RegionId,
  World,
} from '@strategist/core';

import { CallAnswer } from './call-answer';
import { CountryFlag } from './country-flag';
import { GameStore } from './game';
import type { Report } from './game';
import { ICONS } from './icons';
import type { Icon } from './icons';
import { MakePeace } from './make-peace';
import { PetitionAnswer } from './petition-answer';
import { MoveStore } from './move';
import { Preferences } from './preferences';
import { ReportNumbers } from './report-numbers';
import { ReportRow } from './report-row';
import type { Country, Fight, RegionNews, Sentence, Tone } from './report-row';
import { SelectionStore } from './selection';
import { signed, tenths } from './signed';
import { TreatyButton } from './treaty-button';
import type { Treaty } from './treaty-button';
import { WorldStore } from './world';

/** News told in a line without a heading. */
interface NewsLine {
  /** Of a country, or of the player's treasury run out. */
  readonly country: Country | undefined;
  readonly icon: Icon;
  readonly tone: Tone;
  readonly sentence: Sentence;
  /** What the country offers, which the player may accept. */
  readonly offer: Treaty | 'peace' | 'call' | 'petition' | undefined;
  /** What accepting it would give. */
  readonly gain: Sentence | undefined;
  /** The region to look at before the player decides. */
  readonly region?: RegionId | undefined;
}

/**
 * What may have happened to a region, in the order the report tells it: what changed on the map,
 * the fights that changed nothing there, then what may change next. A region is told by whose it
 * was before the first fight and whose it is after the last: `returned` when the player's partisans
 * took back a region of the player's, as the turn or the game began, `liberated` when the player's
 * army took one that was theirs as the game began, and `joined` when the partisans, or its
 * rebels, won one that was the player's at neither, and `goesOn` while an army of the player's
 * fights on there. Of a region of an ally the player guards: `defended` and `fallen`; `shared` for
 * one the player won together with an ally that took it, and `given` for one they won and handed over. Of rebels alone: `givenBack` for a region of
 * the player's that the country its rebels joined gave back, `gaveBack` for one the player handed over,
 * `putDown` and `crushed` for a rebellion against the player and for them that failed, `brokenOff`
 * for one that ended without its battle, `leaving` and `joining` for one that begins.
 */
const OUTCOMES = {
  lost: { icon: ICONS.lost, tone: 'war' },
  captured: { icon: ICONS.captured, tone: 'good' },
  liberated: { icon: ICONS.captured, tone: 'good' },
  joined: { icon: ICONS.partisans, tone: 'good' },
  returned: { icon: ICONS.partisans, tone: 'good' },
  givenBack: { icon: ICONS.peace, tone: 'good' },
  gaveBack: { icon: ICONS.peace, tone: 'good' },
  goesOn: { icon: ICONS.battle, tone: 'muted' },
  held: { icon: ICONS.held, tone: 'good' },
  defended: { icon: ICONS.held, tone: 'good' },
  fallen: { icon: ICONS.lost, tone: 'war' },
  shared: { icon: ICONS.captured, tone: 'good' },
  given: { icon: ICONS.alliance, tone: 'good' },
  putDown: { icon: ICONS.held, tone: 'good' },
  repelled: { icon: ICONS.repelled, tone: 'war' },
  crushed: { icon: ICONS.partisans, tone: 'war' },
  brokenOff: { icon: ICONS.partisans, tone: 'muted' },
  leaving: { icon: ICONS.partisans, tone: 'war' },
  joining: { icon: ICONS.partisans, tone: 'good' },
} as const satisfies Record<string, { icon: Icon; tone: Tone }>;

type Outcome = keyof typeof OUTCOMES;

/** A war or a peace between two other countries, the country declaring the war first. */
interface Pair {
  readonly peace: boolean;
  readonly one: Country;
  readonly other: Country;
  readonly sentence: Sentence;
}

/**
 * What the turn just ended tells the player, over the map. First, what it changed in the country.
 * Then, a line each: the shares of the budget lowered as the treasury ran out, the soldiers
 * deserted unpaid, the wars declared on the player or begun with them, those the player's spies warn
 * of, the peace an enemy offers with what it does to the welfare, the orders dropped because an army
 * came first, the regions an ally won for the player or another handed over to them, the alliances an ally left, and the treaties of
 * open borders a partner ended, each with the answers to the player's offers and the offers of
 * others; an offer has the button to accept it. Among them are the calls for the player's help that
 * wait for an answer and the help they have pledged, each with a way to look at a region of the
 * caller first, and what came of both and of the player's own calls; and the petitions to join the
 * player, told in the same way, with the countries that joined another.
 * Then the regions, under a heading for each of the `OUTCOMES`: those fought for, and the
 * rebellions broken off or begun for the player or in a region of the player's. Then the regions
 * near the player whose favourite changed, each with a heart, and last the other countries' wars,
 * peace, return and destruction. A region's row opens on a tap, and its button there closes the card and
 * shows the region on the map.
 */
@Component({
  selector: 'app-turn-report',
  imports: [
    CallAnswer,
    CountryFlag,
    MakePeace,
    PetitionAnswer,
    ReportNumbers,
    ReportRow,
    TranslocoPipe,
    TreatyButton,
  ],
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
          <app-report-numbers [changes]="view.changes" />
          @if (view.news.length > 0) {
            <ul class="news">
              @for (line of view.news; track $index) {
                <li>
                  <span class="line">
                    <svg viewBox="0 0 512 512" aria-hidden="true" [attr.data-tone]="line.tone">
                      <path [attr.d]="line.icon.path" />
                    </svg>
                    @if (line.country; as country) {
                      <app-country-flag [country]="country.id" />
                    }
                    <span>
                      <b>{{ line.country?.name ?? ('report.treasuryEmpty' | transloco) }}</b>:
                      {{ line.sentence.key | transloco: line.sentence.params }}
                    </span>
                  </span>
                  @if (line.gain; as gain) {
                    <p class="gain">{{ gain.key | transloco: gain.params }}</p>
                  }
                  @if (line.region; as region) {
                    <button type="button" class="look" (click)="showRegion(region)">
                      {{ 'report.showOnMap' | transloco }}
                    </button>
                  }
                  @if (line.country; as country) {
                    @if (line.offer === 'peace') {
                      <app-make-peace [country]="country.id" />
                    } @else if (line.offer === 'call') {
                      <app-call-answer [country]="country.id" />
                    } @else if (line.offer === 'petition') {
                      <app-petition-answer [country]="country.id" />
                    } @else if (line.offer) {
                      <app-treaty-button [treaty]="line.offer" [country]="country.id" />
                    }
                  }
                </li>
              }
            </ul>
          }
          @for (group of view.groups; track group.outcome) {
            <section class="group" [attr.data-outcome]="group.outcome">
              <h3>
                <svg viewBox="0 0 512 512" aria-hidden="true" [attr.data-tone]="group.tone">
                  <path [attr.d]="group.icon.path" />
                </svg>
                {{ 'report.outcomes.' + group.outcome | transloco }}
              </h3>
              <ul>
                @for (row of group.rows; track row.key) {
                  <li><app-report-row [row]="row" (shown)="showRegion(row.region)" /></li>
                }
              </ul>
            </section>
          }
          @if (view.hearts.length > 0) {
            <ul class="hearts">
              @for (row of view.hearts; track row.key) {
                <li><app-report-row [row]="row" (shown)="showRegion(row.region)" /></li>
              }
            </ul>
          }
          @if (view.quiet) {
            <p class="quiet">{{ 'report.quiet' | transloco }}</p>
          }
          @if (view.pairs.length + view.destroyed.length + view.revived.length > 0) {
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
              @for (country of view.revived; track country.id) {
                <li class="chip">
                  <span class="unseen">{{
                    'report.revived' | transloco: { country: country.name }
                  }}</span>
                  <span class="row" aria-hidden="true">
                    <svg class="peace" viewBox="0 0 512 512">
                      <path [attr.d]="icons.partisans.path" />
                    </svg>
                    <app-country-flag [country]="country.id" />{{ country.name }}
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
            </ul>
          }
        </div>
      }
    </div>
  `,
  styleUrls: ['./card.css', './tone.css', './unseen.css'],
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
    /* The padding leaves room for the focus rings of the buttons as wide as the list. The scrollbar
       has a place of its own, where it covers no row and shifts none as it comes. */
    .parts {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
      min-height: 0;
      margin-left: -6px;
      padding: 6px 6px 0;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-gutter: stable;
    }
    /* What the turn changed, set apart from what happened in it. */
    app-report-numbers {
      padding-bottom: 10px;
      border-bottom: 1px solid var(--border);
    }
    .quiet {
      margin: 0;
      color: var(--muted);
      font-size: 14px;
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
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
      width: 18px;
      height: 18px;
    }
    .line {
      display: flex;
      align-items: center;
      gap: 7px;
      min-height: 30px;
      line-height: 1.25;
    }
    b {
      font-weight: 600;
    }
    .gain {
      margin: 0;
      color: var(--muted);
      font-size: 13px;
    }
    app-call-answer,
    app-petition-answer,
    app-treaty-button,
    app-make-peace {
      margin: 4px 0;
    }
    .look {
      padding: 4px 0;
      border: 0;
      background: none;
      color: var(--accent);
      font: inherit;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
    .look:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
    h3 {
      display: flex;
      align-items: center;
      gap: 6px;
      margin: 0;
      font-size: 13px;
      font-weight: 600;
    }
    h3 svg {
      width: 16px;
      height: 16px;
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
    '(keydown.escape)': 'escape($event)',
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
    const compact = new Intl.NumberFormat(language, { notation: 'compact' });
    const side = (soldiers: number, strength: number) =>
      grouped.format(soldiers) + (strength === 1 ? '' : ` ×${decimal.format(strength)}`);
    const named = (id: CountryId): Country => ({
      id,
      name: world?.countries.get(id)?.names[language] ?? id,
    });
    const own = (region: RegionId) => state.ownership[region] === player;
    const nameOf = (region: RegionId) => world?.regions.get(region)?.names[language] ?? region;
    /** The row of `region` in `group`, the player on its left, but for what `parts` tell. */
    const rowOf = (
      group: string,
      region: RegionId,
      other: CountryId,
      parts: Partial<RegionNews>,
    ): RegionNews => ({
      key: `${String(state.turn)} ${group} ${region}`,
      region,
      name: nameOf(region),
      left: player,
      other: named(other),
      garrison: undefined,
      heart: undefined,
      notes: [],
      fights: [],
      won: false,
      ...parts,
    });

    /** Whether the player attacked in `battle` beside an ally that took the region. */
    const isShared = ({ attacker, defender, region, captured }: Battle): boolean => {
      const holder = state.ownership[region];
      return (
        attacker === player &&
        !captured &&
        holder !== undefined &&
        holder !== defender &&
        areAllied(state, holder, player)
      );
    };
    const fightOf = (battle: Battle, people?: 'Partisans' | 'Rebels'): Fight => {
      const { guards = [] } = battle;
      const attacked = battle.attacker === player;
      const sum = (soldiers: number[]) => soldiers.reduce((all, size) => all + size, 0);
      const attack = {
        began: battle.attackers,
        left: battle.attackersLeft,
        text: side(battle.attackers, battle.attackerStrength),
      };
      const defence = {
        began: battle.defenders + sum(guards.map(({ soldiers }) => soldiers)),
        left: battle.defendersLeft + sum(guards.map((guard) => guard.left)),
        text: [
          ...(battle.defenders > 0 || guards.length === 0
            ? [side(battle.defenders, battle.defenderStrength)]
            : []),
          ...guards.map(({ soldiers, strength }) => side(soldiers, strength)),
        ].join(' + '),
      };
      const [ours, foes] = attacked ? [attack, defence] : [defence, attack];
      const guard = guards.find(({ country }) => country === player);
      const sides = { ours: ours.text, foes: foes.text };
      const words = { ours: ours.text, enemy: foes.text, survived: grouped.format(ours.left) };
      const key = `report.sides${people && attacked ? 'Our' : ''}${people ?? ''}`;
      return {
        enemy: attacked
          ? {
              id: battle.defender,
              name: [battle.defender, ...guards.map(({ country }) => country)]
                .map((country) => named(country).name)
                .join(' + '),
            }
          : named(battle.attacker),
        ours: ours.began,
        foes: foes.began,
        won: attacked ? battle.captured || isShared(battle) : !battle.captured,
        goesOn: battle.goesOn,
        left: attacked ? battle.attackersLeft : (guard?.left ?? battle.defendersLeft),
        sides,
        training: trainingOf(battle, attacked, people !== undefined, grouped),
        fort:
          battle.fort > 0 ? { level: battle.fort, side: attacked ? 'foes' : 'ours' } : undefined,
        people: people && {
          kind: people === 'Rebels' ? 'rebels' : 'partisans',
          side: attacked ? 'ours' : 'foes',
        },
        sentence:
          battle.fort > 0
            ? { key: `${key}Fort`, params: { ...words, fort: String(battle.fort) } }
            : { key, params: words },
      };
    };
    // In the order the first fight for each region was fought, the risings after the battles.
    const fought = new Map<
      RegionId,
      {
        wasOurs: boolean;
        /** The ally whose region the player guards. */
        ally: CountryId | undefined;
        shared: boolean;
        last: Fight;
        fights: Fight[];
        /** The battle that goes on, unless a rising after it won the region. */
        ongoing: Fight | undefined;
        rebels?: RebelBattle;
      }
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
        ally: [battle.attacker, battle.defender].includes(player) ? undefined : battle.defender,
        shared: isShared(battle),
        last,
        fights: [...(before?.fights ?? []), last],
        ongoing: last.goesOn ? last : battle.captured ? undefined : before?.ongoing,
        ...(rebels && { rebels }),
      });
    }
    const rows: Partial<Record<Outcome, RegionNews[]>> = {};
    const tell = (
      outcome: Outcome,
      region: RegionId,
      other: CountryId,
      parts: Partial<RegionNews>,
    ) => {
      (rows[outcome] ??= []).push(rowOf(outcome, region, other, parts));
    };
    for (const [region, { wasOurs, ally, shared, last, fights, ongoing, rebels }] of fought) {
      // The player's partisans take back what the turn's battles may have lost first, or win for
      // the player a region that likes it best and was not the player's as the turn or the game
      // began.
      const partisansWon = last.won && last.people?.side === 'ours';
      // Its people may have risen against the player before, in vain.
      const gaveAway =
        last.won && !rebels && state.givenBack.some((given) => given.region === region);
      const first = world?.ownership.get(region) === player;
      const ours = wasOurs || first;
      const kept = ally
        ? last.won
          ? 'defended'
          : 'fallen'
        : gaveAway
          ? 'given'
          : shared
            ? 'shared'
            : wasOurs
              ? last.won
                ? 'held'
                : 'lost'
              : last.won
                ? first
                  ? 'liberated'
                  : 'captured'
                : 'repelled';
      // As both sides stand now: soldiers may have deserted since, or a third country come to hold it.
      const garrison = state.army[region] ?? 0;
      const armies = Object.entries(armiesAbroad(state, region));
      const count = (stands: typeof isFighting | typeof isGuarding) =>
        armies.reduce(
          (sum, [country, size]) => sum + (stands(state, region, country) ? size : 0),
          0,
        );
      const attacking = isFighting(state, region, player);
      const defence = garrison + count(isGuarding);
      const fighting = attacking
        ? { ours: ownSoldiers(state, region), foes: defence }
        : { ours: defence, foes: count(isFighting) };
      const goesOn =
        isContested(state, region) &&
        (own(region) ? ongoing !== undefined : attacking || isGuarding(state, region, player));
      const outcome = goesOn
        ? 'goesOn'
        : rebels
          ? rebellionOutcome(rebels, player, own(region))
          : partisansWon
            ? ours
              ? 'returned'
              : 'joined'
            : kept;
      const ofAlly = ally !== undefined || shared || gaveAway;
      const holds = !ofAlly && (last.won || outcome === 'givenBack') && outcome !== 'gaveBack';
      const wentOver = rebels?.wentOver ?? 0;
      const holder = state.ownership[region];
      const taken =
        !own(region) &&
        !gaveAway &&
        holder !== undefined &&
        ![(ongoing ?? last).enemy.id, ally].includes(holder);
      const other = gaveAway && holder !== undefined ? holder : (ongoing ?? last).enemy.id;
      tell(outcome, region, other, {
        // Not the survivors of the last battle: a detachment may have marched in or out since.
        garrison: holds ? compact.format(garrison) : undefined,
        notes: [
          ...(wentOver > 0
            ? [{ key: 'report.wentOver', params: { soldiers: grouped.format(wentOver) } }]
            : []),
          ...(taken
            ? [{ key: 'report.rebellionTaken', params: { country: named(holder).name } }]
            : []),
          ...(goesOn
            ? [
                {
                  key: 'report.leftFighting',
                  params: {
                    ours: grouped.format(fighting.ours),
                    foes: grouped.format(fighting.foes),
                  },
                },
              ]
            : []),
          ...(!last.goesOn && !goesOn && !last.won && !last.people && last.left > 0
            ? [{ key: 'report.gotAway', params: { soldiers: grouped.format(last.left) } }]
            : []),
        ],
        fights,
        won: own(region) && !wasOurs && last.won,
      });
    }
    for (const { region, country, holder, orphaned } of report.brokenOff) {
      const other = orphaned ? country : holder;
      const key = orphaned ? 'report.destroyed' : 'report.rebellionTaken';
      tell('brokenOff', region, other, {
        notes: [{ key, params: { country: named(other).name } }],
      });
    }
    for (const { region, country, holder } of report.rebellions) {
      const ours = country === player;
      tell(ours ? 'joining' : 'leaving', region, ours ? holder : country, {
        notes: [{ key: 'report.decides', params: {} }],
      });
    }

    const heartOf = ({ region, country, previous }: FavouriteShift): RegionNews => {
      const kind = country === player ? 'won' : previous === player ? 'lost' : 'others';
      const other = kind === 'won' ? previous : country;
      const sentence = {
        key: `report.likes.${kind}`,
        params: { country: named(other).name, previous: named(previous).name },
      };
      const rising = world && mayRebel(state, world, region)?.country;
      const follows = followsOf(kind, own(region), rising, player);
      return rowOf('heart', region, other, {
        left: kind === 'others' ? previous : player,
        heart: {
          icon: kind === 'lost' ? ICONS.brokenHeart : ICONS.influence,
          tone: ({ won: 'good', lost: 'war', others: 'muted' } as const)[kind],
          sentence,
        },
        notes: [sentence, ...(follows ? [{ key: `report.follows.${follows}`, params: {} }] : [])],
      });
    };
    const line = (
      key: string,
      icon: Icon,
      tone: Tone,
      params: Sentence['params'],
      country?: CountryId,
      offer?: NewsLine['offer'],
      gain?: Sentence,
      region?: RegionId,
    ): NewsLine => ({
      country: country === undefined ? undefined : named(country),
      icon,
      tone,
      sentence: { key: `report.news.${key}`, params },
      offer,
      gain,
      region,
    });

    const pair = (peace: boolean, one: Country, other: Country): Pair => ({
      peace,
      one,
      other,
      sentence: peace
        ? { key: 'report.peace', params: { one: one.name, other: other.name } }
        : { key: 'report.war', params: { country: one.name, enemy: other.name } },
    });
    const parts = {
      news: [
        ...report.cuts.map(({ line: share, from, to }) =>
          line(`cuts.${share}`, share === 'training' ? ICONS.army : ICONS[share], 'war', {
            from: percent.format(from / SHARES_LIMIT),
            to: percent.format(to / SHARES_LIMIT),
          }),
        ),
        ...(report.deserters > 0
          ? [
              line('deserted', ICONS.deserters, 'war', {
                soldiers: grouped.format(report.deserters),
              }),
            ]
          : []),
        ...[...report.declarations, ...report.warsBegun, ...report.joined]
          .filter(({ enemy }) => enemy === player)
          .map(({ country }) => line('declared', ICONS.war, 'war', {}, country)),
        ...report.warnings.map(({ country, chance }) =>
          line('warning', ICONS.espionage, 'war', { chance: percent.format(chance) }, country),
        ),
        ...report.peaceOffers.map((country) =>
          line(
            'peaceOffered',
            ICONS.peace,
            'good',
            {},
            country,
            'peace',
            world && gainOfPeace(state, world, country, language),
          ),
        ),
        ...state.calls.map(({ country, enemy, since, obliged }) =>
          line(
            obliged ? 'calledByAlly' : 'called',
            ICONS.call,
            'war',
            {
              enemy: named(enemy).name,
              turns: grouped.format(since + ALLIANCE.callTurns - state.turn),
            },
            country,
            'call',
            undefined,
            world && regionInNeed(state, world, country),
          ),
        ),
        ...state.pledges.map(({ country, enemy, until }) =>
          line(
            'pledged',
            ICONS.call,
            'war',
            { enemy: named(enemy).name, turns: grouped.format(until - state.turn) },
            country,
            undefined,
            undefined,
            world && regionInNeed(state, world, country),
          ),
        ),
        ...state.petitions.map(({ country, agreed }) => {
          const anew = report.postponed.find((other) => other.country === country);
          return line(
            agreed ? 'petitionAgreed' : anew ? 'petitionAnew' : 'petition',
            ICONS.joining,
            agreed ? 'good' : 'war',
            { enemies: anew?.enemies.map((enemy) => named(enemy).name).join(', ') ?? '' },
            country,
            'petition',
            undefined,
            world && regionInNeed(state, world, country),
          );
        }),
        ...report.joinings.map(({ country, to, regions, enemies }) =>
          to === player
            ? line(
                enemies.length > 0 ? 'joinedUsAtWar' : 'joinedUs',
                ICONS.joining,
                'good',
                {
                  regions: grouped.format(regions.length),
                  enemies: enemies.map((enemy) => named(enemy).name).join(', '),
                },
                country,
              )
            : line(
                enemies.includes(player) ? 'joinedFoe' : 'joinedOther',
                ICONS.joining,
                enemies.includes(player) ? 'war' : 'muted',
                { to: named(to).name },
                country,
              ),
        ),
        ...report.helpAnswers.map(({ country, enemy, agreed }) =>
          line(
            agreed
              ? 'helps'
              : report.failures.some((failure) => failure.country === country)
                ? 'failsUs'
                : 'refusesHelp',
            ICONS.call,
            agreed ? 'good' : 'war',
            { enemy: named(enemy).name },
            country,
          ),
        ),
        ...report.failures
          .filter(({ country }) => country === player)
          .map(({ ally, reason }) =>
            line(
              reason === 'broken' ? 'pledgeBroken' : 'callMissed',
              ICONS.call,
              'war',
              { cost: grouped.format(reason === 'broken' ? ALLIANCE.breaking : ALLIANCE.refusing) },
              ally,
            ),
          ),
        ...report.unanswered.map((country) =>
          line(
            'unanswered',
            ICONS.call,
            'muted',
            { cost: grouped.format(ALLIANCE.unanswered) },
            country,
          ),
        ),
        ...report.deserted.map(({ country, enemy }) =>
          line('desertedUs', ICONS.peace, 'war', { enemy: named(enemy).name }, country),
        ),
        ...report.forestalled.map(({ to, country }) =>
          line('forestalled', ICONS.army, 'muted', { region: nameOf(to) }, country),
        ),
        ...report.freed.map(({ region, country, given }) =>
          line(
            given ? 'gift' : 'keeps',
            ICONS.alliance,
            given ? 'good' : 'war',
            { region: nameOf(region) },
            country,
          ),
        ),
        ...report.handed.map(({ region, country }) =>
          line('handed', ICONS.captured, 'good', { region: nameOf(region) }, country),
        ),
        ...report.allianceLeft.map((country) =>
          line('allianceLeft', ICONS.alliance, 'war', {}, country),
        ),
        ...report.allianceAnswers.map(({ country, agreed }) =>
          line(
            agreed ? 'allied' : 'allianceRefused',
            ICONS.alliance,
            agreed ? 'good' : 'muted',
            {},
            country,
          ),
        ),
        ...report.allianceOffered.map((country) =>
          line('allianceOffered', ICONS.alliance, 'good', {}, country, 'alliance'),
        ),
        ...report.closed.map((country) => line('closed', ICONS.closedBorders, 'war', {}, country)),
        ...report.answers.map(({ country, agreed }) =>
          agreed
            ? line('agreed', ICONS.openBorders, 'good', {}, country)
            : line('refused', ICONS.closedBorders, 'muted', {}, country),
        ),
        ...report.offered.map((country) =>
          line('offered', ICONS.openBorders, 'muted', {}, country, 'borders'),
        ),
      ],
      groups: (Object.keys(OUTCOMES) as Outcome[]).flatMap((outcome) => {
        const told = rows[outcome];
        return told ? [{ outcome, ...OUTCOMES[outcome], rows: told }] : [];
      }),
      // One that rose in the same turn for the country it likes best now has told it already.
      hearts: report.shifts
        .filter(
          (shift) =>
            !report.rebellions.some(
              ({ region, country }) => region === shift.region && country === shift.country,
            ),
        )
        .map(heartOf),
      pairs: [
        ...[
          ...report.declarations,
          ...report.warsBegun,
          ...report.joined,
          ...report.joinings.flatMap(({ to, enemies }) =>
            enemies.map((enemy) => ({ country: to, enemy })),
          ),
        ]
          .filter(({ country, enemy }) => enemy !== player && country !== player)
          .map(({ country, enemy }) => pair(false, named(country), named(enemy))),
        ...report.peace.map(([one, other]) => pair(true, named(one), named(other))),
      ],
      destroyed: report.destroyed.map(named),
      revived: report.revived.map(named),
    };
    return {
      changes: report.changes,
      ...parts,
      quiet: Object.values(parts).every((part) => part.length === 0),
    };
  });

  /** Closes the card, but for an Escape that cancels a question asked on it. */
  protected escape({ target }: Event): void {
    if (!(target as Element).closest('dialog')) this.closed.emit();
  }

  /** Ends a move in the making too, whose targets the map would highlight instead. */
  protected showRegion(region: RegionId): void {
    this.move.cancel();
    this.selection.showRegion(region);
    this.closed.emit();
  }
}

/** The region of `country` to look at first: one fought for, or else the one with the most people. */
function regionInNeed(state: GameState, world: World, country: CountryId): RegionId | undefined {
  const regions = [...world.regions.keys()].filter((id) => state.ownership[id] === country);
  const people = (region: RegionId) => state.population[region] ?? 0;
  return (
    regions.find((region) => isContested(state, region)) ??
    regions.reduce<RegionId | undefined>(
      (most, region) => (most !== undefined && people(region) <= people(most) ? most : region),
      undefined,
    )
  );
}

/**
 * What a turn does to the player's welfare as things stand, and what it would do after peace with
 * `country`, its trade back and the other wars going on; nothing unless it agrees to peace, or where
 * peace changes nothing.
 */
function gainOfPeace(
  state: GameState,
  world: World,
  country: CountryId,
  language: string,
): Sentence | undefined {
  if (turnsToPeace(state, country) !== 0) return undefined;
  const changeIn = (of: GameState) => {
    const welfare = of.countries[of.country]?.welfare ?? 0;
    const part = welfarePart(budget(mustered(of), world, of.country));
    return tenths(welfareAfter(welfare, part, enemies(of, of.country).length) - welfare);
  };
  const now = changeIn(state);
  const after = changeIn(makePeace(state, country));
  return after > now
    ? {
        key: 'report.peaceGain',
        params: { now: signed(now, language), after: signed(after, language) },
      }
    : undefined;
}

/** What the battle of a rebellion came to for `player`, who holds the region now when `ours`. */
function rebellionOutcome(
  { attacker, captured, returned }: RebelBattle,
  player: CountryId,
  ours: boolean,
): Outcome {
  if (attacker === player) return captured ? (ours ? 'joined' : 'gaveBack') : 'crushed';
  if (!captured) return 'putDown';
  return returned ? 'givenBack' : 'lost';
}

/**
 * What follows from a region's new favourite, for one `player` holds or not, that may rise for
 * `rising`, if for anyone.
 */
function followsOf(
  kind: 'won' | 'lost' | 'others',
  own: boolean,
  rising: CountryId | undefined,
  player: CountryId,
): 'safe' | 'mayLeave' | 'mayJoin' | 'noMore' | undefined {
  if (own) return rising !== undefined ? 'mayLeave' : kind === 'won' ? 'safe' : undefined;
  if (kind === 'lost') return 'noMore';
  return kind === 'won' && rising === player ? 'mayJoin' : undefined;
}

/**
 * The levels the armies of `battle` were trained to: of the garrison alone against the `people` of
 * its region up in arms, and nothing between two armies without any.
 */
function trainingOf(
  battle: Battle,
  attacked: boolean,
  people: boolean,
  whole: Intl.NumberFormat,
): Fight['training'] {
  const { attackerTraining, defenderTraining } = battle;
  if (attackerTraining === 0 && defenderTraining === 0) return undefined;
  const attacker = whole.format(Math.round(attackerTraining));
  const defender = whole.format(Math.round(defenderTraining));
  if (people) {
    return attacked
      ? {
          levels: { foes: defender },
          sentence: { key: 'report.trainingEnemy', params: { enemy: defender } },
        }
      : {
          levels: { ours: defender },
          sentence: { key: 'report.trainingOurs', params: { ours: defender } },
        };
  }
  const [ours, foes] = attacked ? [attacker, defender] : [defender, attacker];
  return {
    levels: { ours, foes },
    sentence: { key: 'report.training', params: { ours, enemy: foes } },
  };
}
