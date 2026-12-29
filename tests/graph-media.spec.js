import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { sample } from './video-playback.mjs'

const button = (page, name) => page.getByRole('button', { name, exact: true })
async function addAfter(page, parent, name) {
  await button(page, 'Connect from ' + parent).click()
  await button(page, 'Add ' + name).click()
}
async function download(page, action) {
  const ready = page.waitForEvent('download')
  await action.click()
  return readFile(await (await ready).path())
}
const voice = 'docs/runs/speech/output.wav'
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', (r) =>
    r.request().url().startsWith(baseURL) && !r.request().url().includes('group1-shard')
      ? r.continue()
      : r.abort(),
  )
})

test('saved graph resizes, edits, animates and sets a soundtrack with playable outputs', async ({
  page,
}) => {
  await page.goto('./#graph?blank=1')
  await button(page, '+ Image input').click()
  await addAfter(page, 'Image input', 'Resize')
  await addAfter(page, 'Resize', 'Print filter')
  await addAfter(page, 'Print filter', 'Camera clip')
  await addAfter(page, 'Camera clip', 'Set soundtrack')
  await button(page, '+ Media').click()
  await button(page, '+ Audio input').click()
  await page.getByLabel('Choose sound').setInputFiles(voice)
  await expect(page.locator('.graph-recording audio')).toBeVisible()
  await button(page, 'Connect from Audio input').click()
  await page
    .getByRole('dialog')
    .getByText(/Set soundtrack · input 2/)
    .click()
  await addAfter(page, 'Audio input', 'Audio output')
  await addAfter(page, 'Set soundtrack', 'Video output')
  await button(page, 'Save graph').click()
  await expect(page.locator('#toast')).toContainText('Graph saved')
  await page.reload()
  await button(page, 'Restore').click()
  await expect(page.locator('.graph-recording audio')).toBeVisible()
  await expect(page.locator('.graph-videoOut video')).toHaveCount(0)
  await button(page, 'Run graph').click()
  await expect(page.locator('.graphDesk [role=status]')).toContainText('Rendered 8', {
    timeout: 12000,
  })
  const output = page.locator('.graph-videoOut video')
  await expect(output).toHaveJSProperty('videoWidth', 512)
  await expect(output).toHaveJSProperty('videoHeight', 288)
  await expect(page.locator('.graph-print canvas')).toHaveJSProperty('width', 512)
  await expect(page.locator('.graph-print canvas')).toHaveJSProperty('height', 288)
  const audio = await output.evaluate(async (player) => {
    const bytes = await (await fetch(player.src)).arrayBuffer()
    const decoded = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(bytes)
    return {
      duration: decoded.duration,
      peak: decoded.getChannelData(0).reduce((level, n) => Math.max(level, Math.abs(n)), 0),
    }
  })
  expect(audio.duration).toBeCloseTo(3, 1)
  expect(audio.peak).toBeGreaterThan(0.01)
  const wav = await download(page, button(page, 'Download WAV'))
  expect(wav.toString('ascii', 0, 4)).toBe('RIFF')
  const webm = await download(page, page.locator('.graph-videoOut').getByText('Download WEBM'))
  expect(webm.readUInt32BE(0)).toBe(0x1a45dfa3)
  await button(page, 'Save as app').click()
  const exported = await download(page, button(page, 'Export app'))
  expect(exported.toString()).not.toMatch(/data:image|output\.wav|data:audio|"sound"|"image":/)
  await button(page, 'Select asset').click()
  await page.locator('#assetGrid button').first().click()
  await expect(page.locator('.appInputs img')).toBeVisible()
  await button(page, 'Run app').click()
  await expect(page.locator('.appOutput')).toContainText('Choose a sound')
  await page.getByLabel('Choose sound').setInputFiles(voice)
  await expect(page.locator('.appInputs audio')).toBeVisible()
  await button(page, 'Run app').click()
  await expect(page.locator('.appOutput video')).toHaveJSProperty('videoWidth', 512, {
    timeout: 12000,
  })
  await expect(page.locator('.appOutput audio')).toBeVisible()
  for (const section of ['audio', 'video']) {
    const item = page.locator('.appRendered').filter({ has: page.locator(section) })
    await item.getByText('Save to Files').click()
    await expect(item.getByText('Saved')).toBeVisible()
  }
  await page.goto('./#files')
  await page.reload()
  await expect(page.locator('.clipShelf video')).toHaveCount(1)
  await expect(page.locator('#filesList article')).toContainText('.wav')
})

test('the graph opens speech and neural enhancement cards without running a model', async ({
  page,
}) => {
  const attempted = []
  page.on('request', (request) => {
    if (/__models|onnx|group1-shard|huggingface/.test(request.url())) attempted.push(request.url())
  })
  await page.goto('./#graph?blank=1')
  await button(page, '+ Text').click()
  await addAfter(page, 'Text', 'Speech')
  await addAfter(page, 'Speech', 'Audio output')
  await button(page, '+ Image input').click()
  await addAfter(page, 'Image input', 'AI upscale')
  await addAfter(page, 'AI upscale', 'Image output')
  await button(page, 'Save as app').click()
  await expect(page.locator('.appInputs')).toContainText('124 MB')
  await expect(page.locator('.appInputs')).toContainText('2× upscaler')
  expect(attempted).toEqual([])
})

