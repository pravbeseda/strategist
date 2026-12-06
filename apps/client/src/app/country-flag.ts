import { Component, computed, input } from '@angular/core';
import type { CountryId } from '@strategist/core';

import { flagUrl } from './world';

/** A country's round flag, beside its name and so decorative; the place it stands in sizes it. */
@Component({
  selector: 'app-country-flag',
  template: `<img [src]="src()" alt="" />`,
  styles: `
    :host {
      display: block;
      flex: none;
    }
    img {
      display: block;
      width: 100%;
      height: 100%;
      border-radius: 50%;
      box-shadow: 0 0 0 1px var(--border);
    }
  `,
})
export class CountryFlag {
  readonly country = input.required<CountryId>();
  protected readonly src = computed(() => flagUrl(this.country()));
}
