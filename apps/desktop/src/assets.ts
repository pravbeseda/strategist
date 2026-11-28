import { isAbsolute, join, relative, sep } from 'node:path';

/** The file under `root` that an app-scheme URL asks for, or `undefined` when it points elsewhere. */
export function assetPath(root: string, url: string): string | undefined {
  let pathname: string;
  try {
    pathname = decodeURIComponent(new URL(url).pathname);
  } catch {
    return undefined;
  }
  const path = join(root, pathname === '/' ? 'index.html' : pathname);
  const inside = relative(root, path);
  if (inside === '..' || inside.startsWith(`..${sep}`) || isAbsolute(inside)) return undefined;
  return path;
}
