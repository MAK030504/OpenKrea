import { test, expect } from '@playwright/test'

async function setup(page, baseURL, providers = ['fal']) {
  const origin = 'http://127.0.0.1:43876'
  const token = 'private-test-launcher-token'
  const calls = []
  await page.addInitScript(
    (cfg) => {
      window.__OPEN_STUDIO__ = Object.freeze(cfg)
    },
    { token, origin },
  )
  await page.route('**/*', (r) =>
    r.request().url().startsWith(baseURL) ? r.continue() : r.abort(),
  )
  await page.route(origin + '/**', async (r) => {
    const req = r.request()
    expect(req.headers().authorization).toBe('Bearer ' + token)
    if (req.url() === origin + '/status')
      return r.fulfill({ json: { providers, models: [], comfy: false, gpu: 'Fixture' } })
    expect(req.url()).toBe(origin + '/media')
    const call = req.postDataJSON()
    calls.push(call)
    return r.fulfill({
      json:
        call.action === 'submit'
          ? { requestId: 'test-trellis-job' }
          : { status: 'COMPLETED', url: 'https://fal.media/fixture.glb' },
    })
  })
  await page.goto('./#mesh')
  await expect(page.locator('#meshInfo')).toContainText('triangles')
  return calls
}

for (const width of [1440, 390])
  test(
    'compare a local relief, review a simulated paid mesh and resume the saved job at ' + width,
    async ({ page: p, baseURL }) => {
      await p.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      const calls = await setup(p, baseURL)
      const button = p.locator('#meshSubmit')
      await expect(button).toHaveText('Upload an image')
      const stage = await p.locator('#meshStage').boundingBox()
      if (width === 1440) expect(stage).toEqual({ x: 732, y: 112, width: 504, height: 504 })
      else {
        expect(stage).toMatchObject({ x: 16, width: 358, height: 358 })
        expect(Math.abs(stage.y - 281)).toBeLessThanOrEqual(24)
      }
      const data = await p.evaluate(() => {
        const canvas = document.createElement('canvas')
        const c = canvas.getContext('2d')
        c.fillStyle = '#e95e3c'
        c.fillRect(0, 0, 300, 150)
        return canvas.toDataURL()
      })
      const upload = p.waitForEvent('filechooser')
      await button.click()
      await (
        await upload
      ).setFiles({
        name: 'color.png',
        mimeType: 'image/png',
        buffer: Buffer.from(data.split(',')[1], 'base64'),
      })
      await expect(button).toHaveText('Review TRELLIS · Paid')
      await expect(p.locator('#meshBefore')).toHaveAttribute('src', data)
      await button.click()
      await expect(p.locator('#mediaThumb')).toHaveAttribute('src', data)
      const compare = p.getByRole('button', { name: 'Compare local relief' })
      await compare.click()
      await expect(p.locator('#meshInfo')).toContainText('300 × 150')
      await expect(button).toHaveText('Review TRELLIS · Paid')
      await button.click()
      const review = p.getByRole('button', { name: 'Review request' })
      let warning
      p.once('dialog', async (d) => {
        warning = d.message()
        await d.dismiss()
      })
      await review.click()
      await expect(review).toBeEnabled()
      expect(warning).toContain('to fal for Image to 3D using TRELLIS? This is a paid request.')
      expect(calls).toHaveLength(0)
      p.once('dialog', (d) => d.accept())
      await review.click()
      await expect(p.locator('#mediaJobs')).toContainText('Submitted · test-trellis-job')
      expect(calls).toEqual([{ action: 'submit', kind: 'mesh', source: data, confirmed: true }])
      await p.reload()
      await p.locator('.meshJobs').click()
      await p.getByRole('button', { name: 'Check status' }).click()
      await expect(p.locator('#mediaJobs a')).toHaveAttribute(
        'href',
        'https://fal.media/fixture.glb',
      )
      expect(calls[1]).toEqual({ action: 'status', kind: 'mesh', requestId: 'test-trellis-job' })
      await compare.click()
      await expect(p).toHaveURL(/#mesh$/)
      await expect(p.locator('#meshStage')).toBeVisible()
      expect(calls).toHaveLength(2)
    },
  )

test('a non-fal launcher routes a TRELLIS request to provider setup without submitting', async ({
  page: p,
  baseURL,
}) => {
  const calls = await setup(p, baseURL, ['replicate'])
  await p.locator('#trellis').click()
  await p.getByRole('button', { name: 'Review request' }).click()
  await expect(p.locator('#friendlyModel')).toHaveValue('fal')
  await expect(p.locator('#modelGuidance')).toContainText('Start with provider')
  expect(calls).toHaveLength(0)
})
