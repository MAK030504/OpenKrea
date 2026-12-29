import { test, expect } from '@playwright/test'
import { sample, measurePlayback } from './video-playback.mjs'

const origin = 'http://127.0.0.1:47886'
async function setup(page) {
  const calls = []
  const clip = await sample(page)
  const url = 'https://fal.media/shot-test.mp4'
  await page.route(url, route => route.fulfill({
    contentType: 'video/mp4', body: Buffer.from(clip.split(',')[1], 'base64'),
    headers: { 'Access-Control-Allow-Origin': '*' },
  }))
  await page.addInitScript(origin => {
    window.__OPEN_STUDIO__ = { origin, token: 'shot-test' }
  }, origin)
  await page.route(origin + '/**', route => {
    const request = route.request()
    if (request.url().endsWith('/status'))
      return route.fulfill({ json: { gpu: 'Fixture', providers: ['fal'], models: [], comfy: false } })
    expect(request.url()).toBe(origin + '/media')
    const payload = request.postDataJSON()
    calls.push(payload)
    const requestId = payload.kind + '-' + calls.length
    if (payload.action === 'submit') return route.fulfill({ json: { requestId, startedAt: Date.now() } })
    if (payload.action === 'cancel') return route.fulfill({ json: { status: 'Cancellation requested' } })
    if (payload.kind === 'shot-extend') return route.fulfill({ json: { status: 'IN_PROGRESS' } })
    return route.fulfill({ json: { status: 'COMPLETED', url, draftId: 'test-preview' } })
  })
  await page.goto('./#video')
  return calls
}

test('offline shot planner opens setup and keeps the composer private at phone width', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const posts = []
  page.on('request', req => { if (req.method() === 'POST') posts.push(req.url()) })
  await page.goto('./#video')
  await page.getByLabel('Video draft').fill('A kite turns in the wind.')
  await page.locator('[data-shot-planner]').click()
  const panel = page.locator('.shotPlanner')
  await expect(panel.getByLabel('Shot 1')).toHaveValue('A kite turns in the wind.')
  await panel.getByRole('button', { name: 'Add shot' }).click()
  await expect(panel.locator('output')).toHaveText('9 of 30 seconds')
  expect(await panel.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
  await expect(panel.getByText('Review paid video')).toBeHidden()
  await panel.getByText('Set up fal').click()
  await expect(page.locator('#settings')).toBeVisible()
  expect(posts).toEqual([])
})

test('a single shot plan survives reload, plays in Files, and finishes by draft ID after a second confirmation', async ({ page }) => {
  const calls = await setup(page)
  const panel = page.locator('.shotPlanner')
  const open = () => page.locator('[data-shot-planner]').click()
  await open()
  await panel.getByText('Try an example').click()
  const send = panel.getByText('Review paid video')
  page.once('dialog', d => d.dismiss())
  await send.click()
  expect(calls).toHaveLength(0)
  page.on('dialog', d => d.accept())
  await send.click()
  await expect(panel.locator('article [role=status]')).toContainText('Saved to Files')
  expect(calls[0]).toMatchObject({ kind: 'shot-plan', resolution: 'draft', sound: true, confirmed: true })
  expect(calls[0].shots.map(shot => shot.seconds)).toEqual([4, 3])
  await page.reload()
  await open()
  const preview = panel.locator('article video')
  await expect(preview).toBeVisible()
  expect((await preview.evaluate(measurePlayback)).motion).toBeGreaterThan(1)
  await panel.getByText('Finish in 1080P · Paid').click()
  await expect(panel.locator('article video')).toHaveCount(2)
  const submits = calls.filter(call => call.action === 'submit')
  expect(submits).toHaveLength(2)
  expect(submits[1]).toMatchObject({
    kind: 'shot-finish', draftId: 'test-preview', resolution: '1080p', confirmed: true,
  })
  expect(submits[1].shots).toBeUndefined()
  await panel.getByLabel('Close shot planner').click()
  await page.goto('./#files')
  await expect(page.locator('.clipShelf video')).toHaveCount(2)
})

test('extension prepares real frames only with permission, then requests cancellation by ID', async ({ page }) => {
  const calls = await setup(page)
  await page.locator('[data-shot-planner]').click()
  const panel = page.locator('.shotPlanner')
  await panel.getByLabel('Shot 1').fill('A second lantern rises.')
  const bytes = await page.evaluate(async () => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 288
    const ctx = canvas.getContext('2d')
    const stream = canvas.captureStream(24)
    const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' })
    const chunks = []
    recorder.ondataavailable = e => chunks.push(e.data)
    const done = new Promise(resolve => { recorder.onstop = resolve })
    recorder.start()
    for (let i = 0; i < 25; i++) {
      ctx.fillStyle = i % 2 ? '#2d374a' : '#b16500'
      ctx.fillRect(0, 0, 512, 288)
      await new Promise(resolve => setTimeout(resolve, 100))
    }
    recorder.stop()
    await done
    stream.getTracks().forEach(track => track.stop())
    return [...new Uint8Array(await new Blob(chunks).arrayBuffer())]
  })
  await panel.locator('[type=file]').setInputFiles({
    name: 'lantern.webm', mimeType: 'video/webm', buffer: Buffer.from(bytes),
  })
  await panel.getByText('Review paid video').click()
  expect(calls).toHaveLength(0)
  await panel.getByLabel(/permission to share/).check()
  page.on('dialog', d => d.accept())
  await panel.getByText('Review paid video').click()
  await expect(panel.locator('article [role=status]')).toContainText('Rendering', { timeout: 15000 })
  expect(calls[0]).toMatchObject({
    kind: 'shot-extend', rights: true, video: expect.stringMatching(/^data:video\/mp4;base64,/),
  })
  await panel.getByText('Request cancellation').click()
  await expect(panel.locator('article [role=status]')).toContainText('Cancellation requested')
  expect(calls.at(-1)).toEqual({ action: 'cancel', kind: 'shot-extend', requestId: 'shot-extend-1' })
})
