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

  it('remembers that the player has picked a region', () => {
    const selection = store();
    expect(selection.picked()).toBe(false);

    selection.pick(undefined);
    expect(selection.picked()).toBe(false);

    selection.pick('brittany');
    selection.pick('brittany');
    expect(selection.picked()).toBe(true);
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
});
