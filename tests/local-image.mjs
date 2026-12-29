// Optional live check. The default verifies saved evidence without starting a model.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { localModels } from '../src/tools/model-choice.js'

const redraw = ['--redraw', '--verify-redraw'].includes(process.argv[2])
const original = new URL('../docs/runs/image/output.png', import.meta.url)
const folder = new URL(redraw ? '../docs/runs/redraw/' : '../docs/runs/image/', import.meta.url)
const output = (name) => new URL(name, folder)
const digest = (buffer) => createHash('sha256').update(buffer).digest('hex')
const prompt = redraw
  ? 'An emerald glazed teapot on the same windowsill, early afternoon light, a watercolor study'
  : 'A porcelain cobalt teapot on a wooden windowsill, sunlit lemon tree outside, warm natural photography'
const seed = 735104
const edge = 768
const licence = (model) => ['Apache-2.0', 'MIT'].includes(model.license)
const timeout = 12 * 60 * 1000

async function capture(setupOnly) {
  const model = localModels.find((model) => model.id === 'z-image' && licence(model))
  assert(model, 'A compatible free local model must be configured.')
  const { launch } = await import('./local-launch.mjs')
  const { url, stop } = await launch()
  let browser
  try {
    browser = await chromium.launch({
      args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
      ...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
    })
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const failures = []
    page.on('pageerror', (e) => failures.push(e.message))
    let submissions = 0
    await page.route('**/*', (route) => {
      const request = route.request()
      if (new URL(request.url()).hostname !== '127.0.0.1') return route.abort()
      if (request.method() === 'POST') {
        if (setupOnly || !request.url().endsWith('/generate') || ++submissions !== 1) {
          failures.push('Unexpected extra submission')
          return route.abort()
        }
        const job = request.postDataJSON()
        if (
          job.provider !== 'comfyui' ||
          job.model !== model.file ||
          job.width !== edge ||
          job.height !== edge ||
          job.quality !== 'full' ||
          job.prompt !== prompt ||
          (redraw
            ? !job.image?.startsWith('data:image/png;base64,') || job.strength !== 0.55
            : !!job.image) ||
          job.seed !== seed
        ) {
          failures.push('Unexpected model or image parameters')
          return route.abort()
        }
      }
      return route.continue()
    })
    const status = page.waitForResponse((res) => res.url().endsWith('/status') && res.ok())
    await page.goto(url)
    const device = await (await status).json()
    assert(device.comfy, 'Start the local image service before testing.')
    assert.equal(device.recommendation?.name, model.name)
    assert.equal(device.recommendation.license, model.license)
    await page.locator('#hero a[href="#image?setup=auto"]').click()
    await page.locator('#modelConnection').filter({ hasText: 'Local app connected' }).waitFor()
    assert.equal(await page.locator('#guidedName').innerText(), model.name)
    if (setupOnly) {
      const button = device.recommendation.installed ? '#useModel' : '#downloadLocal'
      await page.locator(button).waitFor()
      const setup = new URL('../docs/runs/setup/', import.meta.url)
      await mkdir(setup, { recursive: true })
      for (const width of [1440, 390]) {
        await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
        await page.screenshot({ path: new URL('setup-' + width + '.png', setup).pathname })
      }
      console.log('Live setup verified', {
        model: device.recommendation.name,
        memoryGB: device.memoryGB,
        action: await page.locator(button).innerText(),
      })
      assert.deepEqual(failures, [])
      return
    }
    assert(device.models.includes(model.file), 'Install the selected model before testing.')
    await page.locator('#useModel').click()
    assert.equal(await page.locator('#currentModel').innerText(), model.name)
    if (redraw) {
      const picker = page.waitForEvent('filechooser')
      await page.locator('#uploadRef').click()
      await (await picker).setFiles(original.pathname)
      await page.locator('#dropMix canvas').waitFor({ state: 'attached' })
      await page.locator('#referenceStrength').evaluate((el) => {
        el.value = '55'
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
      })
    }
    await page.locator('#description').fill(prompt)
    await page.locator('#moreSettings').click()
    await page.locator('#imageQuality').selectOption(String(edge))
    assert.equal(await page.locator('#outputSize').innerText(), edge + ' × ' + edge)
    await page.locator('#imageSeed').fill(String(seed))
    await page.locator('#moreSettings').click()
    const response = page.waitForResponse(
      (res) => res.url().endsWith('/generate') && res.request().method() === 'POST',
      { timeout },
    )
    const start = performance.now()
    await page.locator('#submit').click()
    const result = await response
    assert(result.ok(), 'The local image request failed with HTTP ' + result.status())
    const request = result.request().postDataJSON()
    assert.equal(request.provider, 'comfyui')
    assert.equal(request.model, model.file)
    assert.equal(request.quality, 'full')
    assert.equal(submissions, 1)
    assert.equal(request.prompt, prompt)
    assert.equal(request.seed, seed)
    if (redraw) {
      assert.equal(request.strength, 0.55)
      const reference = await page.locator('#dropMix canvas').evaluate((el) => el.toDataURL())
      assert.equal(request.image, reference)
    } else assert.equal(request.image, undefined)
    const image = page.locator('#imageHistory article img').first()
    await image.waitFor()
    await image.evaluate((el) => el.decode())
    const seconds = Math.round(performance.now() - start) / 1000
    const imageStats = await image.evaluate(async (el, source) => {
      const canvas = document.createElement('canvas')
      canvas.width = el.naturalWidth
      canvas.height = el.naturalHeight
      const ctx = canvas.getContext('2d')
      ctx.drawImage(el, 0, 0)
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      const colors = new Set()
      let visible = 0
      for (let i = 0; i < pixels.length; i += 4 * 37) {
        if (pixels[i + 3] > 128) {
          visible++
          colors.add((pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2])
        }
      }
      let changed
      if (source) {
        const before = new Image()
        before.src = source
        await before.decode()
        if (before.naturalWidth !== canvas.width || before.naturalHeight !== canvas.height)
          throw Error('The redraw must preserve the reference dimensions.')
        ctx.drawImage(before, 0, 0)
        const input = ctx.getImageData(0, 0, canvas.width, canvas.height).data
        changed = 0
        for (let i = 0; i < pixels.length; i += 4)
          if (Math.abs(pixels[i] - input[i]) + Math.abs(pixels[i+1] - input[i+1]) +
              Math.abs(pixels[i+2] - input[i+2]) > 12) changed++
      }
      return { width: canvas.width, height: canvas.height, colors: colors.size, visible, changed }
    }, request.image)
    const data = await image.getAttribute('src')
    assert(data.startsWith('data:image/png;base64,'))
    assert.equal(digest(Buffer.from(data)), digest(Buffer.from((await result.json()).image)))
    const screenshot = await page.screenshot()
    await page.goto(url + '#files')
    await page.reload()
    const file = page.locator('#filesList article').filter({ hasText: prompt }).first()
    const downloaded = page.waitForEvent('download')
    await file.locator('a[download]').click()
    const bytes = await readFile(await (await downloaded).path())
    assert.equal(digest(bytes), digest(Buffer.from(data.split(',')[1], 'base64')))
    assert.deepEqual(failures, [])
    const receipt = {
      timestamp: new Date().toISOString(),
      model: model.name,
      license: model.license,
      prompt,
      seed,
      seconds,
      quality: request.quality,
      imageStats,
      width: request.width,
      height: request.height,
      memoryGB: device.memoryGB,
      unified: device.unified,
      sha256: digest(bytes),
      ...(redraw && { reference: digest(await readFile(original)), strength: request.strength }),
    }
    validate(receipt, bytes)
    await mkdir(folder, { recursive: true })
    await writeFile(output('output.png'), bytes)
    await writeFile(output('screen.png'), screenshot)
    await writeFile(output('receipt.json'), JSON.stringify(receipt, null, 2) + '\n')
  } finally {
    await browser?.close()
    stop()
  }
}

