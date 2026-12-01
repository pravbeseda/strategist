import { afterNextRender } from '@angular/core';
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
