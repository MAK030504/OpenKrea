import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { measurePlayback } from './video-playback.mjs'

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

async function sample(page) {
  return page.evaluate(async () => {
    // A browser-encoded test clip for exercising MP4 handling. This test never invokes a model.
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 288
    const ctx = c.getContext('2d')
    const stream = c.captureStream(24)
    const recorder = new MediaRecorder(stream, { mimeType: 'video/mp4' })
    const chunks = []
    recorder.ondataavailable = (e) => chunks.push(e.data)
    const done = new Promise((resolve) => (recorder.onstop = resolve))
    recorder.start()
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 ? '#243d80' : '#6184da'
      ctx.fillRect(0, 0, 512, 288)
      await new Promise((resolve) => setTimeout(resolve, 70))
    }
    recorder.stop()
    await done
    stream.getTracks().forEach((track) => track.stop())
    const reader = new FileReader()
    const read = new Promise((resolve) => (reader.onload = () => resolve(reader.result)))
    reader.readAsDataURL(new Blob(chunks, { type: 'video/mp4' }))
    return read
  })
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
