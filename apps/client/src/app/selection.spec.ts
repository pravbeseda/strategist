import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { SelectionStore } from './selection';

describe('SelectionStore', () => {
  const store = () => TestBed.inject(SelectionStore);

  it('selects the picked region and switches to another one', () => {
    const selection = store();

    selection.pick('brittany');
    expect(selection.selected()).toBe('brittany');

    selection.pick('bavaria');
    expect(selection.selected()).toBe('bavaria');
  });

  it('clears the selection when the selected region is picked again or nothing is', () => {
    const selection = store();

    selection.pick('brittany');
    selection.pick('brittany');
    expect(selection.selected()).toBeUndefined();

    selection.pick('bavaria');
    selection.pick(undefined);
    expect(selection.selected()).toBeUndefined();
  });

  it("highlights the player's own country until asked again or a region is picked", () => {
    const selection = store();
    selection.pick('brittany');

    selection.toggleCountry();
    expect(selection.countryShown()).toBe(true);
    expect(selection.selected()).toBe('brittany');

    selection.toggleCountry();
    expect(selection.countryShown()).toBe(false);

    selection.toggleCountry();
    selection.pick('bavaria');
    expect(selection.countryShown()).toBe(false);
  });

  it("highlights a region in place of the player's country until a pick or the country", () => {
    const selection = store();
    selection.pick('brittany');
    selection.toggleCountry();

    selection.showRegion('bavaria');
    expect(selection.regionShown()).toBe('bavaria');
    expect(selection.countryShown()).toBe(false);
    expect(selection.selected()).toBe('brittany');

    selection.toggleCountry();
    expect(selection.regionShown()).toBeUndefined();
    expect(selection.countryShown()).toBe(true);

    selection.showRegion('bavaria');
    selection.pick(undefined);
    expect(selection.regionShown()).toBeUndefined();
  });
});
