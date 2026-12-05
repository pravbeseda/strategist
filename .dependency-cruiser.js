/** @type {import('dependency-cruiser').IConfiguration} */
export default {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-unresolvable',
      comment:
        'geojson and topojson-specification exist only as @types packages, which TypeScript checks.',
      severity: 'error',
      from: {},
      to: { couldNotResolve: true, pathNot: '^(geojson|topojson-specification)$' },
    },
    {
      name: 'core-is-pure',
      comment: 'Core sources import only other core sources: no npm packages, no Node built-ins.',
      severity: 'error',
      from: { path: '^packages/core/src/' },
      to: { pathNot: '^packages/core/src/' },
    },
    {
      name: 'map-render-stays-below-apps',
      comment: 'The renderer knows the core only: no apps, no tools, no Angular.',
      severity: 'error',
      from: { path: '^packages/map-render/' },
      to: { path: ['^apps/', '^tools/', '(^|/)node_modules/@angular/'] },
    },
    {
      name: 'client-stays-off-shells-and-tools',
      severity: 'error',
      from: { path: '^apps/client/' },
      to: { path: ['^apps/(desktop|mobile)/', '^tools/'] },
    },
    {
      name: 'shells-load-the-client-build-only',
      comment: 'Electron and Capacitor load the built client, never workspace sources.',
      severity: 'error',
      from: { path: '^apps/(desktop|mobile)/' },
      to: { path: ['^packages/', '^tools/', '^apps/client/'] },
    },
    {
      name: 'pipeline-uses-core-only',
      severity: 'error',
      from: { path: '^tools/map-pipeline/' },
      to: { path: ['^apps/', '^packages/map-render/'] },
    },
    {
      name: 'replay-uses-core-only',
      severity: 'error',
      from: { path: '^tools/replay/' },
      to: { path: ['^apps/', '^packages/map-render/', '^tools/map-pipeline/'] },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: {
      path: ['(^|/)(coverage|dist)/', '^apps/desktop/(build|out)/', '^apps/mobile/(android|ios)/'],
    },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'tsconfig.base.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'default'],
      extensions: ['.ts', '.js'],
    },
  },
};
