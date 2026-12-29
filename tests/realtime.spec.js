import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function studio(page) {
  await page.addInitScript(() => {
    const getFeed = async (constraints) => {
      window.wanted = constraints
      const source = document.createElement('canvas')
      source.width = 160
      source.height = 96
      const ctx = source.getContext('2d')
      window.liveStream = source.captureStream(12)
      const stream = window.liveStream
      const interval = setInterval(() => {
        if (!stream.active) return clearInterval(interval)
        ctx.fillStyle = '#0080ff'
        ctx.fillRect(0, 0, source.width, source.height)
      }, 50)
      return stream
    }
    navigator.mediaDevices.getUserMedia = getFeed
    navigator.mediaDevices.getDisplayMedia = getFeed
  })
  await page.goto('./#realtime')
  await page.locator('#webcam').waitFor()
}

async function local(page) {
  const jobs = []
  const image = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 320
    c.height = 480
    c.getContext('2d').fillRect(0, 0, 320, 480)
    return c.toDataURL()
  })
  await page.route('http://127.0.0.1:8789/**', (route) => {
    if (route.request().url().endsWith('/status'))
      return route.fulfill({
        json: {
          gpu: 'Local',
          models: ['fixture.safetensors'],
          providers: ['comfyui'],
          comfy: true,
        },
      })
    jobs.push(route.request().postDataJSON())
    return route.fulfill({ json: { image } })
  })
  await page.locator('#engine').click()
  await page.locator('#modelAdvanced summary').click()
  await page.locator('#provider').selectOption('comfyui')
  await page.locator('#token').fill('test')
  await page.locator('#pair').click()
  await page.locator('#apply').click()
  return jobs
}

test('Realtime preview-only, cropped PNG and original canvas keep their dimensions on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await studio(page)
  await page.locator('#liveAspect').selectOption('3:2')
  await expect(page.locator('#preview')).toHaveAttribute('height', '683')
  await page.locator('#soloPreview').click()
  await expect(page.locator('#drawing')).toBeHidden()
  await expect(page.locator('#preview')).toBeVisible()
  await page.locator('#download').click()
  await expect(page.locator('#resolution option:checked')).toHaveText('1024 × 683')
  await page.locator('#target').selectOption('source')
  await expect(page.locator('#resolution option:checked')).toHaveText('1024 × 1024')
  await page.locator('#target').selectOption('preview')
  const incoming = page.waitForEvent('download')
  await page.locator('#savePng').click()
  const png = await readFile(await (await incoming).path())
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1024, 683])
  await page.locator('#soloPreview').click()
  await expect(page.locator('#drawing')).toBeVisible()
  expect(await page.locator('#desk').evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0)
  await page.locator('#enhanceLive').click()
  await expect(page.locator('#resolutionInfo')).toContainText('2048 × 1366')
})

test('a shared screen feeds the main browser preview and stops when a frame is kept', async ({
  page,
}) => {
  await studio(page)
  await page.getByRole('button', { name: 'Original', exact: true }).click()
  await page.locator('#shareScreen').click()
  await expect(page.locator('#drawing')).toBeHidden()
  await expect(page.locator('#captureSource')).toHaveText('Screen')
  await expect
    .poll(() =>
      page
        .locator('#preview')
        .evaluate((c) => c.getContext('2d').getImageData(20, 20, 1, 1).data[2]),
    )
    .toBeGreaterThan(230)
  expect(await page.evaluate(() => window.wanted)).toEqual({ video: true, audio: false })
  await page.locator('#saveLive').click()
  await page.locator('#useFrame').click()
  await expect(page.locator('#drawing')).toBeVisible()
  await expect(page.locator('#remove')).toBeEnabled()
  expect(await page.evaluate(() => window.liveStream.active)).toBe(false)
  await page.goto('./#files')
  await expect(page.locator('#filesList article')).toHaveCount(1)
})

test('ComfyUI prompt-only redraw omits visual input and preserves generated dimensions', async ({
  page,
}) => {
  await studio(page)
  const jobs = await local(page)
  await page.locator('#textSource').click()
  await page.locator('#prompt').fill('Glass jars')
  await page.locator('#shuffleSeed').click()
  await page.locator('#liveAspect').selectOption('2:3')
  await page.locator('#generate').click()
  await expect(page.locator('#mode')).toHaveText('Generated')
  expect(jobs[0]).toEqual({
    provider: 'comfyui',
    model: 'fixture.safetensors',
    prompt: 'Glass jars',
    seed: +(await page.locator('#seed').inputValue()),
    width: 344,
    height: 512,
  })
  await expect(page.locator('#preview')).toHaveAttribute('height', '480')
  await expect(page.locator('#strengthWrap')).toBeHidden()
  await page.locator('#toCanvas').click()
  await expect(page.locator('#drawing')).toBeVisible()
  await expect(page.locator('#remove')).toBeEnabled()
  await page.locator('#generate').click()
  await expect.poll(() => jobs.length).toBe(2)
  expect(jobs[1].image).toMatch(/^data:image\/png/)
})

test('camera redraw requires a new opt-in, updates between jobs and does not archive frames', async ({
  page,
}) => {
  await studio(page)
  const jobs = await local(page)
  await page.locator('#auto').check()
  await page.locator('#webcam').click()
  await expect(page.locator('#cameraFeed')).toBeVisible()
  await expect(page.locator('#auto')).not.toBeChecked()
  await page.locator('#prompt').fill('Ice')
  await page.locator('#liveAspect').selectOption('3:2')
  expect(jobs).toHaveLength(0)
  await page.locator('#auto').check()
  await expect.poll(() => jobs.length).toBeGreaterThanOrEqual(2)
  await page.locator('#stopCapture').click()
  await expect(page.locator('#auto')).not.toBeChecked()
  const count = jobs.length
  await page.waitForTimeout(800)
  expect(jobs.length).toBe(count)
  const png = Buffer.from(jobs[0].image.split(',')[1], 'base64')
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([512, 344])
  await page.goto('./#files')
  await expect(page.locator('#filesList')).toContainText('No files')
})
