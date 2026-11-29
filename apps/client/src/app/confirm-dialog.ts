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
  styles: `
    dialog {
      max-width: min(360px, calc(100vw - 32px));
      padding: 16px 18px;
      border-radius: 12px;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      box-shadow: var(--shadow);
    }
    dialog::backdrop {
      background: rgb(0 0 0 / 35%);
    }
    h2 {
      margin: 0 0 6px;
      font-size: 17px;
    }
    p {
      margin: 0 0 16px;
      color: var(--muted);
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    button {
      min-height: 40px;
      padding: 0 14px;
      border-radius: 10px;
      border: 1px solid var(--border);
      background: transparent;
      color: var(--text);
      font: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .confirm {
      border-color: transparent;
      background: var(--accent);
      color: var(--on-accent);
    }
    button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  `,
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
