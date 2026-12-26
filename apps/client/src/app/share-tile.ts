import { Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { SHARES_LIMIT } from '@strategist/core';
import type { LockedShare } from '@strategist/core';

import { Hold } from './hold';
import { ICONS } from './icons';

/** A share of the budget as its tile shows it. */
export interface ShareLine {
  readonly key: LockedShare;
  readonly icon: string;
  /** The key of its name. */
  readonly label: string;
  readonly note: { readonly key: string; readonly params: Readonly<Record<string, string>> };
  readonly value: string;
  /** Its percent of the budget, now, also in words, and as the turn began. */
  readonly percent: number;
  readonly percentText: string;
  readonly started: number;
  readonly locked: boolean;
  /** The ends its percent may be moved to; left out for what goes to the treasury. */
  readonly range?: { readonly least: number; readonly most: number };
}

/**
 * A share of the budget: what it is spent on and what that does, a bar of its percent with a mark
 * where the turn began, − and + to move it by a percent, or on and on while held, and its lock. To
 * the keyboard and a screen reader the bar is a slider. What goes to the treasury only has the bar
 * and the lock. The percent is `moved` with each step, and `released` once the player lets it go or
 * `cancelled` when the press turned into scrolling.
 */
@Component({
  selector: 'app-share-tile',
  imports: [Hold, TranslocoPipe],
  template: `
    @let share = tile();
    @let name = share.label | transloco;
    <div class="what">
      <span class="name" [id]="'share-' + share.key">
        <svg viewBox="0 0 512 512" aria-hidden="true"><path [attr.d]="share.icon" /></svg>
        {{ name }}
      </span>
      <span class="note">{{ share.note.key | transloco: share.note.params }}</span>
    </div>
    <span class="number">{{ share.value }}</span>
    <div class="controls">
      @if (share.range; as range) {
        <button
          type="button"
          class="fewer"
          appHold
          [attr.aria-label]="'country.fewer' | transloco: { name }"
          [attr.aria-disabled]="share.percent <= range.least"
          (stepped)="move(share.percent - 1)"
          (released)="released.emit()"
          (cancelled)="cancelled.emit()"
        >
          −
        </button>
      }
      <div class="share">
        <span class="percent">{{ share.percentText }}</span>
        @if (share.percent !== share.started) {
          <span class="was">{{ 'country.was' | transloco: { share: share.started } }}</span>
        }
        <div class="bar">
          <div class="spent" [style.width.%]="share.percent"></div>
          <div class="started" [style.left.%]="share.started"></div>
          @if (share.range) {
            <input
              type="range"
              min="0"
              [max]="limit"
              [value]="share.percent"
              [disabled]="share.locked"
              [attr.aria-label]="'country.' + share.key + 'Share' | transloco"
              (input)="slide($event)"
              (change)="slide($event); released.emit()"
            />
          }
        </div>
      </div>
      @if (share.range; as range) {
        <button
          type="button"
          class="more"
          appHold
          [attr.aria-label]="'country.more' | transloco: { name }"
          [attr.aria-disabled]="share.percent >= range.most"
          (stepped)="move(share.percent + 1)"
          (released)="released.emit()"
          (cancelled)="cancelled.emit()"
        >
          +
        </button>
      }
      <button
        type="button"
        class="lock"
        [attr.aria-label]="'country.lock' | transloco: { name }"
        [attr.aria-pressed]="share.locked"
        (click)="toggled.emit()"
      >
        <svg viewBox="0 0 512 512" aria-hidden="true">
          <path [attr.d]="share.locked ? icons.locked.path : icons.unlocked.path" />
        </svg>
      </button>
    </div>
  `,
  styles: `
    :host {
      display: grid;
      grid-template-columns: 1fr auto;
      padding: 6px 6px 8px;
      border-radius: 9px;
      background: var(--tile);
      font-variant-numeric: tabular-nums;
    }
    .what {
      display: contents;
    }
    .name {
      grid-area: 1 / 1;
      display: flex;
      align-items: center;
      gap: 6px;
      font-weight: 600;
    }
    svg {
      flex: none;
      width: 18px;
      height: 18px;
      fill: currentColor;
    }
    .name svg {
      fill: var(--share);
    }
    .note,
    .was {
      color: var(--muted);
      font-size: 13px;
    }
    .note {
      grid-area: 2 / 1 / auto / -1;
    }
    .number {
      grid-area: 1 / 2;
      padding-left: 12px;
      white-space: nowrap;
    }
    .controls {
      grid-column: 1 / -1;
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 4px;
    }
    button {
      flex: none;
      display: grid;
      place-items: center;
      width: 44px;
      height: 44px;
      padding: 0;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--solid);
      color: inherit;
      font: inherit;
      font-size: 22px;
      font-weight: 600;
      line-height: 1;
      cursor: pointer;
      touch-action: manipulation;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
    }
    button[aria-disabled='true'] {
      opacity: 0.4;
      cursor: default;
    }
    .lock {
      color: var(--muted);
    }
    .lock[aria-pressed='true'] {
      color: var(--locked);
    }
    .share {
      flex: 1;
      min-width: 0;
      text-align: center;
      white-space: nowrap;
    }
    .percent {
      font-weight: 600;
    }
    .was {
      margin-left: 5px;
    }
    .bar {
      position: relative;
      height: 8px;
      margin-top: 4px;
      border-radius: 4px;
      background: var(--border);
    }
    .spent {
      height: 100%;
      border-radius: 4px;
      background: var(--share);
    }
    .started {
      position: absolute;
      top: -4px;
      width: 2px;
      height: 16px;
      margin-left: -1px;
      background: var(--text);
    }
    /* Only the keyboard and a screen reader move it: a touch would throw the share across the bar. */
    input {
      position: absolute;
      inset: -4px 0;
      width: 100%;
      height: 16px;
      margin: 0;
      opacity: 0;
      pointer-events: none;
    }
    button:focus-visible,
    .bar:has(input:focus-visible) {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  `,
  host: {
    role: 'group',
    '[attr.aria-labelledby]': "'share-' + tile().key",
    '[attr.data-line]': 'tile().key',
    '[style.--share]': "'var(--share-' + tile().key + ')'",
  },
})
export class ShareTile {
  readonly tile = input.required<ShareLine>();
  readonly moved = output<number>();
  readonly released = output();
  readonly cancelled = output();
  readonly toggled = output();
  protected readonly icons = ICONS;
  protected readonly limit = SHARES_LIMIT;

  /** Moves the share to `percent`, or as near to it as its range lets it, and tells where. */
  protected move(percent: number): number {
    const { percent: now, range } = this.tile();
    const next = range ? Math.min(range.most, Math.max(range.least, percent)) : now;
    if (next !== now) this.moved.emit(next);
    return next;
  }

  protected slide({ target }: Event): void {
    const slider = target as HTMLInputElement;
    slider.value = String(this.move(Number(slider.value)));
  }
}
