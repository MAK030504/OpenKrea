import { defineConfig, devices } from '@playwright/test'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
const port = Number(process.env.OPENKREA_TEST_PORT || 4193)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid test port')
const baseURL = `http://127.0.0.1:${port}/`
export default defineConfig({
  testDir: 'tests',
  workers: 2,
  // GitHub's machines draw 3D without a graphics card, so the first view takes longer there.
  timeout: process.env.CI ? 60000 : 30000,
  expect: { timeout: process.env.CI ? 20000 : 5000 },
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    channel: existsSync(chromium.executablePath()) ? 'chromium' : 'chrome',
  },
  webServer: {
    command: `npm run preview -- --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
  },
})
