import { defineConfig, devices } from '@playwright/test'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
export default defineConfig({
  testDir: 'tests',
  workers: 2,
  timeout: 30000,
  use: {
    ...devices['Desktop Chrome'],
    baseURL: 'http://127.0.0.1:4193/',
    channel: existsSync(chromium.executablePath()) ? 'chromium' : 'chrome',
  },
  webServer: {
    command: 'npm run preview -- --port 4193 --strictPort',
    url: 'http://127.0.0.1:4193/',
    reuseExistingServer: false,
  },
})
