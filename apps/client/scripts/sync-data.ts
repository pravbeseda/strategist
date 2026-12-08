// Copies the generated map and scenario data, all but the map's preview, into public/data, because
// Angular serves assets only from inside its own workspace. data/ at the repository root stays the
// single source.
import { cp, rm } from 'node:fs/promises';

const source = new URL('../../../data/', import.meta.url);
const target = new URL('../public/data/', import.meta.url);

await rm(target, { recursive: true, force: true });
await cp(source, target, { recursive: true, filter: (path) => !path.endsWith('preview.svg') });
