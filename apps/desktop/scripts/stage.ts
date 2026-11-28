// Lays out the app that Electron runs in build/app: the main process sources, the client build,
// and a package.json of their own, without the workspace's dependencies.
import { cp, readFile, rm, writeFile } from 'node:fs/promises';

import { NAME } from './paths.ts';

const desktop = new URL('../', import.meta.url);
const stage = new URL('build/app/', desktop);

const { version } = JSON.parse(await readFile(new URL('package.json', desktop), 'utf8')) as {
  version: string;
};

await rm(stage, { recursive: true, force: true });
await cp(new URL('src/', desktop), new URL('src/', stage), { recursive: true });
await cp(new URL('../client/dist/client/browser/', desktop), new URL('client/', stage), {
  recursive: true,
});
await writeFile(
  new URL('package.json', stage),
  JSON.stringify({
    name: 'strategist',
    productName: NAME,
    version,
    type: 'module',
    main: 'src/main.ts',
  }),
);
