// Interactive final verification. No permission overrides, screenshots,
// frame persistence or network access outside this local studio.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { launch } from './local-launch.mjs'

if (process.env.OPENKREA_VERIFY_CAPTURE !== '1')
  throw Error('Run only with permission to check this camera and share the studio tab.')
const { url, stop } = await launch()
let browser
try {
  browser = await chromium.launch({
    headless: false,
    ...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
  })
  const page = await browser.newPage()
  await page.route('**/*', (r) => {
    const req = r.request()
    return req.url().startsWith(new URL(url).origin + '/') && req.method() === 'GET' && !req.url().endsWith('/status')
      ? r.continue() : r.abort()
  })
  await page.goto(url + '#realtime')
  for (const [button, mode] of [['webcam', 'camera'], ['shareScreen', 'screen']]) {
    console.log(mode === 'camera'
      ? 'Allow this camera after pointing it away from people.'
      : 'Share only the OpenKrea tab. Leave audio off.')
    await page.evaluate(() => {
      const property = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'srcObject')
      const streams = (window.streams = [])
      Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', {
        ...property,
        set(value) {
          if (value instanceof MediaStream) streams.push(value)
          property.set.call(this, value)
        },
      })
      window.framesSeen = 0
      document.getElementById('cameraFeed').addEventListener('liveframe', () => window.framesSeen++)
    })
    await page.locator('#' + button).click()
    await page.waitForFunction(() => window.framesSeen >= 3, null, { timeout: 90000 })
    assert.equal(await page.locator('#live').getAttribute('data-source'), mode)
    assert(await page.evaluate(() => window.streams.some((s) =>
      s.active && s.getVideoTracks().length === 1 && s.getAudioTracks().length === 0)))
    await page.goto(url + '#files')
    await page.waitForFunction(() => window.streams.every((s) => !s.active))
    await page.goto(url + '#realtime')
    console.log(mode + ' delivered frames and released every track on exit.')
  }
} finally {
  await browser?.close()
  await stop()
}
