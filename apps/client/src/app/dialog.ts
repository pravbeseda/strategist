import { afterNextRender, Directive, ElementRef, inject } from '@angular/core';
import type { Injector } from '@angular/core';

/**
 * Opens `dialog` as a modal question, its last answer cleared: an Escape keeps that answer in
 * WebKit, as the specification says. Content rendered as the dialog opens comes too late for
 * `autofocus`, so `focus`, when given, names what takes the focus after the next render.
 */
export function openModal(
  dialog: HTMLDialogElement,
  focus?: { readonly target: () => HTMLElement | undefined; readonly injector: Injector },
): void {
  dialog.returnValue = '';
  dialog.showModal();
  if (focus) afterNextRender(() => focus.target()?.focus(), { injector: focus.injector });
}

/**
 * Closes a window that asks nothing on a press beside it. The press has to begin there too: a drag
 * that slips off a list or a chart closes nothing.
 */
@Directive({
  selector: 'dialog[appClosesOutside]',
  host: { '(pointerdown)': 'press($event)', '(click)': 'release($event)' },
})
export class ClosesOutside {
  private readonly dialog = inject<ElementRef<HTMLDialogElement>>(ElementRef).nativeElement;
  private pressed = false;

  protected press(event: MouseEvent): void {
    this.pressed = this.isBeside(event);
  }

  protected release(event: MouseEvent): void {
    if (this.pressed && this.isBeside(event)) this.dialog.close();
    this.pressed = false;
  }

  /** The backdrop's events come to the dialog itself, as those of its padding do. */
  private isBeside({ target, clientX, clientY }: MouseEvent): boolean {
    const { left, right, top, bottom } = this.dialog.getBoundingClientRect();
    const within = clientX >= left && clientX <= right && clientY >= top && clientY <= bottom;
    return target === this.dialog && !within;
  }
}
