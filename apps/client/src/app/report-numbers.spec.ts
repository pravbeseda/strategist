import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { budgetIn } from '@strategist/core';
import type { TurnChanges } from '@strategist/core';
import { describe, expect, it } from 'vitest';

import { GameStore } from './game';
import { ICONS } from './icons';
import { Preferences } from './preferences';
import { playTestGame, TEST_DEVICE, TEST_TRANSLOCO } from './testing';
import { ReportNumbers } from './report-numbers';

/** A turn of recruits and rebels: every cause but those of `quiet` moved something. */
const busy: TurnChanges = {
  treasury: {
    before: 5_306_000_000,
    after: 5_200_000_000,
    causes: { budget: 22_000_000, recruits: -119_000_000, forts: -9_000_000, joined: 0 },
  },
  population: {
    before: 443_800_000,
    after: 447_000_000,
    causes: { growth: 557_000, gained: 2_762_000, lost: 0, army: -119_000, rebels: 0.2 },
  },
  army: {
    before: 6_394_000,
    after: 6_500_000,
    causes: {
      recruited: 119_000,
      joined: 5_000,
      killed: -18_000,
      wentOver: 0,
      deserted: 0,
      disbanded: 0,
    },
  },
  levels: {
    welfare: { before: 79.3, after: 79 },
    culture: { before: 86.96, after: 87 },
    training: { before: 58, after: 59.2 },
  },
};

/** A turn that changed nothing at all. */
const still: TurnChanges = {
  treasury: { before: 7, after: 7, causes: { budget: 0, recruits: 0, forts: 0, joined: 0 } },
  population: { ...busy.population, causes: { growth: 0, gained: 0, lost: 0, army: 0, rebels: 0 } },
  army: busy.army,
  levels: busy.levels,
};

/** Shows `changes` as those of the last of the `turns` ended in a test game. */
async function render(changes: TurnChanges, turns = 0) {
  TestBed.configureTestingModule({
    imports: [ReportNumbers, TEST_TRANSLOCO],
    providers: TEST_DEVICE,
  });
  await playTestGame();
  const game = TestBed.inject(GameStore);
  for (let turn = 0; turn < turns; turn++) game.endTurn();
  const fixture = TestBed.createComponent(ReportNumbers);
  fixture.componentRef.setInput('changes', changes);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const texts = (selector: string) =>
    [...element.querySelectorAll(selector)].map((found) =>
      [...found.querySelectorAll('*')]
        .filter((part) => part.children.length === 0 && part.textContent.trim() !== '')
        .map((part) => part.textContent.trim())
        .join(' '),
    );
  const tiles = () => [...element.querySelectorAll<HTMLButtonElement>('button')];
  return {
    fixture,
    element,
    texts,
    tap: async (index: number) => {
      tiles()[index]?.click();
      await fixture.whenStable();
    },
    open: () => tiles().map((tile) => tile.getAttribute('aria-expanded')),
    speakRussian: async () => {
      TestBed.inject(Preferences).setLanguage('ru');
      TestBed.inject(TranslocoService).setActiveLang('ru');
      await fixture.whenStable();
    },
  };
}

