// Opt in to each live run separately. Default checks never download weights or run inference.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const workflow = process.argv.includes('--workflow')
const folder = new URL(
  workflow ? '../docs/runs/workflow/' : '../docs/runs/sprite/',
  import.meta.url,
)
const output = (file) => new URL(file, folder)
const digest = (data) => createHash('sha256').update(data).digest('hex')
const prompt = workflow ? 'A red apple with a green leaf' : 'Blue potion bottle with a gold cap'
const seed = workflow ? 7 : 42
const edge = workflow ? 1024 : 16
const model = 'AnticPan/mini-pixel-art · l-p1 ONNX'
const title = 'Apple icon study'
const timeout = 90_000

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
    const button = (name) => page.getByRole('button', { name, exact: true })
    page.on('pageerror', (e) => failures.push(e.message))
    page.on('request', (req) => {
      const remote = new URL(req.url())
      if (
        req.method() === 'POST' ||
        (remote.protocol.startsWith('http') && remote.hostname !== '127.0.0.1')
      )
        failures.push('Unexpected request ' + remote.origin)
    })
    await page.goto(url)
    const sizes = await page.evaluate(async () => {
      const sizes = []
      for (const name of ['vocab.json', 'palette.bin', 'model.onnx']) {
        const r = await fetch('/__models/mini-pixel-art/' + name, { method: 'HEAD' })
        sizes.push(r.ok ? Number(r.headers.get('content-length')) : null)
      }
      return sizes
    })
    assert.deepEqual(
      sizes,
      [192974, 12291, 35359894],
      'Start with the shared local Mini Pixel Art model files.',
    )
    if (workflow) {
      await page.goto(url + '#nodes?tab=templates')
      await page.locator('.nodeTiles button').filter({ hasText: 'Pocket icons' }).click()
      await page.getByLabel('Project name').fill(title)
      await button('Save graph').click()
      await page.locator('#toast').filter({ hasText: 'Graph saved' }).waitFor()
      await page.goto(url + '#nodes')
      await page.reload()
      await page.locator('.nodeTiles button').filter({ hasText: title }).click()
      assert.equal(await page.locator('.graph-sprite textarea').inputValue(), prompt)
      assert.equal(await page.locator('.graph-sprite input[name=seed]').inputValue(), String(seed))
    } else {
      await page.locator('#hero a[href="#image?setup=manual"]').click()
      await page.locator('#friendlyModel').selectOption('pixel')
      await button('Use Mini Pixel Art').click()
      await page.locator('#description').fill(prompt)
      await page.locator('#moreSettings').click()
      await page.locator('#imageSeed').fill(String(seed))
    }
    const start = performance.now()
    let expected
    if (workflow) {
      await button('Run graph').click()
      const summary = page.locator('.runProgress summary')
      await summary.filter({ hasText: /Done|Failed|Stopped/ }).waitFor({ timeout })
      assert.equal(
        await summary.innerText(),
        'Done · 3 of 3',
        await page.locator('.graphDesk [role=status]').innerText(),
      )
      await summary.click()
      assert.deepEqual(await page.locator('.runProgress ol li span').allTextContents(), [
        'Done',
        'Done',
        'Done',
      ])
      expected = await page.locator('.graph-output canvas').evaluate((canvas) => canvas.toDataURL())
    } else {
      await page.locator('#submit').click()
      const image = page.locator('#imageHistory article img').first()
      await Promise.race([
        image.waitFor({ timeout }),
        page
          .locator('#toast')
          .filter({ hasText: /Could not|failed|try|error/i })
          .waitFor({ timeout })
          .then(async () => {
            throw Error(await page.locator('#toast').innerText())
          }),
      ])
      await image.evaluate((el) => el.decode())
      expected = await image.getAttribute('src')
    }
    const seconds = Math.round(performance.now() - start) / 1000
    const screen = await page.screenshot()
    if (workflow) {
      await page.locator('.runProgress summary').click()
      await button('Save image').click()
    } else await page.goto(url + '#files')
    await page.locator('#filesList article').first().waitFor()
    await page.reload()
    const file = page.locator('#filesList article').first()
    const colors = await file.locator('img').evaluate(async (img) => {
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.naturalWidth
      c.height = img.naturalHeight
      const context = c.getContext('2d')
      context.drawImage(img, 0, 0)
      return new Set(new Uint32Array(context.getImageData(0, 0, c.width, c.height).data.buffer))
        .size
    })
    assert(colors > 3)
    const downloaded = page.waitForEvent('download')
    await file.locator('a[download]').click()
    const bytes = await readFile(await (await downloaded).path())
    assert.equal(digest(bytes), digest(Buffer.from(expected.split(',')[1], 'base64')))
    assert.deepEqual(failures, [])
    const receipt = {
      timestamp: new Date().toISOString(),
      model,
      licence: 'MIT',
      prompt,
      seed,
      seconds,
      colors,
      width: edge,
      height: edge,
      stages: workflow
        ? [
            'Save Pocket icons',
            'Reopen project',
            'Mini Pixel Art 16 × 16',
            'Saturation 135%',
            'Output 1024 × 1024',
            'Save image',
            'Reload Files',
            'Download PNG',
          ]
        : ['Image', 'Mini Pixel Art 16 × 16', 'Reload Files', 'Download PNG'],
      sha256: digest(bytes),
    }
    await mkdir(folder, { recursive: true })
    await writeFile(output('output.png'), bytes)
    await writeFile(output('screen.png'), screen)
    await writeFile(output('receipt.json'), JSON.stringify(receipt, null, 2) + '\n')
  } finally {
    await browser?.close()
    await stop()
  }
}
if (process.argv.includes('--capture')) await capture()
const result = JSON.parse(await readFile(output('receipt.json'), 'utf8'))
const image = await readFile(output('output.png'))
assert.equal(image.readUInt32BE(0), 0x89504e47)
assert.equal(image.readUInt32BE(16), edge)
assert.equal(image.readUInt32BE(20), edge)
assert.equal(result.model, model)
assert.equal(result.prompt, prompt)
assert.equal(result.seed, seed)
assert.equal(result.licence, 'MIT')
assert.equal(result.sha256, digest(image))
assert(result.seconds > 0 && result.colors > 3)
assert((await readFile(output('screen.png'))).length > 10000)
console.log('Verified', result)
