import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { loadFlagFile, loadSource, sha256 } from '../src/sources.ts';

const bytes = new TextEncoder().encode('{"type":"FeatureCollection","features":[]}');
const source = { file: 'sample.geojson', sha256: sha256(bytes) };

async function emptyCache() {
  return mkdtemp(join(tmpdir(), 'map-pipeline-'));
}

describe('loadSource', () => {
  it('downloads a missing file, verifies it and caches it', async () => {
    const cacheDir = await emptyCache();
    const requested: string[] = [];
    const download = (url: string) => {
      requested.push(url);
      return Promise.resolve(bytes);
    };

    expect(await loadSource(source, cacheDir, download)).toEqual(bytes);
    expect(requested).toEqual([
      'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/sample.geojson',
    ]);
    expect(new Uint8Array(await readFile(join(cacheDir, 'sample.geojson')))).toEqual(bytes);
  });

  it('serves a verified cached file without downloading', async () => {
    const cacheDir = await emptyCache();
    await writeFile(join(cacheDir, 'sample.geojson'), bytes);
    const download = () => Promise.reject(new Error('must not download'));

    expect(await loadSource(source, cacheDir, download)).toEqual(bytes);
  });

  it('replaces a corrupted cached file', async () => {
    const cacheDir = await emptyCache();
    await writeFile(join(cacheDir, 'sample.geojson'), 'corrupted');

    expect(await loadSource(source, cacheDir, () => Promise.resolve(bytes))).toEqual(bytes);
  });

  it('rejects a download whose checksum does not match', async () => {
    const cacheDir = await emptyCache();
    const tampered = new TextEncoder().encode('tampered');

    await expect(loadSource(source, cacheDir, () => Promise.resolve(tampered))).rejects.toThrow(
      `sample.geojson: expected sha256 ${source.sha256}, got ${sha256(tampered)}`,
    );
  });
});

describe('loadFlagFile', () => {
  const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>');
  const commit = '379588b5da95482d6bbf10bd45644a35b0609ea6';

  it('downloads a missing file from the pinned commit and caches it', async () => {
    const cacheDir = await emptyCache();
    const requested: string[] = [];
    const download = (url: string) => {
      requested.push(url);
      return Promise.resolve(svg);
    };

    expect(await loadFlagFile('flags/cz.svg', cacheDir, download)).toEqual(svg);
    expect(requested).toEqual([
      `https://raw.githubusercontent.com/pravbeseda/circle-flags/${commit}/flags/cz.svg`,
    ]);
    expect(
      new Uint8Array(await readFile(join(cacheDir, 'circle-flags', commit, 'flags', 'cz.svg'))),
    ).toEqual(svg);
  });

  it('serves a cached file without downloading', async () => {
    const cacheDir = await emptyCache();
    await loadFlagFile('flags/cz.svg', cacheDir, () => Promise.resolve(svg));
    const download = () => Promise.reject(new Error('must not download'));

    expect(await loadFlagFile('flags/cz.svg', cacheDir, download)).toEqual(svg);
  });
});
