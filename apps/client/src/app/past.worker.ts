import { pastOf } from '@strategist/core';

import type { PastAnswer, PastRequest } from './past';

/** Plays a record again away from the page, which stays quick meanwhile. */
addEventListener('message', ({ data }: MessageEvent<PastRequest>) => {
  const { world, record } = data;
  const turns = record.parts.reduce((sum, part) => sum + part.turns.length, 0);
  const answer = (message: PastAnswer) => {
    postMessage(message);
  };
  let done = 0;
  const frames = pastOf(world, record, () => {
    const before = percentOf(done, turns);
    done++;
    const percent = percentOf(done, turns);
    if (percent > before) answer({ percent });
  });
  answer({ frames });
});

const percentOf = (done: number, turns: number) => Math.floor((100 * done) / turns);
