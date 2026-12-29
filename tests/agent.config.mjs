// Keep the focused suite separate from the main preview port.
import base from '../playwright.config.js'
const port = process.env.AGENT_TEST_PORT || '49781'
const baseURL = 'http://127.0.0.1:' + port + '/'
export default {
  ...base,
  testDir: '.',
  workers: 1,
  use: { ...base.use, baseURL },
  webServer: {
    ...base.webServer,
    cwd: new URL('..', import.meta.url).pathname,
    url: baseURL,
    command: 'npm run preview -- --port ' + Number(port) + ' --strictPort',
  },
}
