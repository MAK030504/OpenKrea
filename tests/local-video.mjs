// Inspect uses the real local runner but never clicks Download or Generate.
// Capture requires an already installed local Wan model and an explicit argument.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { measurePlayback } from './video-playback.mjs'

const guided = process.argv[2] === '--capture-guided'
const folder = new URL(guided ? '../docs/runs/local-video-guided/' : '../docs/runs/local-video/', import.meta.url)
const path = (file) => new URL(file, folder)
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const prompt =
  'A paper boat floats slowly past green reeds on a sunlit pond. The camera tracks gently to the right.'
const baseName = 'Wan 2.1 VACE 1.3B'
const packs = {
  standard: { name: baseName, gb: 11.3 },
  compact: { name: baseName + ' · Compact', gb: 4.5 },
}
function verifyPack(variant, name, gb) {
  assert(Object.hasOwn(packs, variant))
  assert.equal(name, packs[variant].name)
  assert.equal(gb, packs[variant].gb)
}

async function addGuides(page, form, offer) {
  assert(offer.supportsKeyframes && offer.supportsAudio && offer.supportsControls,
    'Update the local video service before checking timed pictures and sound.')
  const choices = [
    form.locator('[data-file]'),
    form.locator('[data-middle]').getByText('Files'),
    form.locator('[data-end]').getByText('Files'),
  ]
  for (const [i, choice] of choices.entries()) {
    await choice.click()
    await page.locator('#assetGrid button').nth(i + 1).click()
    await form.locator('img:visible').nth(i).waitFor()
  }
  await form.getByLabel('Subject movement').fill('The boat turns left.')
  await form.locator('[data-sound] summary').click()
  await form.locator('[data-sound-mode]').selectOption('voice')
  await form.getByLabel('English script').fill('Sail away with me.')
  await form.locator('[data-speak]').click()
  await form.locator('audio').waitFor({ timeout: 120000 })
}

async function verifyGuides(form) {
  const result = await form.evaluate(async (el) => {
    const player = el.querySelector('video')
    const context = new OfflineAudioContext(2, 1, 48000)
    const audio = await context.decodeAudioData(await (await fetch(player.src)).arrayBuffer())
    const audible = audio.getChannelData(0).some((s) => Math.abs(s) > 0.01)
    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 36
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    const capture = (frame, width, height) => {
      const scale = Math.max(64 / width, 36 / height)
      ctx.drawImage(frame, (64 - width * scale) / 2, (36 - height * scale) / 2, width * scale, height * scale)
      return ctx.getImageData(0, 0, 64, 36).data
    }
    const differences = []
    const refs = el.querySelectorAll('img')
    for (const [i, image] of Array.from(refs).entries()) {
      const seek = new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(Error('Cannot seek to the timed picture.')), 10000)
        player.onseeked = () => { clearTimeout(timeout); resolve() }
      })
      player.currentTime = i * 1.5 + 0.02
      await seek
      const expected = capture(image, image.naturalWidth, image.naturalHeight)
      const actual = capture(player, player.videoWidth, player.videoHeight)
      const sum = expected.reduce((s, v, i) => s + Math.abs(v - actual[i]), 0)
      differences.push(sum / (64 * 36 * 3))
    }
    return { differences, audible, audioDuration: audio.duration }
  })
  assert(result.audible && Math.abs(result.audioDuration - 3.0625) < 0.15, 'Silent or truncated narration.')
  assert(result.differences.length === 3 && result.differences.every((d) => d < 24),
    'A timed picture was missing or visibly different from the source.')
  return result
}