function validate(receipt, bytes) {
  const model = localModels.find((m) => licence(m) && m.name === receipt.model)
  assert(model, 'Missing local model in catalog')
  assert.equal(receipt.license, model.license)
  assert.equal(receipt.prompt, prompt)
  assert.equal(receipt.seed, seed)
  assert(receipt.seconds > 0 && Number.isFinite(Date.parse(receipt.timestamp)))
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
  assert.equal(model.id, 'z-image')
  if (redraw) {
    assert.equal(receipt.strength, 0.55)
    assert.notEqual(receipt.reference, receipt.sha256)
    assert(receipt.imageStats.changed > edge * edge / 100, 'The reference was returned unchanged.')
  }
  assert.equal(receipt.quality, 'full')
  assert.equal(receipt.width, edge)
  assert.equal(receipt.height, edge)
  assert(Math.min(receipt.width, receipt.height) >= 768)
  assert.equal(receipt.imageStats.width, edge)
  assert.equal(receipt.imageStats.height, edge)
  assert(
    receipt.imageStats.colors > 128 && receipt.imageStats.visible > 10000,
    'Blank or invalid model output',
  )
  assert.equal(bytes.readUInt32BE(16), receipt.width)
  assert.equal(bytes.readUInt32BE(20), receipt.height)
  assert.equal(digest(bytes), receipt.sha256)
}

if (process.argv[2] === '--setup') {
  await capture(true)
  process.exitCode = 0
} else {
  if (['--capture', '--redraw'].includes(process.argv[2])) await capture(false)
  const receipt = JSON.parse(await readFile(output('receipt.json'), 'utf8'))
  validate(receipt, await readFile(output('output.png')))
  if (redraw) assert.equal(receipt.reference, digest(await readFile(original)))
  console.log(
    'Verified saved local image from ' + receipt.model + ' in ' + receipt.seconds + ' seconds.',
  )
}
