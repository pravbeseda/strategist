import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { newGame, toSave } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { GameStore } from './game';
import { InfluenceStore } from './influence';
import {
  loadTestWorld,
  MemoryGameStorage,
  playTestGame,
  TEST_DEVICE,
  TEST_SEED,
  TEST_TRANSLOCO,
  TEST_WORLD,
} from './testing';
import { TurnBar } from './turn-bar';

async function render() {
  TestBed.configureTestingModule({
    imports: [TurnBar, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  await playTestGame();
  const fixture = TestBed.createComponent(TurnBar);
  await fixture.whenStable();
  return fixture;
}

describe('TurnBar', () => {
  const button = (element: HTMLElement, text: string) =>
    [...element.querySelectorAll('button')].find((candidate) =>
      candidate.textContent.includes(text),
    );

  it('shows the turn and moves the game on', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.textContent).toContain('Turn 1');

    button(element, en.turn.next)?.click();
    await fixture.whenStable();

    expect(element.textContent).toContain('Turn 2');
  });

  it('tells how many requests wait for an answer in the report', async () => {
    TestBed.configureTestingModule({ imports: [TurnBar, TEST_TRANSLOCO], providers: TEST_DEVICE });
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...newGame(TEST_WORLD, 'FRA', TEST_SEED),
      turn: 41,
      wars: [{ sides: ['AUT', 'DEU'], calmSince: 2 }],
      calls: [{ country: 'DEU', enemy: 'AUT', since: 41, obliged: false }],
      petitions: [{ country: 'AUT', since: 41, agreed: false }],
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(TurnBar);
    await fixture.whenStable();
    const report = (fixture.nativeElement as HTMLElement).querySelector('button.report');

    expect(report?.querySelector('.requests')?.textContent).toBe('2');
    expect(report?.getAttribute('aria-label')).toBe('Turn report, requests: 2');
    TestBed.inject(GameStore).consent('AUT', true);
    TestBed.inject(GameStore).answerCall('DEU', false);
    await fixture.whenStable();
    expect(report?.querySelector('.requests')).toBeNull();
    expect(report?.getAttribute('aria-label')).toBe(en.report.title);
  });

  it('turns the map to the influence of the player and back', async () => {
    const fixture = await render();
    const influence = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button.influence',
    );
    expect(influence?.getAttribute('aria-label')).toBe(en.influence.title);
    expect(influence?.getAttribute('aria-pressed')).toBe('false');

    influence?.click();
    await fixture.whenStable();
    expect(TestBed.inject(InfluenceStore).shown()).toBe(true);
    expect(influence?.getAttribute('aria-pressed')).toBe('true');
  });

  it('opens and closes the report of the last turn, once there is one', async () => {
    const fixture = await render();
    const game = TestBed.inject(GameStore);
    const report = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      'button.report',
    );
    expect(report?.getAttribute('aria-label')).toBe(en.report.title);
    expect(report?.disabled).toBe(true);

    game.order({ from: 'normandy', to: 'bavaria', size: 13_200 });
    game.endTurn();
    await fixture.whenStable();
    expect(report?.disabled).toBe(false);
    expect(report?.getAttribute('aria-expanded')).toBe('true');

    report?.click();
    await fixture.whenStable();
    expect(game.report()).toBeUndefined();
    expect(report?.getAttribute('aria-expanded')).toBe('false');

    report?.click();
    expect(game.report()?.battles).toHaveLength(1);
  });

  it('speaks the chosen language', async () => {
    const fixture = await render();
    const element = fixture.nativeElement as HTMLElement;
    expect(button(element, en.turn.next)).toBeDefined();

    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();

    expect(element.textContent).toContain('Ход 1');
    expect(button(element, 'Следующий ход')).toBeDefined();
  });

  it.each([
    ['lost every region', 'DEU'],
    ['taken every region', 'FRA'],
  ])('offers no next turn once the player has %s', async (_, owner) => {
    TestBed.configureTestingModule({ imports: [TurnBar, TEST_TRANSLOCO], providers: TEST_DEVICE });
    const fresh = newGame(TEST_WORLD, 'FRA', TEST_SEED);
    TestBed.inject(MemoryGameStorage).saved = toSave({
      ...fresh,
      ownership: { brittany: owner, normandy: owner, bavaria: owner },
    });
    await loadTestWorld();
    const fixture = TestBed.createComponent(TurnBar);
    await fixture.whenStable();

    expect(button(fixture.nativeElement as HTMLElement, en.turn.next)).toBeUndefined();
  });
});
