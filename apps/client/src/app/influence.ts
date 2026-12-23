import { Injectable, signal } from '@angular/core';

/** The colour of a region whose people hold no attitude towards the player, and of one that adores them. */
const RAMP = { from: [244, 240, 230], to: [49, 27, 120] } as const;

/** The best attitude there is. */
const BEST = 100;

/** The colour the influence map gives a region by the attitude of its people towards the player. */
export function influenceColour(attitude: number): string {
  const channels = RAMP.from.map((pale, index) =>
    Math.round(pale + ((RAMP.to[index] ?? 0) - pale) * (attitude / BEST)),
  );
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

/** Whether the map shows the influence of the player in place of the countries' colours. */
@Injectable({ providedIn: 'root' })
export class InfluenceStore {
  private readonly on = signal(false);

  readonly shown = this.on.asReadonly();

  toggle(): void {
    this.on.update((shown) => !shown);
  }
}