test('Wan on a graph sends its image and text on Run, cancels its own clip and reuses earlier steps on Resume', async ({
  page,
}) => {
  const origin = 'http://127.0.0.1:47889'
  const calls = []
  await page.addInitScript((origin) => {
    window.__OPEN_STUDIO__ = { origin, token: 'local-clip-test' }
  }, origin)
  let video,
    job = 0
  await page.route(origin + '/**', async (route) => {
    const req = route.request()
    if (req.url() === origin + '/status')
      return route.fulfill({
        json: {
          comfy: true,
          models: [],
          providers: ['comfyui'],
          unified: true,
          memoryGB: 24,
          gpu: 'Fixture',
        },
      })
    expect(req.url()).toBe(origin + '/local-video')
    const body = req.postDataJSON()
    expect(body.model).toBe('wan-t2v')
    calls.push(body)
    const { action } = body
    if (action === 'inspect')
      return route.fulfill({ json: { ready: true, model: body.model, license: 'Apache-2.0' } })
    if (action === 'submit') return route.fulfill({ json: { id: 'clip-' + ++job } })
    if (action === 'cancel') return route.fulfill({ json: { state: 'cancelled' } })
    expect(action).toBe('status')
    return route.fulfill({ json: job === 1 ? { state: 'pending' } : { state: 'completed', video } })
  })
  await page.goto('./#graph?blank=1')
  video = await sample(page)
  await button(page, '+ Image input').click()
  await addAfter(page, 'Image input', 'Resize')
  await addAfter(page, 'Resize', 'Wan clip')
  await page.locator('.graph-wan select').selectOption({ label: '4' })
  await page.locator('.graph-wan [name=seed]').fill('531')
  await button(page, '+ Text').click()
  await page.getByLabel('Caption text').fill('Birds fly over the horizon.')
  await button(page, 'Connect from Text').click()
  await page
    .getByRole('dialog')
    .getByText(/Wan clip · input 2/)
    .click()
  await addAfter(page, 'Wan clip', 'Video output')
  expect(calls).toHaveLength(0)
  await button(page, 'Run graph').click()
  await expect.poll(() => calls.at(-1)?.action).toBe('status')
  expect(calls.find((c) => c.action === 'submit')).toEqual({
    action: 'submit',
    model: 'wan-t2v',
    prompt: 'Birds fly over the horizon.',
    ratio: '16:9',
    seconds: 4,
    seed: 531,
    images: [expect.stringMatching(/^data:image\/jpeg;base64,/)],
  })
  await button(page, 'Stop').click()
  await expect(button(page, 'Resume')).toBeVisible()
  expect(calls.filter((c) => c.action === 'cancel')).toEqual([
    { action: 'cancel', model: 'wan-t2v', id: 'clip-1' },
  ])
  await button(page, 'Resume').click()
  await expect(page.locator('.graph-videoOut video')).toHaveJSProperty('videoWidth', 512)
  await expect(page.locator('.graph-resize')).toHaveAttribute('data-step', 'Reused')
  expect(calls.at(-1)).toMatchObject({ action: 'status', id: 'clip-2' })
})

test('a local image keeps its native resolution and landscape crop through filters and redraw', async ({
  page,
}) => {
  const origin = 'http://127.0.0.1:47891'
  const model = 'Z-Image Turbo',
    calls = []
  const image = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 512
    const g = c.getContext('2d')
    for (let i = 0; i < 512; i++) {
      g.fillStyle = 'rgb(' + Math.floor(i / 2) + ',80,170)'
      g.fillRect(0, i, 512, 1)
    }
    return c.toDataURL()
  })
  await page.addInitScript((origin) => {
    window.__OPEN_STUDIO__ = { origin, token: 'local-graph-fixture' }
  }, origin)
  await page.route(origin + '/**', (route) => {
    if (route.request().url().endsWith('/status'))
      return route.fulfill({
        json: {
          comfy: true,
          gpu: 'Fixture',
          models: [model],
          memoryGB: 24,
          unified: true,
          providers: ['comfyui'],
          recommendation: { id: 'z-image', name: model, installed: true, license: 'Apache-2.0' },
        },
      })
    expect(route.request().url()).toBe(origin + '/generate')
    const body = route.request().postDataJSON()
    calls.push(body)
    return route.fulfill({ json: { image: body.image || image } })
  })
  await page.goto('./#graph?blank=1')
  await expect(page.locator('#engine span')).toHaveText(model)
  await button(page, '+ Text to image').click()
  await page.locator('.graph-generate textarea').fill('Sunset sky')
  await addAfter(page, 'Text to image', 'Resize')
  await addAfter(page, 'Resize', 'Print filter')
  await page.locator('.graph-print [name=mix]').fill('0')
  await addAfter(page, 'Print filter', 'AI redraw')
  await page.locator('.graph-redraw textarea').fill('Add clouds')
  await addAfter(page, 'AI redraw', 'Image output')
  expect(calls).toHaveLength(0)
  await button(page, 'Run graph').click()
  await expect(page.locator('.graphDesk [role=status]')).toContainText('Rendered 5')
  expect(calls).toHaveLength(2)
  expect(calls[1]).toMatchObject({ model, width: 512, height: 288, prompt: 'Add clouds' })
  await expect(page.locator('.graph-generate canvas')).toHaveJSProperty('width', 512)
  const original = await page.locator('.graph-resize canvas').evaluate((c) => c.toDataURL())
  expect(original === calls[1].image).toBe(true)
  const result = await page.locator('.graph-output canvas').evaluate((c) => c.toDataURL())
  expect(result === original).toBe(true)
})
