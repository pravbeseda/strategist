import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import type { Battle } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { Preferences } from './preferences';
import { playTestGame, TEST_DEVICE, TEST_TRANSLOCO } from './testing';
import { TurnReport } from './turn-report';

const battle = (changes: Partial<Battle>): Battle => ({
  region: 'bavaria',
  attacker: 'FRA',
  defender: 'DEU',
  attackers: 1,
  defenders: 1,
  captured: false,
  ...changes,
});

/**
 * Shows the player of France the report of `battles` and `deserters`, none with no battles given,
 * and counts the times the report asks to close.
 */
async function render(battles?: readonly Battle[], deserters = 0) {
  TestBed.configureTestingModule({ imports: [TurnReport, TEST_TRANSLOCO], providers: TEST_DEVICE });
  await playTestGame();
  const fixture = TestBed.createComponent(TurnReport);
  fixture.componentRef.setInput('report', battles && { battles, deserters });
  let closed = 0;
  fixture.componentInstance.closed.subscribe(() => closed++);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    element,
    closed: () => closed,
    lines: () => [...element.querySelectorAll('li')].map(({ textContent }) => textContent.trim()),
  };
}

const grouped = (language: string, soldiers: number) =>
  new Intl.NumberFormat(language).format(soldiers);

describe('TurnReport', () => {
  it('lists the battles the player fought in the active language', async () => {
    const { fixture, lines } = await render([
      battle({ attackers: 13_200, defenders: 100, captured: true }),
      battle({ attackers: 100, defenders: 52_400 }),
      battle({ region: 'normandy', attacker: 'DEU', defender: 'FRA', captured: true }),
      battle({ region: 'brittany', attacker: 'DEU', defender: 'FRA' }),
    ]);

    expect(lines()).toEqual([
      `Bavaria captured, ${grouped('en', 13_100)} left`,
      'Attack on Bavaria repelled',
      'Normandy lost to Germany',
      'Brittany held against Germany',
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(lines()).toEqual([
      `Регион Бавария захвачен, осталось ${grouped('ru', 13_100)}`,
      'Атака на регион Бавария отбита',
      'Регион Нормандия потерян, противник: Германия',
      'Регион Бретань удержан, противник: Германия',
    ]);
  });

  it("tells how many of the player's soldiers deserted unpaid, after the battles", async () => {
    const { fixture, element, lines } = await render([battle({})], 2_000);

    expect(element.querySelector('h2')?.textContent).toBe('Turn report');
    expect(lines()).toEqual([
      'Attack on Bavaria repelled',
      `Unpaid soldiers deserted: ${grouped('en', 2_000)}`,
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(element.querySelector('h2')?.textContent).toBe('Итоги хода');
    expect(lines()[1]).toBe(`Дезертировали без жалованья: ${grouped('ru', 2_000)}`);
  });

  it('shows the deserters of a turn without battles', async () => {
    const { element, lines } = await render([], 2_000);

    expect(element.hidden).toBe(false);
    expect(lines()).toEqual([`Unpaid soldiers deserted: ${grouped('en', 2_000)}`]);
  });

  it('closes with its ✕, and with Escape while it holds the focus', async () => {
    const { element, closed } = await render([battle({})]);
    const close = element.querySelector<HTMLButtonElement>('button.close');

    close?.click();
    close?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(closed()).toBe(2);
  });

  it('stays open for an Escape meant for something else', async () => {
    const { closed } = await render([battle({})]);

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(closed()).toBe(0);
  });

  it('stays hidden with nothing to report', async () => {
    const { element } = await render();

    expect(element.hidden).toBe(true);
  });
});