async function capture(generate) {
  const { launch } = await import('./local-launch.mjs')
  const { url, stop } = await launch()
  let browser
  try {
    browser = await chromium.launch({
      ...(existsSync('/Applications/Google Chrome.app') || !existsSync(chromium.executablePath())
        ? { channel: 'chrome' }
        : {}),
      args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
    })
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const calls = [],
      errors = [],
      statuses = []
    let submission
    page.on('response', (response) => {
      const request = response.request()
      if (!request.url().endsWith('/local-video') || request.method() !== 'POST') return
      if (request.postDataJSON().action === 'status')
        statuses.push(response.json().catch(() => null))
    })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (route) => {
      const request = route.request()
      if (request.method() !== 'POST') return route.continue()
      if (request.url().endsWith('/local-video')) {
        const data = request.postDataJSON()
        calls.push(data.action)
        if (data.action === 'submit') submission = data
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
    const variant = offer.variant ?? 'standard'
    verifyPack(variant, offer.name, offer.gb)
    const form = page.locator('dialog.localClip')
    await form.locator('progress').waitFor({ state: 'hidden' })
    assert.equal(await form.locator('[data-run]').isVisible(), offer.ready)
    assert.equal(await form.locator('[data-install]').isVisible(), offer.canInstall)
    assert((await form.locator('[data-model]').textContent()).includes(offer.name))
    if (offer.canInstall)
      assert.equal(
        await form.locator('[data-install]').textContent(),
        'Download ' + offer.gb + ' GB',
      )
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
    if (guided) await addGuides(page, form, offer)
    const started = performance.now()
    await form.locator('[data-run]').click()
    await form.locator('[data-stop]').waitFor({ state: 'visible', timeout: 120000 })
    await form.locator('[data-stop]').waitFor({ state: 'hidden', timeout: 30 * 60 * 1000 })
    await form.locator('video').waitFor()
    const seconds = (performance.now() - started) / 1000
    const received = (await Promise.all(statuses)).filter((status) => status?.state === 'completed')
    assert.equal(received.length, 1)
    assert(received[0].video.startsWith('data:video/mp4;base64,'))
    const native = Buffer.from(received[0].video.split(',')[1], 'base64')
    if (guided) {
      assert.deepEqual(submission.keyframes.map(({ time }) => time), [0, 1.5, 3])
      assert.equal(submission.motion, 'The boat turns left.')
      assert.match(submission.audio, /^data:audio\/wav;base64,/)
    }
    assert.deepEqual(submission, {
      action: 'submit',
      model: 'wan-t2v',
      seed: 187,
      prompt,
      seconds: 3,
      ratio: '16:9',
      ...(guided && { keyframes: submission.keyframes, motion: submission.motion, audio: submission.audio }),
    })
    const details = await form.locator('video').evaluate(measurePlayback)
    assert(
      details.samples >= 8 && details.motion > 0.25 && details.contrast > 10,
      'Video looks static or blank. Inspect the original output.',
    )
    assert.equal(details.width, 512)
    assert.equal(details.height, 288)
    assert(details.duration >= 2.9 && details.duration <= 3.5)
    if (guided) Object.assign(details, await verifyGuides(form))
    const screen = await page.screenshot()
    await form.locator('[data-save]').click()
    await form.getByRole('status').filter({ hasText: 'Saved' }).waitFor()
    const download = page.waitForEvent('download')
    await form.locator('[data-download]').click()
    const bytes = await readFile(await (await download).path())
    assert.equal(bytes.toString('ascii', 4, 8), 'ftyp')
    assert.equal(digest(bytes), digest(native))
    await form.locator('[data-edit]').click()
    await page.locator('[data-size]').filter({ hasText: '512 × 288' }).waitFor()
    await page.goto(url + '#files')
    await page.reload()
    const restored = page.waitForEvent('download')
    await page.locator('.clipShelf').getByRole('button', { name: 'Download', exact: true }).click()
    const saved = await readFile(await (await restored).path())
    assert.equal(digest(saved), digest(native))
    assert.deepEqual(errors, [])
    assert.equal(calls.filter((x) => x === 'submit').length, 1)
    const receipt = {
      timestamp: new Date().toISOString(),
      model: offer.name,
      variant,
      gb: offer.gb,
      nativeSha256: digest(native),
      savedSha256: digest(saved),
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
  if (process.argv[2] === '--capture' || guided) await capture(true)
  const receipt = JSON.parse(await readFile(path('receipt.json'), 'utf8'))
  const bytes = await readFile(path('output.mp4'))
  verifyPack(receipt.variant, receipt.model, receipt.gb)
  assert.equal(receipt.license, 'Apache-2.0')
  assert.equal(receipt.sha256, digest(bytes))
  assert.equal(receipt.nativeSha256, digest(bytes))
  assert.equal(receipt.savedSha256, digest(bytes))
  assert(bytes.length > 100000)
  assert(receipt.samples >= 8 && receipt.motion > 0.25 && receipt.contrast > 10)
  assert.equal(bytes.toString('ascii', 4, 8), 'ftyp')
  assert.equal(receipt.prompt, prompt)
  assert.equal(receipt.width, 512)
  assert.equal(receipt.height, 288)
  assert(receipt.seconds > 0 && receipt.duration >= 2.9)
  console.log(receipt)
}
