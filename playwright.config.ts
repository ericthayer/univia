import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end smoke suite. Builds the app in `--mode test` (.env.test points
 * Supabase at a placeholder project) and serves the production bundle; every
 * backend call is answered by e2e/support/supabaseMock.ts, so CI needs no
 * secrets and never touches production.
 */
const PORT = 4174;
const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  workers: isCI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 10_000 },
  reporter: isCI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Pin the scheme so a theme default never changes what the smoke test sees.
    colorScheme: 'light',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npx vite build --mode test --outDir dist-e2e --emptyOutDir && npx vite preview --mode test --outDir dist-e2e --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !isCI,
    timeout: 180_000,
    env: { VITE_APP_VERSION: '0.0.0-e2e' },
  },
});
