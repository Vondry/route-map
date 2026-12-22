import { defineConfig, devices } from '@playwright/test';

const PORT = 4179;

/**
 * Real browsers, headless, offline: the example pages (examples/) are served by Vite and every map request goes to the
 * fixtures (test/e2e/offline.ts). WebGL runs in software: SwiftShader in Chromium, the engines' own in WebKit / Firefox.
 * Headless Firefox on Linux has no GL driver (no WebGL, which MapLibre needs): CI runs it headed under Xvfb (Mesa's llvmpipe).
 */
export default defineConfig({
  testDir: 'test/e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
    },
    {
      name: 'chromium-touch',
      use: { ...devices['Pixel 7'], launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } },
    },
    { name: 'webkit', use: { ...devices['Desktop Safari'] } },
    { name: 'webkit-touch', use: { ...devices['iPhone 15'] } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  ],
  webServer: {
    command: `npx vite --config examples/vite.config.ts --port ${PORT} --strictPort --host 127.0.0.1`,
    url: `http://127.0.0.1:${PORT}/vanilla/`,
    reuseExistingServer: !process.env.CI,
  },
});
