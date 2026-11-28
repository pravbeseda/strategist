import { defineConfig, devices } from '@playwright/test';

// Chromium's automatic software WebGL fallback is deprecated; GPU-less CI runners need it explicitly.
const softwareWebGl = {
  launchOptions: { args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] },
};
const port = 4300;

export default defineConfig({
  testDir: '.',
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: { baseURL: `http://localhost:${String(port)}`, trace: 'retain-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], ...softwareWebGl } },
    { name: 'phone', use: { ...devices['Pixel 7'], ...softwareWebGl } },
  ],
  webServer: {
    command: `pnpm start --port ${String(port)}`,
    url: `http://localhost:${String(port)}`,
    reuseExistingServer: !process.env['CI'],
    timeout: 180_000,
  },
});
