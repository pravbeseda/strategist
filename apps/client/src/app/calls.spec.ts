import type { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { newGame, toSave } from '@strategist/core';
import type { Call, GameState, Relation, War } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { CallAnswer } from './call-answer';
import { CallButton } from './call-button';
import { GameStore } from './game';
import { MakePeace } from './make-peace';
import { PetitionAnswer } from './petition-answer';
import { Preferences } from './preferences';
import {
  loadTestWorld,
  MemoryGameStorage,
  stubDialogs,
  TEST_DEVICE,
  TEST_SEED,
  TEST_TRANSLOCO,
  TEST_WORLD,
} from './testing';

const TURN = 41;
const relation = (sides: Relation['sides'], extra: Partial<Relation> = {}): Relation => ({
  ...{ sides, peaceSince: TURN, grievance: 0, sharedEnemy: 0, gratitude: 0, missions: [0, 0] },
  ...extra,
});
const alliance = { kind: 'standing', since: 5 } as const;
const war = (one: string, other: string, by: string): War => ({
  sides: [one, other],
  calmSince: 2,
  attack: { by, turn: TURN },
});

/** `component` for Germany, a neighbour of France, which the player governs, on turn 41. */
async function render(
  component: Type<CallAnswer | CallButton | MakePeace | PetitionAnswer>,
  changes: Partial<GameState>,
) {
  stubDialogs();
  TestBed.configureTestingModule({ imports: [component, TEST_TRANSLOCO], providers: TEST_DEVICE });
  TestBed.inject(MemoryGameStorage).saved = toSave({
    ...newGame(TEST_WORLD, 'FRA', TEST_SEED),
    turn: TURN,
    ...changes,
  });
  await loadTestWorld();
  const fixture = TestBed.createComponent(component);
  fixture.componentRef.setInput('country', component === MakePeace ? 'AUT' : 'DEU');
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const textOf = (found: Element | null | undefined) =>
    found?.textContent.replace(/\s+/g, ' ').trim();
  const buttons = () => [...element.querySelectorAll<HTMLButtonElement>(':scope > button')];
  return {
    buttons,
    labels: () => buttons().map(textOf),
    questions: () => [...element.querySelectorAll('dialog p')].map(textOf),
    confirms: () => [...element.querySelectorAll<HTMLButtonElement>('.confirm')],
    state: () => TestBed.inject(GameStore).state(),
    click: async (button: HTMLButtonElement | undefined) => {
      button?.click();
      await fixture.whenStable();
    },
    speakRussian: async () => {
      TestBed.inject(Preferences).setLanguage('ru');
      TestBed.inject(TranslocoService).setActiveLang('ru');
      await fixture.whenStable();
    },
  };
}

describe('CallAnswer', () => {
  const call: Call = { country: 'DEU', enemy: 'AUT', since: TURN, obliged: false };
  const neighbour = {
    wars: [war('AUT', 'DEU', 'AUT')],
    relations: [relation(['DEU', 'FRA'])],
    calls: [call],
  };
  const ally = {
    ...neighbour,
    relations: [relation(['DEU', 'FRA'], { alliance })],
    calls: [{ ...call, obliged: true }],
  };

  it('agrees once the question is answered, which tells what is pledged, in either language', async () => {
    const { buttons, labels, questions, confirms, click, state } = await render(
      CallAnswer,
      neighbour,
    );

    expect(labels()).toEqual(['Help', 'Refuse']);
    expect(questions()[0]).toBe(
      'We ally with this country at once. Within 3 turns we have to declare war on Austria, or send an army into the land of our ally. Otherwise the alliance is over and relations lose 25.',
    );
    await click(buttons()[0]);
    expect(state()?.calls).toHaveLength(1);
    await click(confirms()[0]);
    expect(state()?.pledges).toEqual([{ country: 'DEU', enemy: 'AUT', until: TURN + 3 }]);
    expect(state()?.relations[0]?.alliance?.kind).toBe('standing');
    expect(buttons()).toEqual([]);

    TestBed.resetTestingModule();
    const russian = await render(CallAnswer, neighbour);
    await russian.speakRussian();
    expect(russian.labels()).toEqual(['Помочь', 'Отказать']);
  });

  it('sends a neighbour away at once, and an ally after a question that tells the price', async () => {
    const free = await render(CallAnswer, neighbour);
    await free.click(free.buttons()[1]);
    expect(free.state()?.answered).toEqual([{ country: 'DEU', agreed: false, allied: false }]);

    TestBed.resetTestingModule();
    const { buttons, questions, confirms, click, state } = await render(CallAnswer, ally);
    expect(questions()).toEqual([
      expect.stringContaining('We stand by our ally.'),
      'The alliance is over, and relations lose 15.',
    ]);
    await click(buttons()[1]);
    expect(state()?.calls).toHaveLength(1);
    await click(confirms()[1]);
    expect(state()?.relations[0]?.alliance).toEqual({ kind: 'ended', since: TURN });
  });

  it('has nothing to say without a call', async () => {
    expect((await render(CallAnswer, { ...neighbour, calls: [] })).buttons()).toEqual([]);
  });
});

describe('PetitionAnswer', () => {
  const asked = {
    wars: [war('AUT', 'DEU', 'AUT')],
    petitions: [{ country: 'DEU', since: TURN, agreed: false }],
  };

  it('agrees once the question is answered, which tells what comes, and takes that back', async () => {
    const { buttons, labels, questions, confirms, click, state } = await render(
      PetitionAnswer,
      asked,
    );

    expect(labels()).toEqual(['Take in', 'Refuse']);
    expect(questions()).toEqual([
      expect.stringMatching(
        /^It joins us as the turn ends\. It brings 1 reg\., .+ Its wars become ours: Austria\.$/,
      ),
    ]);
    await click(buttons()[0]);
    expect(state()?.petitions[0]?.agreed).toBe(false);
    await click(confirms()[0]);
    expect(state()?.petitions[0]?.agreed).toBe(true);
    expect(labels()).toEqual(['Take the consent back']);
    await click(buttons()[0]);
    expect(labels()).toEqual(['Take in', 'Refuse']);
  });

  it('refuses at once, in either language', async () => {
    const { buttons, labels, click, state, speakRussian } = await render(PetitionAnswer, asked);
    await speakRussian();

    expect(labels()).toEqual(['Принять', 'Отказать']);
    await click(buttons()[1]);
    expect(state()?.petitions).toEqual([]);
    expect(buttons()).toEqual([]);
  });
});

describe('CallButton', () => {
  const attacked = {
    wars: [war('AUT', 'FRA', 'AUT')],
    relations: [relation(['DEU', 'FRA'], { sharedEnemy: 10 })],
  };
  const help = { country: 'DEU', enemy: 'AUT' };

  it('calls a country against the enemy with the chance that it comes, and takes the call back', async () => {
    const { buttons, labels, click, state, speakRussian } = await render(CallButton, attacked);

    expect(labels()).toEqual(['Call for help against Austria, chance: 25%']);
    await click(buttons()[0]);
    expect(state()?.asked).toEqual([help]);
    expect(labels()).toEqual(['Withdraw the call answer as the turn ends']);
    await click(buttons()[0]);
    expect(state()?.asked).toEqual([]);

    await speakRussian();
    expect(labels()).toEqual(['Позвать на помощь против: Австрия, шанс: 25 %']);
  });

  it('shows nothing in peace, and disables a call nobody would answer', async () => {
    expect((await render(CallButton, { ...attacked, wars: [] })).buttons()).toEqual([]);
    TestBed.resetTestingModule();
    const hated = [relation(['DEU', 'FRA'], { grievance: 90 })];
    const { buttons } = await render(CallButton, { ...attacked, relations: hated });
    expect(buttons()[0]?.disabled).toBe(true);
  });

  it('tells how long a country that refused is not called again', async () => {
    const refused = [relation(['DEU', 'FRA'], { sharedEnemy: 10, refusedHelp: TURN - 1 })];
    const { buttons, labels } = await render(CallButton, { ...attacked, relations: refused });

    expect(labels()).toEqual(['Call for help against Austria, turns to wait: 7']);
    expect(buttons()[0]?.disabled).toBe(true);
  });
});

describe('MakePeace beside allies', () => {
  it('names those the peace would leave at war', async () => {
    const wars = [
      { sides: ['AUT', 'DEU'], calmSince: 2 },
      { sides: ['AUT', 'FRA'], calmSince: 2 },
    ] as const;
    const { questions } = await render(MakePeace, {
      wars,
      relations: [relation(['DEU', 'FRA'], { alliance })],
    });

    expect(questions()).toEqual([
      'Each side keeps the regions it holds. Our allies still at war with it will resent that, relations −10: Germany.',
    ]);
  });

  it('names those whose joining it would put to the player again', async () => {
    const { questions } = await render(MakePeace, {
      wars: [
        { sides: ['AUT', 'DEU'], calmSince: 2 },
        { sides: ['AUT', 'FRA'], calmSince: 2 },
      ],
      petitions: [{ country: 'DEU', since: TURN, agreed: true }],
    });

    expect(questions()).toEqual([
      'Each side keeps the regions it holds. Those we agreed to take in are at war with it and will ask us again: Germany.',
    ]);
  });
});
