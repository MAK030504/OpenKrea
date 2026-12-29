// Optional live check. The default verifies saved evidence without starting a model.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { localModels } from '../src/tools/model-choice.js'

const folder = new URL('../docs/runs/image/', import.meta.url)
const output = (name) => new URL(name, folder)
const digest = (buffer) => createHash('sha256').update(buffer).digest('hex')
const prompt =
  'A porcelain cobalt teapot on a wooden windowsill, sunlit lemon tree outside, warm natural photography'
const seed = 735104
const licence = (model) => ['Apache-2.0', 'MIT'].includes(model.license)
const timeout = 12 * 60 * 1000

async function capture(setupOnly) {
  const model = localModels.find(licence)
  assert(model, 'A compatible free local model must be configured.')
  const { launch } = await import('./local-launch.mjs')
  const { url, stop } = await launch()
  let browser
  try {
    browser = await chromium.launch({
      ...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
    })
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const failures = []
    page.on('pageerror', (e) => failures.push(e.message))
    if (setupOnly)
      page.on('request', (request) => {
        if (request.method() === 'POST') failures.push('Unexpected POST during setup')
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
    await page.locator('#description').fill(prompt)
    await page.locator('#moreSettings').click()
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
    assert.equal(request.prompt, prompt)
    assert.equal(request.seed, seed)
    assert.equal(request.image, undefined)
    const image = page.locator('#imageHistory article img').first()
    await image.waitFor()
    await image.evaluate((el) => el.decode())
    const seconds = Math.round(performance.now() - start) / 1000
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
      width: request.width,
      height: request.height,
      memoryGB: device.memoryGB,
      unified: device.unified,
      sha256: digest(bytes),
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
  assert.equal(receipt.width, model.edge)
  assert.equal(receipt.height, model.edge)
  assert.equal(bytes.readUInt32BE(16), receipt.width)
  assert.equal(bytes.readUInt32BE(20), receipt.height)
  assert.equal(digest(bytes), receipt.sha256)
}

if (process.argv[2] === '--setup') {
  await capture(true)
  process.exitCode = 0
} else {
  if (process.argv[2] === '--capture') await capture(false)
  const receipt = JSON.parse(await readFile(output('receipt.json'), 'utf8'))
  validate(receipt, await readFile(output('output.png')))
  console.log(
    'Verified saved local image from ' + receipt.model + ' in ' + receipt.seconds + ' seconds.',
  )
}
