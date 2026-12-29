// Inspect uses the real local runner but never clicks Download or Generate.
// Capture requires an already installed local Wan model and an explicit argument.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const folder = new URL('../docs/runs/local-video/', import.meta.url)
const path = (file) => new URL(file, folder)
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const prompt =
  'A paper boat floats slowly past green reeds on a sunlit pond. The camera tracks gently to the right.'
const model = 'Wan 2.1 VACE 1.3B'

async function capture(generate) {
  const { launch } = await import('./local-launch.mjs')
  const { url, stop } = await launch()
  let browser
  try {
    browser = await chromium.launch({
      ...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
      args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    })
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const calls = [],
      errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (route) => {
      const request = route.request()
      if (request.method() !== 'POST') return route.continue()
      if (request.url().endsWith('/local-video')) {
        const data = request.postDataJSON()
        calls.push(data.action)
        if (
          data.model === 'wan-t2v' &&
          (data.action === 'inspect' || (generate && ['submit', 'status'].includes(data.action)))
        )
          return route.continue()
      }
      errors.push('Unexpected submission')
      return route.abort()
    })
    await page.goto(url + '#video')
    const inspection = page.waitForResponse(
      (response) =>
        response.url().endsWith('/local-video') && response.request().method() === 'POST',
    )
    await page.getByLabel('Video draft').fill(prompt)
    await page.locator('#localVideo').click()
    const offer = await (await inspection).json()
    assert.equal(offer.model, 'wan-t2v')
    assert.equal(offer.license, 'Apache-2.0')
    assert.equal(offer.name, model)
    assert.equal(offer.gb, 11.3)
    const form = page.locator('dialog.localClip')
    await form.locator('progress').waitFor({ state: 'hidden' })
    assert.equal(await form.locator('[data-run]').isVisible(), offer.ready)
    assert.equal(await form.locator('[data-install]').isVisible(), offer.canInstall)
    assert.deepEqual(calls, ['inspect'])
    assert.deepEqual(errors, [])
    await mkdir(folder, { recursive: true })
    if (!generate) {
      for (const [width, height] of [
        [1440, 900],
        [390, 844],
      ]) {
        await page.setViewportSize({ width, height })
        assert(await form.evaluate((el) => el.scrollWidth <= el.clientWidth))
        await page.screenshot({ path: path('inspect-' + width + '.png').pathname })
      }
      console.log('Verified video setup', offer)
      return
    }
    assert(offer.ready, 'Install the model before running the live video check.')
    await form.getByLabel('Seed').fill('187')
    const started = performance.now()
    await form.locator('[data-run]').click()
    await form.locator('[data-stop]').waitFor({ state: 'visible', timeout: 120000 })
    await form.locator('[data-stop]').waitFor({ state: 'hidden', timeout: 30 * 60 * 1000 })
    await form.locator('video').waitFor()
    const seconds = (performance.now() - started) / 1000
    const details = await form.locator('video').evaluate(async (el) => {
      await el.play()
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('The video did not play.')), 15000)
        el.onended = () => {
          clearTimeout(timer)
          resolve()
        }
      })
      return { duration: el.duration, width: el.videoWidth, height: el.videoHeight }
    })
    assert.equal(details.width, 512)
    assert.equal(details.height, 288)
    assert(details.duration >= 2.9 && details.duration <= 3.5)
    const screen = await page.screenshot()
    await form.locator('[data-save]').click()
    await form.getByRole('status').filter({ hasText: 'Saved' }).waitFor()
    const download = page.waitForEvent('download')
    await form.locator('[data-download]').click()
    const bytes = await readFile(await (await download).path())
    assert.equal(bytes.toString('ascii', 4, 8), 'ftyp')
    await form.locator('[data-edit]').click()
    await page.locator('[data-size]').filter({ hasText: '512 × 288' }).waitFor()
    assert.deepEqual(errors, [])
    assert.equal(calls.filter((x) => x === 'submit').length, 1)
    const receipt = {
      timestamp: new Date().toISOString(),
      model,
      license: offer.license,
      prompt,
      seed: 187,
      seconds,
      ...details,
      sha256: digest(bytes),
    }
    await writeFile(path('output.mp4'), bytes)
    await writeFile(path('screen.png'), screen)
    await writeFile(path('receipt.json'), JSON.stringify(receipt, null, 2) + '\n')
  } finally {
    await browser?.close()
    await stop()
  }
}
if (process.argv[2] === '--inspect') await capture(false)
else {
  if (process.argv[2] === '--capture') await capture(true)
  const receipt = JSON.parse(await readFile(path('receipt.json'), 'utf8'))
  const bytes = await readFile(path('output.mp4'))
  assert.equal(receipt.model, model)
  assert.equal(receipt.license, 'Apache-2.0')
  assert.equal(receipt.sha256, digest(bytes))
  assert.equal(bytes.toString('ascii', 4, 8), 'ftyp')
  assert.equal(receipt.prompt, prompt)
  assert.equal(receipt.width, 512)
  assert.equal(receipt.height, 288)
  assert(receipt.seconds > 0 && receipt.duration >= 2.9)
  console.log(receipt)
}
