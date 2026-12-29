import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { measurePlayback, sample } from './video-playback.mjs'
import { fixture } from './sound-fixture.mjs'

const origin = 'http://127.0.0.1:47886'
const model = 'wan-t2v'
const name = 'Wan 2.1 VACE 1.3B'
const clip = (page) => page.locator('dialog.localClip')
const action = (page, name) => clip(page).locator('[data-' + name + ']')
const ready = {
  name,
  model,
  license: 'Apache-2.0',
  gb: 11.3,
  ready: true,
  installed: true,
  canInstall: false,
}

async function setup(page, handle) {
  const calls = []
  const status = {
    unified: true,
    memoryGB: 24,
    diskGB: 60,
    models: [],
    providers: ['comfyui'],
    comfy: true,
    gpu: 'Example',
  }
  await page.addInitScript((origin) => {
    window.__OPEN_STUDIO__ = { origin, token: 'local-video-test' }
  }, origin)
  await page.route(origin + '/**', async (route) => {
    const req = route.request()
    if (req.url() === origin + '/status') return route.fulfill({ json: status })
    expect(req.url()).toBe(origin + '/local-video')
    const payload = req.postDataJSON()
    expect(payload.model).toBe(model)
    calls.push(payload)
    const json = await handle(payload, status)
    await route.fulfill({ json })
  })
  await page.goto('./#video')
  return calls
}

test('Web studio explains local setup without sending the draft anywhere', async ({ page }) => {
  const posted = []
  page.on('request', (req) => {
    if (req.method() === 'POST') posted.push(req.url())
  })
  await page.goto('./#video')
  await page.getByLabel('Video draft').fill('Ripples in a pond')
  await page.locator('#localVideo').click()
  await expect(clip(page).locator('textarea')).toHaveValue('Ripples in a pond')
  await expect(action(page, 'setup')).toBeVisible()
  await expect(action(page, 'run')).toBeHidden()
  await expect(action(page, 'install')).toBeHidden()
  expect(posted).toEqual([])
})

