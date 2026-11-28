// Packages build/app for this machine's OS into out/: an asar archive, hardened fuses, and on
// macOS an ad-hoc signature, without which Apple Silicon refuses to launch the app.
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { FuseV1Options, FuseVersion, flipFuses } from '@electron/fuses';
import { packager } from '@electron/packager';

import { NAME, appDirectory, executablePath } from './paths.ts';

const desktop = new URL('../', import.meta.url);
const electron = createRequire(import.meta.url)('electron/package.json') as { version: string };

await packager({
  dir: fileURLToPath(new URL('build/app/', desktop)),
  out: fileURLToPath(new URL('out/', desktop)),
  name: NAME,
  appBundleId: 'dev.kalugaman.strategist',
  electronVersion: electron.version,
  asar: true,
  overwrite: true,
});

await flipFuses(executablePath, {
  version: FuseVersion.V1,
  [FuseV1Options.RunAsNode]: false,
  [FuseV1Options.EnableCookieEncryption]: true,
  [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
  // shortcut: Playwright attaches through --inspect, so every build keeps it; turn it off for
  // release builds once releases are made.
  [FuseV1Options.EnableNodeCliInspectArguments]: true,
  [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
  [FuseV1Options.OnlyLoadAppFromAsar]: true,
  [FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
});

if (process.platform === 'darwin') {
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', join(appDirectory, `${NAME}.app`)]);
}
