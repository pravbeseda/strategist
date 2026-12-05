// Replays a game record turn by turn and prints what happened, for analysing the game:
// pnpm --filter @strategist/replay start <record.json>
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { fromRecord, fromSave, loadWorld, replay, ReplayError } from '@strategist/core';

import { commitWarning, describeStart, describeTurn } from './describe.ts';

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
let before = record && fromSave(world, record.start);
if (!record || !before) {
  console.error(`${file} is not a game record of this world.`);
  process.exit(1);
}

const checkout = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const warning = commitWarning(record.commit, checkout);
if (warning) console.warn(warning);
console.log(describeStart(record));
try {
  for (const replayed of replay(world, record)) {
    console.log(['', ...describeTurn(world, before, replayed)].join('\n'));
    before = replayed.turn.state;
  }
} catch (error) {
  if (!(error instanceof ReplayError)) throw error;
  console.error(`\n${error.message}`);
  process.exit(1);
}