test('Local Wan is separate from paid models and needs an explicit download before Generate', async ({
  page,
}) => {
  let installed = false
  const calls = await setup(page, ({ action }, status) => {
    if (action === 'inspect')
      return installed
        ? ready
        : { ...ready, ready: false, installed: false, canInstall: true, reason: 'Download once.' }
    if (action === 'install') {
      Object.assign(status, { installing: true, installingModel: model, progress: 36 })
      setTimeout(() => {
        installed = true
        status.installing = false
      }, 950)
      return { installing: true, model, progress: 0 }
    }
    throw Error('unexpected action ' + action)
  })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.locator('#samplePick').click()
  await page.locator('.videoModels > button').filter({ hasText: 'Wan 2.1 VACE' }).click()
  await expect(action(page, 'install')).toHaveText('Download 11.3 GB')
  expect(calls).toEqual([{ model, action: 'inspect' }])
  await action(page, 'install').click()
  await expect(clip(page).locator('progress')).toHaveJSProperty('value', 36)
  await expect(action(page, 'run')).toBeHidden()
  await expect(action(page, 'run')).toBeVisible()
  expect(calls).toEqual([
    { model, action: 'inspect' },
    { model, action: 'install' },
    { model, action: 'inspect' },
  ])
  expect(await clip(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})

test('Local prompt and one image produce a downloadable test MP4, Files entry and editable clip', async ({
  page,
}) => {
  const data = await sample(page)
  const calls = await setup(page, ({ action }) =>
    action === 'inspect'
      ? ready
      : action === 'submit'
        ? { id: 'local-1' }
        : { state: 'completed', video: data },
  )
  await page.getByLabel('Video draft').fill('Leaves turn in a light breeze')
  await page.locator('#localVideo').click()
  await action(page, 'file').click()
  await page.locator('#assetGrid button').nth(1).click()
  await expect(clip(page).locator('img')).toBeVisible()
  await clip(page).getByLabel('Shape').selectOption('9:16')
  await clip(page).getByLabel('Seconds').selectOption('4')
  await clip(page).getByLabel('Seed').fill('71')
  await expect(action(page, 'run')).toHaveText('Generate · 288 × 512')
  await action(page, 'run').click()
  const player = clip(page).locator('video')
  await expect(player).toBeVisible()
  await expect(player).toHaveJSProperty('videoWidth', 512)
  const playback = await player.evaluate(measurePlayback)
  expect(playback.samples).toBeGreaterThan(1)
  expect(playback.motion).toBeGreaterThan(1)
  expect(calls[1]).toEqual({
    model,
    action: 'submit',
    images: [expect.stringMatching(/^data:image\/(jpeg|png);base64,/)],
    seed: 71,
    seconds: 4,
    ratio: '9:16',
    prompt: 'Leaves turn in a light breeze',
  })
  expect(calls[2]).toEqual({ model, action: 'status', id: 'local-1' })
  const downloaded = page.waitForEvent('download')
  await action(page, 'download').click()
  expect(await readFile(await (await downloaded).path())).toEqual(
    Buffer.from(data.split(',')[1], 'base64'),
  )
  await action(page, 'save').click()
  await expect(clip(page).getByRole('status')).toContainText('Saved')
  await action(page, 'edit').click()
  await expect(page.locator('[data-size]')).toContainText('512 × 288')
  await page.goto('./#files')
  await page.reload()
  await expect(page.locator('.library video')).toHaveCount(1)
})

test('Reload recovers a pending local clip and Stop targets only that job', async ({ page }) => {
  const calls = await setup(page, ({ action }) =>
    action === 'inspect'
      ? ready
      : action === 'submit'
        ? { id: 'local-2' }
        : action === 'cancel'
          ? { state: 'cancelled' }
          : { state: 'pending' },
  )
  await page.locator('#localVideo').click()
  await clip(page).locator('textarea').fill('Clouds over the sea')
  await action(page, 'run').click()
  await expect(action(page, 'stop')).toBeVisible()
  await page.reload()
  await page.locator('#localVideo').click()
  await expect(action(page, 'stop')).toBeVisible()
  await action(page, 'stop').click()
  await expect(clip(page).getByRole('status')).toContainText('Stopped')
  expect(calls.filter((x) => x.action === 'submit')).toHaveLength(1)
  expect(calls.filter((x) => x.action === 'status')).toHaveLength(2)
  expect(calls.at(-1)).toEqual({ model, action: 'cancel', id: 'local-2' })
  expect(await page.evaluate(() => sessionStorage.getItem('openkrea-local-clip'))).toBeNull()
})

test('Local failure offers a new attempt and never falls back to a hosted job', async ({
  page,
}) => {
  const calls = await setup(page, ({ action }) =>
    action === 'inspect'
      ? ready
      : action === 'submit'
        ? { id: 'local-3' }
        : { state: 'failed', reason: 'Try a shorter clip.' },
  )
  await page.locator('#localVideo').click()
  await clip(page).locator('textarea').fill('Sailing boat')
  await action(page, 'run').click()
  await expect(clip(page).getByRole('status')).toContainText('Try a shorter clip')
  await expect(action(page, 'run')).toBeVisible()
  expect(calls.filter((x) => x.action === 'submit')).toHaveLength(1)
})

test('Closing during acceptance reattaches to the one running job', async ({ page }) => {
  let accept
  const submission = new Promise((resolve) => {
    accept = resolve
  })
  const calls = await setup(page, ({ action }) =>
    action === 'inspect'
      ? ready
      : action === 'submit'
        ? submission
        : action === 'cancel'
          ? { state: 'cancelled' }
          : { state: 'pending' },
  )
  await page.locator('#localVideo').click()
  await clip(page).locator('textarea').fill('A green hill at sunset')
  await action(page, 'run').click()
  await expect.poll(() => calls.filter((x) => x.action === 'submit').length).toBe(1)
  await action(page, 'close').click()
  await page.locator('#localVideo').click()
  await expect(action(page, 'run')).toBeHidden()
  accept({ id: 'local-4' })
  await expect(action(page, 'stop')).toBeVisible()
  await action(page, 'stop').click()
  await expect(clip(page).getByRole('status')).toContainText('Stopped')
  expect(calls.filter((x) => x.action === 'submit')).toHaveLength(1)
})

test('Compact local video offers only the selected pack and waits for consent', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const compact = {
    ...ready,
    name: name + ' · Compact',
    variant: 'compact',
    gb: 4.5,
    installed: false,
    ready: false,
    canInstall: true,
    reason: 'Download once.',
  }
  const calls = await setup(page, () => compact)
  await page.locator('#localVideo').click()
  await expect(action(page, 'model')).toContainText(compact.name)
  await expect(action(page, 'install')).toHaveText('Download 4.5 GB')
  await expect(action(page, 'run')).toBeHidden()
  await expect(clip(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).resolves.toBe(true)
  await action(page, 'close').click()
  expect(calls).toEqual([{ action: 'inspect', model }])
})

test('the video setup explains first-frame and text-only support before submission', async ({ page }) => {
  let first = true
  const calls = await setup(page, () => ({
    ...ready,
    supportsReference: first,
    referenceMode: first ? 'first-frame' : 'none',
  }))
  await page.locator('#localVideo').click()
  await expect(action(page, 'guidance')).toContainText('opening frame')
  await expect(action(page, 'file')).toBeEnabled()
  first = false
  await action(page, 'check').click()
  await expect(action(page, 'guidance')).toContainText('Text only')
  await expect(action(page, 'file')).toBeDisabled()
  await expect(action(page, 'upload')).toBeDisabled()
  await expect(action(page, 'run')).toBeVisible()
  expect(calls).toEqual(Array(2).fill({ action: 'inspect', model }))
})

const guided = { ...ready, supportsKeyframes: true, supportsAudio: true, supportsControls: true }
for (const width of [1440, 390])
  test('time three pictures and attach a stereo track at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    const calls = await setup(page, ({ action }) => {
      if (action === 'inspect') return guided
      if (action === 'submit') return { id: 'guided' }
      return { state: action === 'cancel' ? 'cancelled' : 'pending' }
    })
    await page.locator('#localVideo').click()
    const panel = clip(page)
    await action(page, 'example').click()
    await panel.getByLabel('Subject movement').fill('The boat tips to the left.')
    for (const [i, button] of [
      action(page, 'file'), action(page, 'middle').getByText('Files'), action(page, 'end').getByText('Files'),
    ].entries()) {
      await button.click()
      await page.locator('#assetGrid button').nth(i + 1).click()
      await expect(panel.locator('img:visible')).toHaveCount(i + 1)
    }
    await panel.getByLabel('Middle picture time').fill('1.25')
    await panel.getByText('Advanced', { exact: true }).click()
    await panel.getByLabel('Steps').fill('18')
    await panel.getByLabel('Guidance').fill('3.5')
    await panel.getByLabel('What to avoid').fill('waves')
    await action(page, 'sound').locator('summary').click()
    await action(page, 'sound-mode').selectOption('upload')
    await panel.locator('input[type=file]').setInputFiles(await fixture())
    await expect(panel.locator('audio')).toBeVisible()
    await panel.getByLabel('Seconds').selectOption('4')
    await expect(action(page, 'run')).toBeEnabled()
    await expect(panel.locator('audio')).toHaveJSProperty('duration', 4.0625)
    expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    expect(calls).toEqual([{ model, action: 'inspect' }])
    await action(page, 'run').click()
    await expect(action(page, 'stop')).toBeVisible()
    const submission = calls.find((x) => x.action === 'submit')
    expect(submission).toMatchObject({
      steps: 18, guidance: 3.5, seconds: 4, motion: 'The boat tips to the left.', avoid: 'waves',
    })
    expect(submission.keyframes.map((x) => x.time)).toEqual([0, 1.25, 4])
    expect(new Set(submission.keyframes.map((x) => x.image)).size).toBe(3)
    const track = Buffer.from(submission.audio.split(',')[1], 'base64')
    expect(track.readUInt16LE(22)).toBe(2)
    expect(track.readUInt32LE(40)).toBe(4.0625 * 48000 * 4)
    expect(track.subarray(44).some(Boolean)).toBe(true)
    await action(page, 'stop').click()
    await expect(action(page, 'run')).toBeVisible()
    await action(page, 'middle').getByText('Remove').click()
    await expect(action(page, 'time')).toBeHidden()
  })

