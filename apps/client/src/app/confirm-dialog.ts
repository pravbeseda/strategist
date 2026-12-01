import { Component, ElementRef, input, output, viewChild } from '@angular/core';

import { openModal } from './dialog';

/** A modal question with a confirm and a cancel button; Esc cancels. */
@Component({
  selector: 'app-confirm-dialog',
  template: `
    <dialog #dialog [attr.aria-label]="title()" (close)="closed(dialog.returnValue)">
      <h2>{{ title() }}</h2>
      <p>{{ message() }}</p>
      <div class="actions">
        <button type="button" autofocus (click)="dialog.close('cancel')">
          {{ cancelLabel() }}
        </button>
        <button type="button" class="confirm" (click)="dialog.close('confirm')">
          {{ confirmLabel() }}
        </button>
      </div>
    </dialog>
  `,
  styleUrl: './dialog.css',
})
export class ConfirmDialog {
  readonly title = input.required<string>();
  readonly message = input.required<string>();
  readonly confirmLabel = input.required<string>();
  readonly cancelLabel = input.required<string>();
  readonly confirmed = output();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(): void {
    openModal(this.dialog().nativeElement);
  }

  protected closed(returnValue: string): void {
    if (returnValue === 'confirm') this.confirmed.emit();
  }
}
