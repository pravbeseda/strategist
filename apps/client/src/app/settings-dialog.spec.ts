import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import en from '../../public/i18n/en.json';
import { Preferences } from './preferences';
import { SettingsDialog, VERSION } from './settings-dialog';
import { stubDialogs, TEST_DEVICE, TEST_TRANSLOCO } from './testing';

async function render() {
  stubDialogs();
  TestBed.configureTestingModule({
    imports: [SettingsDialog, TEST_TRANSLOCO],
    providers: [...TEST_DEVICE, { provide: VERSION, useValue: '261205-1432' }],
  });
  const fixture = TestBed.createComponent(SettingsDialog);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const click = async (selector: string) => {
    const button = element.querySelector<HTMLButtonElement>(selector);
    if (!button) throw new Error(`no button "${selector}"`);
    button.click();
    await fixture.whenStable();
    return button;
  };
  return { fixture, element, click, dialog: () => element.querySelector('dialog') };
}

describe('SettingsDialog', () => {
  it('opens under its title and closes', async () => {
    const { fixture, element, click, dialog } = await render();
    expect(dialog()?.open).toBe(false);

    fixture.componentInstance.open();
    expect(dialog()?.open).toBe(true);
    expect(element.querySelector('h2')?.textContent.trim()).toBe(en.settings.title);

    await click('.actions button');
    expect(dialog()?.open).toBe(false);
  });

  it('credits the authors of the icons, of the flags and of the data', async () => {
    const { element } = await render();

    expect(
      [...element.querySelectorAll('.credit')].map((credit) => credit.textContent.trim()),
    ).toEqual([
      'Icons: Delapouite, Lorc, Sbed, Skoll (game-icons.net), CC BY 3.0',
      'Flags: Circle Flags (HatScripts), MIT',
      'Income of countries: World Bank, CC BY 4.0',
    ]);
  });

  it('shows the version of the build', async () => {
    const { element } = await render();

    expect(element.querySelector('.version')?.textContent.trim()).toBe('Version 261205-1432');
  });

  it('switches the language', async () => {
    const { click } = await render();

    const russian = await click('[data-language="ru"]');

    expect(TestBed.inject(Preferences).language()).toBe('ru');
    expect(russian.getAttribute('aria-pressed')).toBe('true');
  });

  it('switches the theme', async () => {
    const { click } = await render();

    const dark = await click('[data-theme-choice="dark"]');

    expect(TestBed.inject(Preferences).theme()).toBe('dark');
    expect(dark.getAttribute('aria-pressed')).toBe('true');
    expect(dark.getAttribute('aria-label')).toBe(en.settings.dark);
  });
});
