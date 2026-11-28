import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['{packages,tools}/*/test/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: [
        'packages/core/src/**',
        'packages/map-render/src/geometry.ts',
        'tools/map-pipeline/src/{colours,patches,regions,select-units,sources}.ts',
      ],
      thresholds: { lines: 90 },
    },
  },
});
