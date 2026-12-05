// Builds the client with the commit it is built from, which a game record names so that the game
// replays by the same rules, and with its version, the UTC time of the build as `yymmdd-HHMM`, which
// the settings show. Arguments are handed on to `ng build`.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const version = new Date()
  .toISOString()
  .replace(/^\d\d(\d\d)-(\d\d)-(\d\d)T(\d\d):(\d\d).*$/, '$1$2$3-$4$5');
const ng = createRequire(import.meta.url).resolve('@angular/cli/bin/ng.js');
execFileSync(
  process.execPath,
  [
    ng,
    'build',
    '--define',
    `BUILD_COMMIT=${JSON.stringify(commit)}`,
    '--define',
    `BUILD_VERSION=${JSON.stringify(version)}`,
    ...process.argv.slice(2),
  ],
  { stdio: 'inherit' },
);
