import { DestroyRef, Directive, inject, output } from '@angular/core';

/** How long a press takes to become a hold, and the pauses between the steps of one, in ms. */
const HOLD = 400;
const PAUSE = 130;
const SHORT_PAUSE = 45;

/** How many steps a hold makes before its pauses shorten. */
const SLOW_STEPS = 12;

/**
 * A button that steps once when pressed, and over and over while held. A press steps as it is let
 * go, so that one that turns into scrolling does nothing. `released` follows the last step of each.
 */
@Directive({
  selector: 'button[appHold]',
  host: {
    '(pointerdown)': 'press($event)',
    '(pointerup)': 'stop()',
    '(pointercancel)': 'stop()',
    '(pointerleave)': 'stop()',
    '(click)': 'click($event)',
    // A long touch would open the browser's menu.
    '(contextmenu)': '$event.preventDefault()',
  },
})
export class Hold {
  readonly stepped = output();
  readonly released = output();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Whether the press under way, or the last one, became a hold, whose click is no step. */
  private held = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
    });
  }

  protected press({ button }: PointerEvent): void {
    if (button !== 0) return;
    this.held = false;
    let steps = 0;
    const step = () => {
      this.held = true;
      steps++;
      this.stepped.emit();
      this.timer = setTimeout(step, steps < SLOW_STEPS ? PAUSE : SHORT_PAUSE);
    };
    this.timer = setTimeout(step, HOLD);
  }

  protected stop(): void {
    if (this.timer === undefined) return;
    clearTimeout(this.timer);
    this.timer = undefined;
    if (this.held) this.released.emit();
  }

  protected click({ detail }: MouseEvent): void {
    // A key clicks with no detail, whatever the last press was.
    const ended = this.held && detail > 0;
    this.held = false;
    if (ended) return;
    this.stepped.emit();
    this.released.emit();
  }
}
