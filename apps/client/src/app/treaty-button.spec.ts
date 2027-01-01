import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { newGame, toSave } from '@strategist/core';
import type { Alliance, Borders, GameState } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { GameStore } from './game';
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
import { TreatyButton } from './treaty-button';
import type { Treaty } from './treaty-button';

/** The button of `treaty` with `country`, open borders with Germany unless given, at relations of 20 with it on turn 41. */
async function render(
  {
    treaty = 'borders',
    borders,
    alliance,
    sharedEnemy = 20,
    country = 'DEU',
  }: {
    treaty?: Treaty;
    borders?: Borders;
    alliance?: Alliance;
    sharedEnemy?: number;
    country?: string;
  } = {},
  changes: Partial<GameState> = {},
) {
  stubDialogs();
  TestBed.configureTestingModule({
    imports: [TreatyButton, TEST_TRANSLOCO],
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
        ...(alliance && { alliance }),
      },
    ],
    ...changes,
  });
  await loadTestWorld();
  const fixture = TestBed.createComponent(TreatyButton);
  fixture.componentRef.setInput('treaty', treaty);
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

describe('TreatyButton for open borders', () => {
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

describe('TreatyButton for an alliance', () => {
  const treaty = 'alliance';

  it('offers one with the chance they agree, and takes the offer back, in the chosen language', async () => {
    const { button, label, click, state, speakRussian } = await render({
      treaty,
      sharedEnemy: 41,
    });

    expect(label()).toBe('Offer an alliance chance: 40%');
    await click(button());
    expect(state()?.allianceOffers).toEqual(['DEU']);
    expect(label()).toBe('Withdraw the offer of alliance answer as the turn ends');
    await click(button());
    expect(state()?.allianceOffers).toEqual([]);

    await speakRussian();
    expect(label()).toBe('Предложить союз шанс согласия: 40 %');
  });

  it('disables the offer they are certain to refuse, and accepts their own', async () => {
    expect((await render({ treaty })).button()?.disabled).toBe(true);
    TestBed.resetTestingModule();

    const { button, label, click, state } = await render({ treaty }, { allianceOffered: ['DEU'] });
    expect(label()).toBe('Offer an alliance they offer it');
    await click(button());
    expect(state()?.allianceOffers).toEqual(['DEU']);
  });

  it('leaves an alliance once the question is answered, telling what this does', async () => {
    const { element, button, label, question, click, state } = await render({
      treaty,
      alliance: { kind: 'standing', since: 29 },
    });

    expect(label()).toBe('Leave the alliance');
    expect(question()).toBe(
      'Relations lose 10. A new one may be signed in 8 turns. A war on them in the next 4 turns is still a betrayal.',
    );
    await click(button());
    expect(state()?.relations[0]?.alliance?.kind).toBe('standing');
    await click(element.querySelector<HTMLButtonElement>('.confirm'));
    expect(state()?.relations[0]?.alliance).toEqual({ kind: 'ended', since: 41 });
    expect(button()).toBeNull();
  });
});
