import { DOCUMENT, Injectable, inject } from '@angular/core';

import { GameStore } from './game';

/**
 * Hands the record of the game in progress to the player as a file: through the system's share
 * sheet where it takes the file, to a chat or AirDrop among others, and as a download elsewhere.
 */
// shortcut: the mobile apps can neither share nor download the record; add the Capacitor Share
// plugin once testers play there.
@Injectable({ providedIn: 'root' })
export class RecordSharing {
  private readonly game = inject(GameStore);
  private readonly document = inject(DOCUMENT);

  /** Shares the record, named after the player's country and the turn; nothing without a game. */
  async share(): Promise<void> {
    const record = this.game.record();
    const state = this.game.state();
    if (!record || !state) return;
    const name = `strategist-${state.country}-turn-${String(state.turn)}`;
    const json = JSON.stringify(record);
    // Chromium's share sheet takes a .txt but refuses a .json, which canShare accepts all the same.
    const file = new File([json], `${name}.txt`, { type: 'text/plain' });
    const navigator = this.document.defaultView?.navigator;
    if (navigator && 'canShare' in navigator && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (error) {
        // An AbortError is the player closing the share sheet.
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    this.download(new File([json], `${name}.json`, { type: 'application/json' }));
  }

  private download(file: File): void {
    const url = URL.createObjectURL(file);
    const link = this.document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    // The download has read the file by the next task.
    setTimeout(() => {
      URL.revokeObjectURL(url);
    });
  }
}
