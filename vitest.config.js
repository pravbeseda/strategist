import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{apps,packages,tools}/*/test/**/*.test.ts'],
    setupFiles: ['packages/core/test/army-rules.ts'],
    coverage: {
      provider: 'v8',
      include: [
        'apps/desktop/src/assets.ts',
        'packages/core/src/**',
        'packages/map-render/src/geometry.ts',
        'tools/map-pipeline/src/{colours,patches,population,regions,select-units,sources}.ts',
        'tools/replay/src/describe.ts',
      ],
      thresholds: { lines: 90 },
    },
  },
});
