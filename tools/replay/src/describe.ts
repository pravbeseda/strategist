import { countryTotals, WAR_CHANCE } from '@strategist/core';
import type { CountryId, GameState, RecordPart, ReplayedTurn, World } from '@strategist/core';

const count = (value: number): string => Math.round(value).toLocaleString('en-GB');

/** The heading of a part of a record: whose game, from which turn, how long, on which commit. */
export function describePart(part: RecordPart, index: number, parts: number): string {
  const { country, turn } = part.start;
  return (
    `# Part ${String(index + 1)} of ${String(parts)}: ${country} from turn ${String(turn)}, ` +
    `${String(part.turns.length)} turns played on commit ${part.commit}`
  );
}

/**
 * A turn played again, for reading: the player's input, the battles in the order fought, the war
 * rolls, the declarations, the countries destroyed and the deserters, then where the player and
 * every country at war with them stand after it. `before` is the state the turn began in. A part
 * the turn did not have is left out.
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
  add(
    'Peace',
    before.wars
      .map(({ country }) => country)
      .filter((country) => !played.wars.some((war) => war.country === country)),
  );
  add(
    'Orders',
    played.orders.map(({ from, to, size }) => `${region(from)} → ${region(to)} ${count(size)}`),
  );
  add(
    'Recruits',
    Object.entries(played.recruits).map(([id, size]) => `${region(id)} ${count(size)}`),
  );
  if (turn.battles.length > 0) lines.push('Battles, in the order fought:');
  for (const battle of turn.battles) {
    const { attacker, defender, attackers, defenders, captured } = battle;
    const left = battle.attackersLeft + battle.defendersLeft;
    lines.push(
      `- ${region(battle.region)}: ${attacker} ${count(attackers)} against ${defender} ` +
        `${count(defenders)}, ${captured ? 'captured' : 'held'}; ${count(left)} left`,
    );
  }
  add(
    `War rolls, declaring below ${String(WAR_CHANCE)}`,
    turn.warRolls.map(
      ({ country, roll }) =>
        `${country} ${roll.toFixed(3)}${turn.declarations.includes(country) ? ' declares' : ''}`,
    ),
  );
  add('Declarations', turn.declarations);
  add('Destroyed', turn.destroyed);
  if (turn.deserters > 0) lines.push(`Deserters: ${count(turn.deserters)}`);
  const { state } = turn;
  const sides: CountryId[] = [state.country, ...state.wars.map(({ country }) => country).sort()];
  lines.push('Standing:');
  for (const country of sides) {
    const regions = Object.values(state.ownership).filter((owner) => owner === country).length;
    const { army } = countryTotals(state, country);
    const treasury = state.countries[country]?.treasury ?? 0;
    lines.push(
      `- ${country}: ${String(regions)} ${regions === 1 ? 'region' : 'regions'}, ` +
        `${count(army)} soldiers, ${count(treasury)} coins`,
    );
  }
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
