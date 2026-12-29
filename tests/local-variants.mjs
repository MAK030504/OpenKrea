// Run at final verification with the shared GPU reserved and a built app.
// Uses the local launcher on ephemeral ports and the existing Fuobe reference workflow.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { launch } from './local-launch.mjs'

const { url, stop } = await launch()
let browser
try {
  browser = await chromium.launch({
    ...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  })
  const page = await browser.newPage()
  const jobs = []
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', route => {
    const req = route.request()
    const path = new URL(req.url())
    if (path.hostname !== '127.0.0.1') return route.abort()
    if (req.method() === 'POST') {
      if (path.pathname !== '/generate' || req.postDataJSON().provider !== 'comfyui' || jobs.length >= 2) {
        errors.push('Unexpected request')
        return route.abort()
      }
      jobs.push(req.postDataJSON())
    }
    return route.continue()
  })
  const connected = page.waitForResponse(r => r.url().endsWith('/status') && r.ok())
  await page.goto(url + '#image?setup=auto')
  assert((await (await connected).json()).models.includes('Z-Image Turbo'))
  await page.locator('#useModel').click()
  assert.equal(await page.locator('#currentModel').innerText(), 'Z-Image Turbo')
  for (const [i, path] of ['docs/runs/image/output.png', 'public/photos/1470770841072-f978cf4d019e.jpg'].entries()) {
    const pick = page.waitForEvent('filechooser')
    await page.locator('#uploadRef').click()
    await (await pick).setFiles(path)
    await page.locator('#references img').nth(i).waitFor()
    await page.locator('#dropMix canvas').waitFor()
  }
  await page.locator('#imageAspect').selectOption('4:5')
  const blend = async value => {
    await page.locator('#referenceMix').fill(value)
    return page.locator('#dropMix canvas').evaluate(el => el.toDataURL())
  }
  const first = await blend('0')
  const last = await blend('100')
  const mixed = await blend('30')
  assert.equal(new Set([first, last, mixed]).size, 3)
  await page.locator('#referenceStrength').fill('42')
  await page.locator('#description').fill('Blue porcelain teapot by a misty lake at sunrise')
  await page.locator('#moreSettings').click()
  await page.locator('#imageSeed').fill('2147483647')
  await page.locator('#imageCount').selectOption('2')
  await page.locator('#submit').click()
  const cards = page.locator('#imageHistory article img')
  await cards.nth(1).waitFor({ timeout: 21 * 60 * 1000 })
  assert.deepEqual(jobs.map(j => j.seed), [2147483647, 0])
  for (const job of jobs) {
    assert.equal(job.model, 'Z-Image Turbo')
    assert.equal(job.strength, 0.42)
    assert.equal(job.image === mixed, true)
    assert.deepEqual([job.width, job.height], [416, 512])
  }
  const results = async () => cards.evaluateAll(async imgs => Promise.all(imgs.map(async img => {
    await img.decode()
    if (img.naturalWidth !== 416 || img.naturalHeight !== 512) throw Error('Incorrect output size')
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0, 64, 64)
    const pixels = ctx.getImageData(0, 0, 64, 64).data
    if (new Set(new Uint32Array(pixels.buffer)).size < 128) throw Error('Empty output')
    return canvas.toDataURL()
  })))
  const saved = await results()
  assert.equal(new Set([...saved, mixed]).size, 3)
  await page.reload()
  await cards.nth(1).waitFor()
  assert.deepEqual(await results(), saved)
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  stop()
}
