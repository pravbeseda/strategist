import {
  AI_PEACE_CHANCE,
  alliesOf,
  assumedGarrison,
  borderRegions,
  budget,
  closedThisTurn,
  countriesAtWar,
  countryTotals,
  enemies,
  isGuarding,
  leftThisTurn,
  NO_SHARES,
  outspied,
  relationsBetween,
  relationsReasons,
  SHARED_LINES,
  spiesABorder,
} from '@strategist/core';
import type {
  Battle,
  Declaration,
  GameState,
  RecordPart,
  ReplayedTurn,
  War,
  World,
} from '@strategist/core';

const count = (value: number): string => Math.round(value).toLocaleString('en-GB');

const signed = (value: number): string => `${value > 0 ? '+' : ''}${String(value)}`;

/** A side's strength in a battle, after its soldiers; nothing for a strength of 1. */
const strength = (value: number): string =>
  value === 1 ? '' : ` ×${String(Number(value.toFixed(3)))}`;

const declaration = ({ country, enemy }: Declaration): string => `${country} on ${enemy}`;

const pair = (sides: War['sides']): string => sides.join('–');

/** The heading of a part of a record: whose game, from which turn, how long, on which commit. */
export function describePart(part: RecordPart, index: number, parts: number): string {
  const { country, turn } = part.start;
  return (
    `# Part ${String(index + 1)} of ${String(parts)}: ${country} from turn ${String(turn)}, ` +
    `${String(part.turns.length)} turns played on commit ${part.commit}`
  );
}

/**
 * A turn played again, for reading: the player's input, the battles in the order fought, each with
 * the strength of each side other than 1, the allies that stood by the garrison, the fort that stood
 * and the garrison another country planned its attack against where it met another, the wars orders
 * began, those dropped for an army that came first, the regions won where an ally is liked best, the risings of partisans that followed and the
 * battles of the rebels, with the soldiers that went over to them, the regions whose favourite the
 * turn changed, the war rolls of every pair, each with the chance it was rolled against, the
 * relations of the pair as it was rolled, a reputation below 0 of the country that rolled as the
 * turn began, the share of its budget that country spent on culture, if any, the turns of its
 * earnings in its treasury once they make it bolder, and the part the allies of the enemy leave of
 * the chance, the declarations, the peace rolls of every war between two other countries, the wars
 * they ended, the answers to the player's offers of open borders, the borders opened and closed, the
 * offers to the player, the same of the alliances, the calls for help of either side, what came of
 * them and the help pledged, the petitions to join the player and the countries that joined another, the countries destroyed, the shares of the budget
 * the treasury could not pay for, the deserters, the player's relations that more than the years of
 * peace moved, each country with its new value, and the reputations that fell, then where the player
 * and every country at war stand after it, with what trade, welfare and culture with the shares for
 * them, and reputation, allied and at war with whom, and the neighbours whose border garrisons the
 * player's spies see through the turn that begins, and those whose spies see the player's. `before`
 * is the state the turn began in. A part the turn did not have is left out.
 */
