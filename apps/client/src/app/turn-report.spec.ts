import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import type { Battle } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import type { Report } from './game';
import { Preferences } from './preferences';
import { playTestGame, TEST_DEVICE, TEST_TRANSLOCO } from './testing';
import { TurnReport } from './turn-report';

const battle = (changes: Partial<Battle>): Battle => ({
  region: 'bavaria',
  attacker: 'FRA',
  defender: 'DEU',
  attackers: 1,
  defenders: 1,
  attackersLeft: 0,
  defendersLeft: 1,
  captured: false,
  ...changes,
});

/**
 * Shows the player of France `report`, its parts not given empty, or no report at all, and counts
 * the times the report asks to close.
 */
async function render(report?: Partial<Report>) {
  TestBed.configureTestingModule({ imports: [TurnReport, TEST_TRANSLOCO], providers: TEST_DEVICE });
  await playTestGame();
  const fixture = TestBed.createComponent(TurnReport);
  fixture.componentRef.setInput(
    'report',
    report && { battles: [], declarations: [], destroyed: [], peace: [], deserters: 0, ...report },
  );
  let closed = 0;
  fixture.componentInstance.closed.subscribe(() => closed++);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  return {
    fixture,
    element,
    closed: () => closed,
    lines: () =>
      [...element.querySelectorAll('li')].map(({ textContent }) =>
        textContent.replace(/[ \n]+/g, ' ').trim(),
      ),
  };
}

const grouped = (language: string, soldiers: number) =>
  new Intl.NumberFormat(language).format(soldiers);

describe('TurnReport', () => {
  it("lists the battles the player fought, each with both sides and the player's survivors, in the active language", async () => {
    const { fixture, lines } = await render({
      battles: [
        battle({ attackers: 13_200, defenders: 100, attackersLeft: 13_000, captured: true }),
        battle({ attackers: 100, defenders: 52_400, defendersLeft: 52_350 }),
        battle({
          region: 'normandy',
          attacker: 'DEU',
          defender: 'FRA',
          attackers: 30_000,
          defenders: 10_000,
          attackersLeft: 10_000,
          defendersLeft: 0,
          captured: true,
        }),
        battle({
          region: 'brittany',
          attacker: 'DEU',
          defender: 'FRA',
          attackers: 20_000,
          defenders: 10_448,
          defendersLeft: 448,
        }),
      ],
    });
    const sides = (labels: readonly string[], language: string, ...counts: number[]) =>
      labels
        .map((label, index) => `${label}: ${grouped(language, counts[index] ?? 0)}`)
        .join(' · ');
    const en = ['Ours', 'enemy', 'survived'];
    const ru = ['Наши', 'противник', 'уцелело'];

    expect(lines()).toEqual([
      `Bavaria captured ${sides(en, 'en', 13_200, 100, 13_000)}`,
      `Attack on Bavaria repelled ${sides(en, 'en', 100, 52_400, 0)}`,
      `Normandy lost to Germany ${sides(en, 'en', 10_000, 30_000, 0)}`,
      `Brittany held against Germany ${sides(en, 'en', 10_448, 20_000, 448)}`,
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(lines()).toEqual([
      `Регион Бавария захвачен ${sides(ru, 'ru', 13_200, 100, 13_000)}`,
      `Атака на регион Бавария отбита ${sides(ru, 'ru', 100, 52_400, 0)}`,
      `Регион Нормандия потерян, противник: Германия ${sides(ru, 'ru', 10_000, 30_000, 0)}`,
      `Регион Бретань удержан, противник: Германия ${sides(ru, 'ru', 10_448, 20_000, 448)}`,
    ]);
  });

  it("tells how many of the player's soldiers deserted unpaid, after the battles", async () => {
    const { fixture, element, lines } = await render({ battles: [battle({})], deserters: 2_000 });

    expect(element.querySelector('h2')?.textContent).toBe('Turn report');
    expect(lines()).toEqual([
      'Attack on Bavaria repelled Ours: 1 · enemy: 1 · survived: 0',
      `Unpaid soldiers deserted: ${grouped('en', 2_000)}`,
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(element.querySelector('h2')?.textContent).toBe('Итоги хода');
    expect(lines()[1]).toBe(`Дезертировали без жалованья: ${grouped('ru', 2_000)}`);
  });

  it('shows the deserters of a turn without battles', async () => {
    const { element, lines } = await render({ deserters: 2_000 });

    expect(element.hidden).toBe(false);
    expect(lines()).toEqual([`Unpaid soldiers deserted: ${grouped('en', 2_000)}`]);
  });

  it('puts each declaration of war first, before the battles, in the active language', async () => {
    const { fixture, lines } = await render({
      battles: [battle({})],
      declarations: [
        { country: 'AUT', enemy: 'FRA' },
        { country: 'DEU', enemy: 'FRA' },
      ],
    });

    expect(lines()).toEqual([
      'Austria declares war',
      'Germany declares war',
      'Attack on Bavaria repelled Ours: 1 · enemy: 1 · survived: 0',
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(lines().slice(0, 2)).toEqual([
      'Австрия: мы объявляем вам войну',
      'Германия: мы объявляем вам войну',
    ]);
  });

  it('names each war between two other countries after those on the player, the declaring country first, and each peace after the countries destroyed', async () => {
    const { fixture, lines } = await render({
      battles: [battle({ captured: true, attackersLeft: 1, defendersLeft: 0 })],
      declarations: [
        { country: 'DEU', enemy: 'AUT' },
        { country: 'AUT', enemy: 'FRA' },
      ],
      destroyed: ['DEU'],
      peace: [['AUT', 'DEU']],
      deserters: 2_000,
    });

    expect(lines()).toEqual([
      'Austria declares war',
      'War: Germany – Austria',
      'Bavaria captured Ours: 1 · enemy: 1 · survived: 1',
      'Germany is destroyed',
      'Peace: Austria – Germany',
      `Unpaid soldiers deserted: ${grouped('en', 2_000)}`,
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect([lines()[1], lines()[4]]).toEqual([
      'Война: Германия — Австрия',
      'Мир: Австрия — Германия',
    ]);
  });

  it('names each country destroyed after the battles, in the active language', async () => {
    const { fixture, lines } = await render({
      battles: [battle({ captured: true, attackersLeft: 1, defendersLeft: 0 })],
      destroyed: ['DEU'],
      deserters: 2_000,
    });

    expect(lines()).toEqual([
      'Bavaria captured Ours: 1 · enemy: 1 · survived: 1',
      'Germany is destroyed',
      `Unpaid soldiers deserted: ${grouped('en', 2_000)}`,
    ]);

    TestBed.inject(Preferences).setLanguage('ru');
    TestBed.inject(TranslocoService).setActiveLang('ru');
    await fixture.whenStable();
    expect(lines()[1]).toBe('Страна уничтожена: Германия');
  });

  it('shows a declaration of war on a turn without battles', async () => {
    const { element, lines } = await render({ declarations: [{ country: 'DEU', enemy: 'FRA' }] });

    expect(element.hidden).toBe(false);
    expect(lines()).toEqual(['Germany declares war']);
  });

  it('closes with its ✕, and with Escape while it holds the focus', async () => {
    const { element, closed } = await render({ battles: [battle({})] });
    const close = element.querySelector<HTMLButtonElement>('button.close');

    close?.click();
    close?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(closed()).toBe(2);
  });

  it('stays open for an Escape meant for something else', async () => {
    const { closed } = await render({ battles: [battle({})] });

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(closed()).toBe(0);
  });

  it('stays hidden with nothing to report', async () => {
    const { element } = await render();

    expect(element.hidden).toBe(true);
  });
});
