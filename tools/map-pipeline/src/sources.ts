import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const NATURAL_EARTH =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson';
const CIRCLE_FLAGS_COMMIT = '379588b5da95482d6bbf10bd45644a35b0609ea6';
const CIRCLE_FLAGS = `https://raw.githubusercontent.com/pravbeseda/circle-flags/${CIRCLE_FLAGS_COMMIT}`;

export interface Source {
  readonly file: string;
  readonly sha256: string;
}

/** Natural Earth 5.1.2 layers; the checksums were cross-checked against the tag's git blob hashes. */
export const SOURCES = {
  countries: {
    file: 'ne_10m_admin_0_countries_lakes.geojson',
    sha256: '4caf607838c3cfd211a52edda259e315513390a717a11067c5eb280f766cfb78',
  },
  provinces: {
    file: 'ne_10m_admin_1_states_provinces_lakes.geojson',
    sha256: 'ff5e330cf097a639cc413ab849814d605ba76307235e3a9eba5d1aa0491beba1',
  },
  disputedAreas: {
    file: 'ne_10m_admin_0_disputed_areas.geojson',
    sha256: '9cafef8b7dfb6b164dc58f218f981f4ace9f716f6c03795d4c62d1ac9f3d50f5',
  },
  places: {
    file: 'ne_10m_populated_places.geojson',
    sha256: '9b8e3de09048ef00dfc70357dbb9fa324493f214b5e0ae4daf1aa79a8d10116b',
  },
} as const satisfies Record<string, Source>;

export type Download = (url: string) => Promise<Uint8Array>;

export function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** Returns the source's bytes from the cache, downloading and verifying them when missing or stale. */
export async function loadSource(
  source: Source,
  cacheDir: string,
  download: Download = fetchBytes,
): Promise<Uint8Array> {
  const path = join(cacheDir, source.file);
  const cached = await readIfPresent(path);
  if (cached && sha256(cached) === source.sha256) return cached;

  const bytes = await download(`${NATURAL_EARTH}/${source.file}`);
  const actual = sha256(bytes);
  if (actual !== source.sha256) {
    throw new Error(`${source.file}: expected sha256 ${source.sha256}, got ${actual}`);
  }
  await mkdir(cacheDir, { recursive: true });
  await writeFile(path, bytes);
  return bytes;
}

/**
 * Returns a file of circle-flags (`flags/cz.svg`, `LICENSE.md`) at the pinned commit, from the cache
 * or downloaded; a commit cannot change, so no checksum.
 */
export async function loadFlagFile(
  file: string,
  cacheDir: string,
  download: Download = fetchBytes,
): Promise<Uint8Array> {
  const path = join(cacheDir, 'circle-flags', CIRCLE_FLAGS_COMMIT, file);
  const cached = await readIfPresent(path);
  if (cached) return cached;

  const bytes = await download(`${CIRCLE_FLAGS}/${file}`);
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, bytes);
  return bytes;
}

async function readIfPresent(path: string): Promise<Uint8Array | undefined> {
  try {
    return new Uint8Array(await readFile(path));
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
    throw error;
  }
}

async function fetchBytes(url: string): Promise<Uint8Array> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${String(response.status)}`);
  return new Uint8Array(await response.arrayBuffer());
}
