import { Component, ElementRef, input, output, viewChild } from '@angular/core';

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
    const dialog = this.dialog().nativeElement;
    // An Escape keeps the last answer in WebKit, as the specification says; clear it per question.
    dialog.returnValue = '';
    dialog.showModal();
  }

  protected closed(returnValue: string): void {
    if (returnValue === 'confirm') this.confirmed.emit();
  }
}
