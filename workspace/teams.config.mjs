import { fileURLToPath } from 'node:url'
import config from '../playwright.config.js'

export default {
  ...config,
  testDir: '.',
  testMatch: 'teams.spec.mjs',
  workers: 1,
  webServer: { ...config.webServer, cwd: fileURLToPath(new URL('../', import.meta.url)) },
}
