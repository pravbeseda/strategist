// Builds the client with the commit it is built from, which a game record names so that the game
// replays by the same rules. Arguments are handed on to `ng build`.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const ng = createRequire(import.meta.url).resolve('@angular/cli/bin/ng.js');
execFileSync(
  process.execPath,
  [ng, 'build', '--define', `BUILD_COMMIT=${JSON.stringify(commit)}`, ...process.argv.slice(2)],
  { stdio: 'inherit' },
);
