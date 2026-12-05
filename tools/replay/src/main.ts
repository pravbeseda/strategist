// Replays a game record turn by turn and prints what happened, for analysing the game:
// pnpm --filter @strategist/replay start <record.json>
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { fromRecord, fromSave, loadWorld, replay, ReplayError } from '@strategist/core';

import { commitWarning, describePart, describeTurn } from './describe.ts';

const [path] = process.argv.slice(2);
if (path === undefined) {
  console.error('Usage: pnpm --filter @strategist/replay start <record.json>');
  process.exit(2);
}
const read = (file: string | URL): unknown => JSON.parse(readFileSync(file, 'utf8'));
const data = (file: string) => new URL(`../../../data/${file}`, import.meta.url);
const world = loadWorld(
  read(data('maps/europe/map.json')),
  read(data('scenarios/europe-modern/scenario.json')),
);
// pnpm runs the script in this package, so a relative path is taken from where it was called.
const file = resolve(process.env['INIT_CWD'] ?? process.cwd(), path);
const record = fromRecord(world, read(file));
if (!record) {
  console.error(`${file} is not a game record of this world.`);
  process.exit(1);
}

const checkout = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
let failed = false;
for (const [index, part] of record.parts.entries()) {
  console.log(`${index > 0 ? '\n' : ''}${describePart(part, index, record.parts.length)}`);
  const warning = commitWarning(part.commit, checkout);
  if (warning) console.warn(warning.text);
  if (warning?.skip) continue;
  let before = fromSave(world, part.start);
  try {
    for (const replayed of replay(world, part)) {
      if (before) console.log(['', ...describeTurn(world, before, replayed)].join('\n'));
      before = replayed.turn.state;
    }
  } catch (error) {
    if (!(error instanceof ReplayError)) throw error;
    console.error(`\n${error.message}`);
    failed = true;
  }
}
if (failed) process.exit(1);
