import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { newGame, toSave } from '@strategist/core';
import type { Borders, GameState } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { GameStore } from './game';
import { OpenBorders } from './open-borders';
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

/** The button for `country`, Germany unless given, at relations of 20 with it on turn 41. */
async function render(
  {
    borders,
    sharedEnemy = 20,
    country = 'DEU',
  }: { borders?: Borders } & {
    sharedEnemy?: number;
    country?: string;
  } = {},
  changes: Partial<GameState> = {},
) {
  stubDialogs();
  TestBed.configureTestingModule({
    imports: [OpenBorders, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  TestBed.inject(MemoryGameStorage).saved = toSave({
    ...newGame(TEST_WORLD, 'FRA', TEST_SEED),
    turn: 41,
    relations: [
      {
        sides: ['DEU', 'FRA'],
        peaceSince: 41,
        grievance: 0,
        sharedEnemy,
        gratitude: 0,
        missions: [0, 0],
        ...(borders && { borders }),
      },
    ],
    ...changes,
  });
  await loadTestWorld();
  const fixture = TestBed.createComponent(OpenBorders);
  fixture.componentRef.setInput('country', country);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const button = () => element.querySelector<HTMLButtonElement>(':scope > button');
  const text = (found: Element | null | undefined) =>
    found?.textContent.replace(/\s+/g, ' ').trim();
  return {
    element,
    button,
    label: () => text(button()),
    question: () => text(element.querySelector('dialog p')),
    state: () => TestBed.inject(GameStore).state(),
    click: async (found: HTMLButtonElement | null) => {
      found?.click();
      await fixture.whenStable();
    },
    speakRussian: async () => {
      TestBed.inject(Preferences).setLanguage('ru');
      TestBed.inject(TranslocoService).setActiveLang('ru');
      await fixture.whenStable();
    },
  };
}

describe('OpenBorders', () => {
  it('offers a treaty with the chance they agree, and takes the offer back, in the chosen language', async () => {
    const { button, label, click, state, speakRussian } = await render();

    expect(label()).toBe('Open borders chance: 50%');
    await click(button());
    expect(state()?.offers).toEqual(['DEU']);
    expect(label()).toBe('Withdraw the offer answer as the turn ends');
    await click(button());
    expect(state()?.offers).toEqual([]);

    await speakRussian();
    expect(label()).toBe('Открыть границы шанс согласия: 50 %');
  });

  it('disables the offer they are certain to refuse', async () => {
    const { button, label } = await render({ sharedEnemy: 0 });

    expect(label()).toBe('Open borders chance: 0%');
    expect(button()?.disabled).toBe(true);
  });

  it('accepts their own offer', async () => {
    const { button, label, click, state } = await render({ sharedEnemy: 0 }, { offered: ['DEU'] });

    expect(label()).toBe('Open borders they offer it');
    await click(button());
    expect(state()?.offers).toEqual(['DEU']);
    expect(label()).toBe('Withdraw the offer answer as the turn ends');
  });

  it('closes open borders once the question is answered, telling what this does', async () => {
    const { element, button, label, question, click, state, speakRussian } = await render({
      borders: { kind: 'open', since: 29 },
    });

    expect(label()).toBe('Close the borders');
    expect(question()).toBe(
      'Relations lose 3. Trade with this country falls by a factor of 1.5. A new treaty may be signed in 8 turns. A war on them in the next 4 turns is still a betrayal.',
    );
    await speakRussian();
    expect(question()).toContain(
      'Отношения упадут на 3. Торговля с этой страной уменьшится в 1,5 раза.',
    );

    await click(button());
    expect(state()?.relations[0]?.borders?.kind).toBe('open');
    await click(element.querySelector<HTMLButtonElement>('.confirm'));
    expect(state()?.relations[0]?.borders).toEqual({ kind: 'closed', since: 41 });
    expect(button()).toBeNull();
  });

  it('tells of no relations lost while the treaty has given none', async () => {
    const { question } = await render({ borders: { kind: 'open', since: 40 } });

    expect(question()).toMatch(/^Trade with this country falls/);
  });

  it('shows nothing for a country beyond the border, at war, or refused of late', async () => {
    expect((await render({ country: 'AUT' })).button()).toBeNull();
    TestBed.resetTestingModule();
    const war = { wars: [{ sides: ['DEU', 'FRA'] as const, calmSince: 41 }] };
    expect((await render({ sharedEnemy: 0 }, war)).button()).toBeNull();
    TestBed.resetTestingModule();
    const refused = await render({ borders: { kind: 'refused', since: 40 } });
    expect(refused.button()).toBeNull();
  });
});
