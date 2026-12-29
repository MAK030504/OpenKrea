// Final verification only. Use a running local Z-Image service and acquire
// the shared GPU lock before opening the launcher on its ephemeral ports.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readFile, rmdir } from 'node:fs/promises'
import { chromium } from 'playwright'
import { launch } from './local-launch.mjs'

const lock = process.env.OPENKREA_GPU_LOCK
assert(lock && process.argv[2] === '--capture', 'Provide OPENKREA_GPU_LOCK and --capture for a local generation.')
await mkdir(lock)
let browser, studio
try {
  const queueURL = new URL('/queue', process.env.COMFYUI_URL || 'http://127.0.0.1:8188')
  assert.equal(queueURL.hostname, '127.0.0.1')
  const q = await (await fetch(queueURL, { redirect: 'error', signal: AbortSignal.timeout(3000) })).json()
  assert.equal(q.queue_running.length + q.queue_pending.length, 0)
  studio = await launch()
  browser = await chromium.launch(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' })
  const page = await browser.newPage()
  const requests = []
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', async (route) => {
    const req = route.request()
    if (new URL(req.url()).hostname !== '127.0.0.1') return route.abort()
    if (req.method() === 'POST') {
      if (!req.url().endsWith('/generate') || requests.length >= 2) return route.abort()
      const job = req.postDataJSON()
      if (job.provider !== 'comfyui' || job.model !== 'Z-Image Turbo') return route.abort()
      requests.push(job)
    }
    return route.continue()
  })
  await page.goto(studio.url + '#image?setup=auto')
  await page.locator('#guidedName').filter({ hasText: 'Z-Image Turbo' }).waitFor()
  await page.locator('#useModel').click()
  await page.goto(studio.url + '#enhancer')
  const image = await readFile(new URL('../docs/runs/image/output.png', import.meta.url))
  const png = await page.evaluate(async (data) => {
    const img = new Image()
    img.src = data
    await img.decode()
    const c = document.createElement('canvas')
    c.width = 320
    c.height = 230
    c.getContext('2d').drawImage(img, 0, 108, 768, 552, 0, 0, 320, 230)
    return c.toDataURL()
  }, 'data:image/png;base64,' + image.toString('base64'))
  await page.locator('#uploadPhoto').click()
  await page.locator('#upload').setInputFiles({
    name: 'porcelain.png', mimeType: 'image/png', buffer: Buffer.from(png.split(',')[1], 'base64'),
  })
  await page.locator('#creativeDetail summary').click()
  await page.locator('#enhanceModel').selectOption('tiles')
  await page.locator('#detailPrompt').fill('Fine cobalt ceramic glaze, preserve the original light')
  await page.locator('#sharp').fill('0')
  const pixels = () => page.locator('#result').evaluate((c) => c.toDataURL())
  const original = await pixels()
  await page.locator('#enhanceDetail').click()
  await page.locator('#detailInfo').filter({ hasText: '640 × 460' }).waitFor({ timeout: 1_250_000 })
  assert.equal(requests.length, 2)
  assert.equal(requests[0].seed, requests[1].seed)
  assert.notEqual(requests[0].image, requests[1].image)
  assert(requests.every((req) => req.strength === .33))
  const matched = await pixels()
  assert(matched !== original)
  await page.locator('#detailColor').uncheck()
  assert(await pixels() !== matched)
  await page.locator('#resemblance').fill('100')
  assert(await pixels() === original)
  await page.locator('#resemblance').fill('0')
  const full = await pixels()
  assert(full !== original)
  for (const mode of ['Result', 'Original', 'Side by side', 'Split']) {
    await page.locator('#enhanceView').selectOption(mode)
    assert.equal(await page.locator('#before').isVisible(), mode !== 'Result')
    assert.equal(await page.locator('#result').isVisible(), mode !== 'Original')
    assert(await pixels() === full)
  }
  await page.locator('#actualSize').check()
  await page.locator('#showSeams').check()
  assert.equal(await page.locator('#tileGuides i').count(), 1)
  const seam = await page.locator('#result').evaluate((canvas) => {
    const ctx = canvas.getContext('2d')
    const area = ctx.getImageData(256, 0, 128, canvas.height).data
    const colors = new Set()
    for (let i = 0; i < area.length; i += 4) {
      if (area[i + 3] !== 255) throw Error('Unexpected transparency at seam.')
      colors.add((area[i] << 16) + (area[i + 1] << 8) + area[i + 2])
    }
    return colors.size
  })
  assert(seam > 1)
  const save = page.waitForEvent('download')
  await page.locator('#exportArt').click()
  const bytes = await readFile(await (await save).path())
  assert.equal(bytes.readUInt32BE(16), 640)
  assert.equal(bytes.readUInt32BE(20), 460)
  assert.deepEqual(errors, [])
  console.log('Verified two real local detail passes, seam coverage, color match, blend and PNG.')
} finally {
  try { await browser?.close() } finally {
    try { await studio?.stop() } finally { await rmdir(lock) }
  }
}
