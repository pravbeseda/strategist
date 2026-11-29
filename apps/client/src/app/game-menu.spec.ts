import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { GameMenu } from './game-menu';
import { GameStore } from './game';
import { loadTestWorld, stubDialogs, TEST_DEVICE, TEST_TRANSLOCO } from './testing';

async function render({ started = true } = {}) {
  stubDialogs();
  TestBed.configureTestingModule({ imports: [GameMenu, TEST_TRANSLOCO], providers: TEST_DEVICE });
  const game = TestBed.inject(GameStore);
  if (started) {
    await loadTestWorld();
    game.endTurn();
    game.endTurn();
  }
  const fixture = TestBed.createComponent(GameMenu);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const click = async (text: string) => {
    const button = [...element.querySelectorAll('button')].find(
      (candidate) => candidate.textContent.trim() === text || candidate.ariaLabel === text,
    );
    if (!button) throw new Error(`no button "${text}"`);
    button.click();
    await fixture.whenStable();
    return button;
  };
  return { element, game, click, dialog: () => element.querySelector('dialog') };
}

describe('GameMenu', () => {
  it('keeps New game behind the menu button', async () => {
    const { element, click } = await render();
    expect(element.textContent).not.toContain(en.menu.newGame);

    await click(en.menu.open);

    expect(element.textContent).toContain(en.menu.newGame);
  });

  it('asks before starting a new game and keeps the game when cancelled', async () => {
    const { game, click, dialog } = await render();

    await click(en.menu.open);
    await click(en.menu.newGame);
    expect(dialog()?.open).toBe(true);

    await click(en.newGame.cancel);
    expect(dialog()?.open).toBe(false);
    expect(game.state()?.turn).toBe(3);
  });

  it('offers a new game only once the game has started', async () => {
    const { click } = await render({ started: false });

    await click(en.menu.open);
    const newGame = await click(en.menu.newGame);

    expect(newGame.disabled).toBe(true);
  });

  it('keeps the game on Escape after an earlier new game was confirmed', async () => {
    const { game, click, dialog } = await render();
    await click(en.menu.open);
    await click(en.menu.newGame);
    await click(en.newGame.confirm);
    game.endTurn();
    game.endTurn();

    await click(en.menu.open);
    await click(en.menu.newGame);
    dialog()?.close();

    expect(game.state()?.turn).toBe(3);
  });

  it('starts a new game once confirmed', async () => {
    const { game, click } = await render();

    await click(en.menu.open);
    await click(en.menu.newGame);
    await click(en.newGame.confirm);

    expect(game.state()?.turn).toBe(1);
  });
});
