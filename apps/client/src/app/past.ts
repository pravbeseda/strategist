import { InjectionToken } from '@angular/core';
import type { GameRecord, HistoryFrame, World } from '@strategist/core';

export interface PastRequest {
  readonly world: World;
  readonly record: GameRecord;
}

/** How far the replay is, or what it gave. */
export type PastAnswer =
  { readonly percent: number } | { readonly frames: readonly HistoryFrame[] };

/** Plays the turns of `record` again, telling how many percent of them are done; see `pastOf`. */
export type SeekPast = (
  request: PastRequest,
  onPercent: (percent: number) => void,
) => Promise<readonly HistoryFrame[]>;

export const SEEK_PAST = new InjectionToken<SeekPast>('seek past', {
  factory: () => seekInWorker,
});

const seekInWorker: SeekPast = (request, onPercent) =>
  new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./past.worker', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<PastAnswer>) => {
      if ('percent' in data) {
        onPercent(data.percent);
        return;
      }
      worker.terminate();
      resolve(data.frames);
    };
    worker.onerror = ({ message }) => {
      worker.terminate();
      reject(new Error(`The past of the game could not be played again: ${message}`));
    };
    worker.postMessage(request);
  });