export function describeTurn(
  world: World,
  before: GameState,
  { played, turn }: ReplayedTurn,
): string[] {
  const region = (id: string): string => world.regions.get(id)?.names.en ?? id;
  const lines = [`## Turn ${String(played.turn)}`];
  const add = (label: string, items: readonly string[]) => {
    if (items.length > 0) lines.push(`${label}: ${items.join('; ')}`);
  };
  const atWar = enemies(played, played.country);
  add(
    'Peace',
    enemies(before, before.country).filter((country) => !atWar.includes(country)),
  );
  add(
    'Handed over',
    played.givenBack.map((id) => `${region(id)} to ${played.ownership[id] ?? '?'}`),
  );
  add('Borders closed', closedThisTurn(played));
  add('Offers', played.offers);
  add('Alliances left', leftThisTurn(played));
  add('Alliances offered', played.allianceOffers);
  const against = ({ country, enemy }: Declaration) => `${country} against ${enemy}`;
  add(
    'Calls and petitions answered',
    played.answered.map(({ country, agreed }) => `${country} ${agreed ? 'agreed' : 'refused'}`),
  );
  add('Called for help', played.asked.map(against));
  add(
    'Agreed to take in',
    played.petitions.filter(({ agreed }) => agreed).map(({ country }) => country),
  );
  add(
    'Orders',
    played.orders.map(({ from, to, size }) => `${region(from)} → ${region(to)} ${count(size)}`),
  );
  add(
    'Recruits',
    Object.entries(played.recruits).map(([id, size]) => `${region(id)} ${count(size)}`),
  );
  add(
    'Disbanding',
    Object.entries(played.disbanding).map(([id, size]) => `${region(id)} ${count(size)}`),
  );
  add('Fortifying', played.fortifying.map(region));
  const shares = played.countries[played.country]?.shares ?? NO_SHARES;
  add(
    'Shares of the budget',
    SHARED_LINES.filter((line) => shares[line] > 0).map(
      (line) => `${line} ${String(shares[line])}%`,
    ),
  );
  const mission = played.missions[played.country];
  if (mission !== undefined) lines.push(`Mission: ${mission}`);
  const fought = (battle: Battle, attacking: string, note: string): string => {
    const { defender, attackers, defenders, captured, goesOn, fort, guards = [] } = battle;
    const left = [battle.attackersLeft, battle.defendersLeft, ...guards.map((guard) => guard.left)]
      .filter((soldiers) => soldiers > 0)
      .map(count);
    const beside = guards.map(
      (guard) => ` and ${guard.country} ${count(guard.soldiers)}${strength(guard.strength)}`,
    );
    const sides =
      `${attacking} ${count(attackers)}${strength(battle.attackerStrength)} against ` +
      `${defender} ${count(defenders)}${strength(battle.defenderStrength)}${beside.join('')}`;
    return (
      `- ${region(battle.region)}: ${sides}${fort > 0 ? ` behind a fort of level ${String(fort)}` : ''}` +
      `${note}, ${goesOn ? 'goes on' : captured ? 'captured' : 'held'}; ` +
      `${left.length > 0 ? left.join(' against ') : count(0)} left`
    );
  };
  if (turn.battles.length > 0) lines.push('Battles, in the order fought:');
  for (const battle of turn.battles) {
    // The garrison the AI planned its attack against, where the attack met another. Soldiers it
    // sent to a region of its own that fell before they came planned no attack.
    const { attacker, defenders } = battle;
    const expected = assumedGarrison(played, attacker, battle.region);
    const planned = attacker !== played.country && played.ownership[battle.region] !== attacker;
    const surprised = planned && expected !== defenders;
    lines.push(fought(battle, attacker, surprised ? ` (expected ${count(expected)})` : ''));
  }
  add('Wars begun by orders', turn.warsBegun.map(declaration));
  add(
    'Orders dropped for an army that came first',
    turn.forestalled.map(({ from, to, country }) => `${region(from)} → ${region(to)}, ${country}`),
  );
  add(
    'Won where an ally is liked best',
    turn.freed.map(
      ({ region: id, country, ally, given }) =>
        `${region(id)} by ${country}, ${given ? 'given to' : 'kept from'} ${ally}`,
    ),
  );
  add(
    'Handed over to the first owner',
    turn.handed.map(({ region: id, country, to }) => `${region(id)} by ${country} to ${to}`),
  );
  if (turn.risings.length > 0) lines.push('Risings, in the order of the map:');
  for (const rising of turn.risings) lines.push(fought(rising, `${rising.attacker} partisans`, ''));
  if (turn.rebelBattles.length > 0) lines.push('Rebels, in the order of the map:');
  for (const battle of turn.rebelBattles) {
    const over = battle.wentOver > 0 ? ` (${count(battle.wentOver)} gone over)` : '';
    const outcome = battle.returned ? ', given back' : '';
    lines.push(`${fought(battle, `${battle.attacker} rebels`, over)}${outcome}`);
  }
  add(
    'Favourites',
    turn.shifts.map(
      ({ region: id, country, previous }) => `${region(id)} ${previous} → ${country}`,
    ),
  );
  add(
    'Rebellions',
    turn.rebellions.map(
      ({ region: id, country, holder }) => `${region(id)} for ${country} against ${holder}`,
    ),
  );
  // The AI rolls once the turn is over, so the peace counts to the turn that begins.
  const rolled = { ...played, turn: turn.state.turn };
  const declared = new Set(turn.declarations.map(declaration));
  add(
    'War rolls, declaring below the chance the relations, the trade, the reputation, the culture, the hoard and the allies of the enemy give',
    turn.warRolls.map((roll) => {
      const named = declaration(roll);
      const relations = relationsBetween(rolled, roll.country, roll.enemy);
      const reputation = played.countries[roll.country]?.reputation ?? 0;
      return (
        `${named} ${roll.roll.toFixed(3)} of ${roll.chance.toFixed(3)} at ${signed(relations)}` +
        (reputation < 0 ? `, reputation ${signed(reputation)}` : '') +
        (roll.culture === undefined ? '' : `, culture ${String(roll.culture)}%`) +
        (roll.hoard === undefined ? '' : `, hoard ${count(roll.hoard)} turns`) +
        (roll.allies === undefined ? '' : `, allies ×${roll.allies.toFixed(2)}`) +
        (declared.has(named) ? ' declares' : '')
      );
    }),
  );
  add('Declarations', turn.declarations.map(declaration));
  add(
    'The spies warn of',
    turn.warnings.map(({ country, chance }) => `${country} at ${chance.toFixed(3)}`),
  );
  add(
    'Goals of war',
    turn.state.wars.flatMap(({ sides, goals = {} }) =>
      Object.entries(goals).flatMap(([country, goal]) => {
        const on = declaration({ country, enemy: sides[0] === country ? sides[1] : sides[0] });
        // The help of an ally is told as it comes.
        if ('ally' in goal || ('over' in goal ? goal.over : goal.since) !== turn.state.turn)
          return [];
        return ['over' in goal ? `${on} over` : `${on} for ${region(goal.region)}`];
      }),
    ),
  );
  const ended = new Set(turn.peace.map(pair));
  add(
    `Peace rolls, ending below ${String(AI_PEACE_CHANCE)}`,
    turn.peaceRolls.map(({ sides, roll }) => {
      const named = pair(sides);
      return `${named} ${roll.toFixed(3)}${ended.has(named) ? ' ends' : ''}`;
    }),
  );
  add('Wars ended', turn.peace.map(pair));
  add(
    'Answers',
    turn.answers.map(({ country, agreed }) => `${country} ${agreed ? 'agrees' : 'refuses'}`),
  );
  add('Borders opened', turn.opened.map(pair));
  add(
    'Borders closed by',
    turn.closings.map(({ country, partner }) => `${country} to ${partner}`),
  );
  add('Offers to the player', turn.state.offered);
  add(
    'Answers on an alliance',
    turn.allianceAnswers.map(
      ({ country, agreed }) => `${country} ${agreed ? 'agrees' : 'refuses'}`,
    ),
  );
  add('Allied', turn.allied.map(pair));
  add(
    'Alliances left by',
    turn.departures.map(({ country, partner }) => `${country} with ${partner}`),
  );
  add('Alliances offered to the player', turn.state.allianceOffered);
  add(
    'Answers to the calls of the player',
    turn.helpAnswers.map((help) => `${against(help)} ${help.agreed ? 'comes' : 'refuses'}`),
  );
  add('Came to the help of another', turn.joined.map(against));
  add('Allied for it', turn.pacts.map(pair));
  add(
    'Alliances ended without help',
    turn.failures.map(({ country, ally, reason }) => `${ally} by ${country}, ${reason}`),
  );
  add(
    'Left at war by an ally',
    turn.deserted.map(({ country, ally, enemy }) => `${ally} by ${country} against ${enemy}`),
  );
  add('Calls and petitions passed over by the player', turn.unanswered);
  add(
    'Joined another country',
    turn.joinings.map(
      ({ country, to, regions, enemies }) =>
        `${country} to ${to}, ${String(regions.length)} regions` +
        (enemies.length > 0 ? `, at war with ${enemies.join(', ')} by it` : ''),
    ),
  );
  add(
    'Asks the player anew, with a war more',
    turn.postponed.map(({ country, enemies }) => `${country} against ${enemies.join(', ')}`),
  );
  add(
    'Petitions to join the player',
    turn.state.petitions.map(({ country, since }) => `${country} since ${String(since)}`),
  );
  add(
    'Calls to the player',
    turn.state.calls.map(
      (call) => `${against(call)} since ${String(call.since)}${call.obliged ? ', as an ally' : ''}`,
    ),
  );
  add(
    'Help pledged by the player',
    turn.state.pledges.map((pledge) => `${against(pledge)} until ${String(pledge.until)}`),
  );
  add('Destroyed', turn.destroyed);
  add('Rose again', turn.revived);
  const left = turn.state.countries[played.country]?.shares ?? NO_SHARES;
  add(
    'Shares the treasury could not pay for',
    SHARED_LINES.filter((line) => left[line] < shares[line]).map(
      (line) => `${line} ${String(shares[line])}% to ${String(left[line])}%`,
    ),
  );
  if (turn.deserters > 0) lines.push(`Deserters: ${count(turn.deserters)}`);
  const { state } = turn;
  /** The points between the player and `country` that their years of peace did not give. */
  const earned = (of: GameState, country: string): string =>
    relationsReasons(of, state.country, country)
      .filter(({ kind }) => kind !== 'peace')
      .map(({ kind, value }) => `${kind} ${String(value)}`)
      .join();
  add(
    'Relations',
    [...new Set(Object.values(state.ownership))]
      .filter((country) => earned(state, country) !== earned(played, country))
      .sort()
      .map((country) => `${country} ${signed(relationsBetween(state, state.country, country))}`),
  );
  const reputation = (of: GameState, country: string): number =>
    of.countries[country]?.reputation ?? 0;
  add(
    'Reputations',
    Object.keys(state.countries)
      .filter((country) => reputation(state, country) < reputation(played, country))
      .sort()
      .map((country) => `${country} ${signed(reputation(state, country))}`),
  );
  add(
    'Armies abroad',
    Object.entries(state.abroad).map(([id, armies]) => {
      const told = (guards: boolean) =>
        Object.entries(armies)
          .filter(([country]) => isGuarding(state, id, country) === guards)
          .map(([country, size]) => `${country} ${count(size)}`);
      const garrison = `${state.ownership[id] ?? ''} ${count(state.army[id] ?? 0)}`;
      const fighting = told(false);
      return (
        `${region(id)} ${[garrison, ...told(true)].join(' and ')}` +
        (fighting.length > 0 ? ` against ${fighting.join(' and ')}` : '')
      );
    }),
  );
  const others = countriesAtWar(state).filter((country) => country !== state.country);
  lines.push('Standing:');
  for (const country of [state.country, ...others]) {
    const regions = Object.values(state.ownership).filter((owner) => owner === country).length;
    const { army } = countryTotals(state, country);
    const {
      treasury = 0,
      espionage = 0,
      welfare = 0,
      culture = 0,
      training = 0,
      shares = NO_SHARES,
    } = state.countries[country] ?? {};
    const { trade } = budget(state, world, country);
    const visited = state.missions[country];
    const foes = enemies(state, country);
    const allies = alliesOf(state, country);
    lines.push(
      `- ${country}: ${String(regions)} ${regions === 1 ? 'region' : 'regions'}, ` +
        `${count(army)} soldiers, ${count(treasury)} coins` +
        (trade > 0 ? `, ${count(trade)} a turn from trade` : '') +
        `, welfare ${count(welfare)} at ${String(shares.welfare)}%` +
        `, culture ${count(culture)} at ${String(shares.culture)}%` +
        `, training ${count(training)} at ${String(shares.training)}%` +
        `, spies ${count(espionage)} at ${String(shares.espionage)}%` +
        `, ${spiesABorder(state, world, country).toFixed(1)} a border` +
        (reputation(state, country) < 0
          ? `, reputation ${signed(reputation(state, country))}`
          : '') +
        (visited === undefined ? '' : `, mission to ${visited}`) +
        (allies.length > 0 ? `, allied with ${allies.join(', ')}` : '') +
        (foes.length > 0 ? `, at war with ${foes.join(', ')}` : ''),
    );
  }
  const neighbours = [
    ...new Set(
      borderRegions(state, world, state.country).flatMap((id) => state.ownership[id] ?? []),
    ),
  ].sort();
  add('Sees', [...outspied(state, world, state.country)].sort());
  add(
    'Seen by',
    neighbours.filter((country) => outspied(state, world, country).has(state.country)),
  );
  return lines;
}

/**
 * Why a part played on `played` may not replay as it was played at `checkout`, if it may not, and
 * whether to replay it at all: a part of another commit is left to a worktree at that commit.
 */
export function commitWarning(
  played: string,
  checkout: string,
): { readonly text: string; readonly skip: boolean } | undefined {
  if (played === 'dev') {
    return {
      text: 'Played on a development build, whose rules may differ from any commit.',
      skip: false,
    };
  }
  return played === checkout
    ? undefined
    : {
        text: `Played on commit ${played}, the checkout is ${checkout}: replay this part in a worktree at ${played}.`,
        skip: true,
      };
}
