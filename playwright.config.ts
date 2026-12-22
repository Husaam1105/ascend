import { defineConfig, devices } from '@playwright/test';

// Serves the production build from a subpath, as GitHub Pages does for a project site.
const url = 'http://localhost:47614/any-repo/';
export default defineConfig({
  testDir: './tests/e2e', fullyParallel: true, workers: 4, timeout: 60000, forbidOnly: !!process.env.CI, retries: process.env.CI ? 1 : 0, reporter: [['list']],
  use: { ...devices['Desktop Chrome'], baseURL: url, viewport: { width: 1440, height: 900 }, trace: 'retain-on-failure' },
  webServer: { command: 'npm run build && node scripts/serve-subpath.mjs', url, reuseExistingServer: false, timeout: 120000 },
});
