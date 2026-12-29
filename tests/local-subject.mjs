// Optional live capture. A subject mask is an edit, never proof of native image generation.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const folder = new URL('../docs/runs/subject/', import.meta.url)
const output = (name) => new URL(name, folder)
const digest = (data) => createHash('sha256').update(data).digest('hex')
const modelHash = '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8'
const modelPath = '/__models/u2net/u2netp.onnx'
async function capture() {
  const { launch } = await import('./local-launch.mjs')
  const { url, stop } = await launch()
  let browser
  try {
    browser = await chromium.launch({
      ...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
      args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    })
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const failures = []
    const weights = []
    const button = (name) => page.getByRole('button', { name, exact: true })
    const context = page.context()
    page.on('pageerror', (e) => failures.push(e.message))
    await context.route('**/*', (route) => {
      const request = route.request()
      const target = new URL(request.url())
      // The launcher serves authenticated status on a second loopback port.
      const health =
        target.protocol === 'http:' &&
        target.hostname === '127.0.0.1' &&
        target.pathname === '/status' &&
        request.method() === 'GET'
      if (
        !health &&
        target.protocol.startsWith('http') &&
        (target.origin !== new URL(url).origin || !['GET', 'HEAD'].includes(request.method()))
      ) {
        failures.push('Unexpected ' + request.method() + ' to ' + target.origin + target.pathname)
        return route.abort()
      }
      return route.continue()
    })
    context.on('response', (res) => {
      if (new URL(res.url()).pathname === modelPath && res.request().method() === 'GET')
        weights.push(res.body().then(digest))
    })
    await page.goto(url + '#remove')
    const preflight = await page.evaluate(async (path) => {
      const result = await fetch(path, { method: 'HEAD' })
      return result.ok ? Number(result.headers.get('content-length')) : null
    }, modelPath)
    assert.equal(preflight, 4574861, 'Set up the U²-NetP launcher file first.')
    await button('Choose from Files').click()
    await page.locator('#assetGrid button').first().click()
    const canvas = page.getByLabel('Cutout preview')
    const png = async () =>
      Buffer.from(await canvas.evaluate((c) => c.toDataURL().split(',')[1]), 'base64')
    await button('Reset').click()
    const source = digest(await png())
    assert.equal(weights.length, 0, 'No model before explicit selection')
    const start = performance.now()
    await page.getByRole('button', { name: /^Find subject/ }).click()
    const status = page.locator('.cutoutProps [role=status]')
    await status
      .filter({ hasText: /Subject selected|Could not |Try again|Try a photo/ })
      .waitFor({ timeout: 45000 })
    assert.match(await status.innerText(), /^Subject selected/)
    const seconds = Number(((performance.now() - start) / 1000).toFixed(3))
    const stats = await canvas.evaluate((c) => {
      const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      let transparent = 0,
        opaque = 0,
        soft = 0
      for (let i = 3; i < pixels.length; i += 4) {
        if (pixels[i] < 10) transparent++
        else if (pixels[i] > 245) opaque++
        else soft++
      }
      return { width: c.width, height: c.height, transparent, opaque, soft }
    })
    assert(
      stats.transparent > 10000 && stats.opaque > 10000 && stats.soft > 100,
      JSON.stringify(stats),
    )
    const final = digest(await png())
    assert.notEqual(final, source)
    await button('Undo').click()
    assert.equal(digest(await png()), source)
    await button('Redo').click()
    assert.equal(digest(await png()), final)
    await button('Save to Files').click()
    await page.goto(url + '#files')
    await page.locator('#filesList article strong').filter({ hasText: 'Cutout' }).waitFor()
    await page.reload()
    const event = page.waitForEvent('download')
    await page.locator('#filesList article a[download]').first().click()
    const bytes = await readFile(await (await event).path())
    assert.equal(digest(bytes), final)
    assert.deepEqual(await Promise.all(weights), [modelHash])
    assert.deepEqual(failures, [])
    const receipt = {
      timestamp: new Date().toISOString(),
      model: 'U²-NetP',
      licence: 'Apache-2.0',
      modelHash,
      source,
      seconds,
      ...stats,
      sha256: final,
    }
    await mkdir(folder, { recursive: true })
    await writeFile(output('output.png'), bytes)
    await writeFile(output('receipt.json'), JSON.stringify(receipt, null, 2) + '\n')
  } finally {
    await browser?.close()
    await stop()
  }
}
if (process.argv.includes('--capture')) await capture()
const result = JSON.parse(await readFile(output('receipt.json'), 'utf8'))
const bytes = await readFile(output('output.png'))
assert.equal(result.modelHash, modelHash)
assert.equal(result.model, 'U²-NetP')
assert.equal(result.licence, 'Apache-2.0')
assert.equal(result.sha256, digest(bytes))
assert.notEqual(result.source, result.sha256)
assert.equal(result.width, bytes.readUInt32BE(16))
assert.equal(result.height, bytes.readUInt32BE(20))
assert.equal(result.transparent + result.opaque + result.soft, result.width * result.height)
assert(result.transparent > 10000 && result.opaque > 10000 && result.soft > 100)
assert(result.seconds > 0)
console.log('Verified local subject mask and saved PNG.', result)
