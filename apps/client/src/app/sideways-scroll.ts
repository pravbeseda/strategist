import { DestroyRef, Directive, ElementRef, inject, signal } from '@angular/core';

/**
 * A row that scrolls sideways once its buttons do not fit: by a finger, a trackpad or a mouse wheel.
 * The pressed button comes to the middle as the row appears and when it is pressed. The class
 * `before` or `after` says that there is more on that side.
 */
@Directive({
  selector: '[appSidewaysScroll]',
  host: {
    '[class.before]': 'before()',
    '[class.after]': 'after()',
    '(scroll)': 'look()',
    '(wheel)': 'turn($event)',
    '(click)': 'press($event)',
  },
})
export class SidewaysScroll {
  protected readonly before = signal(false);
  protected readonly after = signal(false);
  private readonly row = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    const resize = new ResizeObserver(() => {
      this.centre(this.row.querySelector<HTMLElement>('[aria-pressed="true"]'));
      this.look();
    });
    resize.observe(this.row);
    inject(DestroyRef).onDestroy(() => {
      resize.disconnect();
    });
  }

  protected look(): void {
    const { scrollLeft, clientWidth, scrollWidth } = this.row;
    this.before.set(scrollLeft > 1);
    this.after.set(scrollLeft + clientWidth < scrollWidth - 1);
  }

  /** A wheel that turns one way only moves a row that has more to show. */
  protected turn(event: WheelEvent): void {
    if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    if (this.row.scrollWidth <= this.row.clientWidth) return;
    event.preventDefault();
    this.row.scrollLeft += event.deltaY;
  }

  protected press({ target }: Event): void {
    if (target instanceof Element) this.centre(target.closest('button'));
  }

  private centre(button: HTMLElement | null): void {
    if (!button) return;
    this.row.scrollLeft = button.offsetLeft - (this.row.clientWidth - button.offsetWidth) / 2;
  }
}
