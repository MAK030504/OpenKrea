// Final hardware check only. Start the shared local service with Z-Image
// installed and acquire the shared GPU lock before running this test.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { launch } from './local-launch.mjs'

if (process.env.OPENKREA_VERIFY_REDRAW !== '1')
  throw Error('Run only in the final GPU test window.')
const { url, stop } = await launch()
let browser
try {
  browser = await chromium.launch(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' })
  const page = await browser.newPage()
  const requests = []
  await page.route('**/*', (r) => {
    const req = r.request()
    const target = new URL(req.url())
    if (target.hostname !== '127.0.0.1') return r.abort()
    if (req.method() === 'POST') {
      if (!req.url().endsWith('/generate') || requests.length >= 2) return r.abort()
      const data = req.postDataJSON()
      if (data.provider !== 'comfyui' || data.model !== 'Z-Image Turbo') return r.abort()
      requests.push(data)
    }
    return r.continue()
  })
  await page.goto(url + '#realtime')
  await page.locator('#engine span').filter({ hasText: 'Z-Image Turbo' }).waitFor()
  await page.locator('#examples').click()
  await page.locator('#sampleList button').first().click()
  const timeout = 12 * 60 * 1000
  for (const edge of [512, 1024]) {
    if (edge === 1024) {
      await page.locator('#textSource').click()
      await page.locator('#liveSize').selectOption('1024')
    }
    const job = page.waitForResponse((r) =>
      r.url().endsWith('/generate') && r.request().method() === 'POST', { timeout })
    await page.locator('#auto').check()
    assert.equal((await job).ok(), true)
    await page.waitForFunction((size) => document.getElementById('mode').textContent === 'Generated'
      && document.getElementById('preview').width === size, edge, { timeout })
    const request = requests.at(-1)
    assert.equal(request.width, edge)
    assert.equal(request.height, edge)
    assert.equal(!!request.image, edge === 512)
    assert.equal(request.quality, edge === 1024 ? 'full' : undefined)
    assert.equal(request.strength, edge === 512 ? 0.55 : undefined)
    assert.match(request.prompt, /poppies/)
    const timing = await page.locator('#previewTime').textContent()
    assert.match(timing, /^\d+ ms$/)
    const diversity = await page.locator('#preview').evaluate((c) => {
      const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      const bins = new Set()
      for (let i = 0; i < pixels.length; i += 128) bins.add(pixels[i])
      return bins.size
    })
    assert(diversity > 32)
    console.log('Z-Image local redraw', edge, 'px', timing)
  }
  await page.locator('#auto').uncheck()
  assert.equal(requests.length, 2)
} finally {
  await browser?.close()
  await stop()
}