test('voiceover is explicit and must be refreshed after the script changes', async ({ page }) => {
  await page.addInitScript((data) => {
    window.voices = []
    window.Worker = class {
      postMessage(job) {
        window.voices.push(job)
        const bytes = Uint8Array.from(atob(data), (ch) => ch.charCodeAt(0))
        this.onmessage({ data: { blob: new Blob([bytes], { type: 'audio/wav' }) } })
      }
      terminate() {}
    }
  }, (await fixture()).buffer.toString('base64'))
  const calls = await setup(page, () => guided)
  await page.locator('#localVideo').click()
  await action(page, 'example').click()
  await action(page, 'sound').locator('summary').click()
  await action(page, 'sound-mode').selectOption('voice')
  await clip(page).getByLabel('English script').fill('Hello from the pond.')
  expect(await page.evaluate(() => window.voices.length)).toBe(0)
  await action(page, 'speak').click()
  await expect(clip(page).locator('audio')).toBeVisible()
  expect(await page.evaluate(() => window.voices[0].text)).toBe('Hello from the pond.')
  await clip(page).getByLabel('English script').fill('New words')
  await action(page, 'run').click()
  await expect(clip(page).getByRole('status')).toContainText('Make the voiceover')
  await expect(clip(page).locator('audio')).toBeHidden()
  expect(calls).toEqual([{ model, action: 'inspect' }])
})