describe('ReportNumbers', () => {
  it('shows what a turn changed in the treasury, the people and the army, and what each came to', async () => {
    const { element, texts, open, speakRussian } = await render(busy);

    expect(texts('button')).toEqual([
      'Treasury −106M 5.2B',
      'Population +3.2M 447M',
      'Army +106K 6.5M',
    ]);
    expect(
      [...element.querySelectorAll('button .change')].map((change) =>
        change.getAttribute('data-tone'),
      ),
    ).toEqual(['war', 'good', 'good']);
    expect(open()).toEqual(['false', 'false', 'false']);
    expect(element.querySelector('.causes')).toBeNull();

    await speakRussian();
    expect(texts('button')[0]).toBe('Казна −106\u00a0млн 5,2\u00a0млрд');
  });

  it('shows each level with its change to a tenth', async () => {
    const { element, texts, speakRussian } = await render(busy);

    expect(texts('.level')).toEqual(['79 −0.3 welfare', '87 0 culture', '59 +1.2 training']);
    expect(
      [...element.querySelectorAll('.level path')].map((path) => path.getAttribute('d')),
    ).toEqual([ICONS.welfare.path, ICONS.culture.path, ICONS.army.path]);
    expect(
      [...element.querySelectorAll('.level .change')].map((change) =>
        change.getAttribute('data-tone'),
      ),
    ).toEqual(['war', 'muted', 'good']);

    await speakRussian();
    expect(texts('.level')).toEqual(['79 −0,3 благосостояние', '87 0 культура', '59 +1,2 выучка']);
  });

  it('opens the causes of one tile at a time, without those that moved nothing', async () => {
    const { texts, tap, open, speakRussian } = await render(busy);

    await tap(1);
    expect(texts('.causes li')).toEqual([
      'growth +557K',
      'regions won +2.8M',
      'left for the army −119K',
    ]);
    await tap(2);
    expect(open()).toEqual(['false', 'false', 'true']);
    expect(texts('.causes li')).toEqual(['recruited +119K', 'came over to us +5K', 'killed −18K']);

    await speakRussian();
    expect(texts('.causes li')).toEqual([
      'набрано +119\u00a0тыс.',
      'перешло к нам +5\u00a0тыс.',
      'убито −18\u00a0тыс.',
    ]);
    await tap(2);
    expect(open()).toEqual(['false', 'false', 'false']);
    expect(texts('.causes')).toEqual([]);
  });

  it('tells the income with its change from the turn before, and what the budget did to the treasury', async () => {
    const { texts, tap } = await render(busy, 3);
    await tap(0);
    const kept = TestBed.inject(GameStore).history()?.frames ?? [];
    const [before = 0, last = 0] = kept
      .slice(-3)
      .flatMap((frame) => budgetIn(frame)?.collected ?? []);
    const compact = new Intl.NumberFormat('en', { notation: 'compact' });

    expect(texts('.causes li')).toEqual([
      `income, against the last turn ${compact.format(last)} +${compact.format(Math.round(last - before))}`,
      'left to the treasury +22M',
      'recruits −119M',
      'forts −9M',
    ]);
  });

  it('tells the income of the first turn alone', async () => {
    const { texts, tap } = await render(busy, 1);
    await tap(0);

    expect(texts('.causes li')[0]).toMatch(/^income [\d.]+M$/);
  });

  it('names the ways a number can go by the way it went', async () => {
    const { texts, tap } = await render({
      ...busy,
      treasury: {
        ...busy.treasury,
        causes: { budget: -38_600_000, recruits: 0, forts: 0, joined: 0 },
      },
      population: {
        ...busy.population,
        causes: { growth: 0, gained: 0, lost: -1_100_000, army: 84_000, rebels: -54_000 },
      },
      army: {
        ...busy.army,
        causes: {
          recruited: 0,
          joined: 0,
          killed: 0,
          wentOver: -48_000,
          deserted: -84_000,
          disbanded: -50_000,
        },
      },
    });

    await tap(0);
    expect(texts('.causes li')).toEqual(['taken from the treasury −39M']);
    await tap(1);
    expect(texts('.causes li')).toEqual([
      'regions lost −1.1M',
      'back from the army +84K',
      'joined the rebels −54K',
    ]);
    await tap(2);
    expect(texts('.causes li')).toEqual([
      'went over to the rebels −48K',
      'deserted −84K',
      'disbanded −50K',
    ]);
  });

  it('says so when nothing moved a number', async () => {
    const { element, texts, tap } = await render(still);

    expect(texts('button')[0]).toBe('Treasury 0 7');
    expect(element.querySelector('button .change')?.getAttribute('data-tone')).toBe('muted');
    await tap(0);
    expect(element.querySelector('.causes')?.textContent.trim()).toBe('no change');
  });

  it('keeps the open tile for the reports to come', async () => {
    const { tap } = await render(busy);
    await tap(2);

    expect(TestBed.inject(Preferences).reportTile()).toBe('army');
    const next = TestBed.createComponent(ReportNumbers);
    next.componentRef.setInput('changes', still);
    await next.whenStable();
    expect(
      [...(next.nativeElement as HTMLElement).querySelectorAll('button')].map((tile) =>
        tile.getAttribute('aria-expanded'),
      ),
    ).toEqual(['false', 'false', 'true']);
  });
});
