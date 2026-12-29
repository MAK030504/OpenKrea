import { expect, test } from '@playwright/test'

for (const width of [1440, 390])
  test(
    'text video starts locally, reviews a paid draft and keeps changes at ' + width,
    async ({ page: p, baseURL }) => {
      const calls = []
      await p.route('**/*', (r) => {
        const req = r.request()
        if (req.method() === 'POST') calls.push(req.url())
        return req.url().startsWith(baseURL) ? r.continue() : r.abort()
      })
      await p.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      await p.goto('./#film')
      const models = p.locator('#samplePick')
      await expect(models).toHaveText('Model Wan 2.1 VACE')
      await p.evaluate(() => document.fonts.ready)
      const pos = await models.boundingBox()
      expect(Math.abs(pos.x - (width === 390 ? 106 : 364))).toBeLessThanOrEqual(1)
      expect(pos).toMatchObject({ y: width === 390 ? 12 : 20, width: 179, height: 40 })
      const draft = p.getByLabel('Video draft')
      await expect(draft).toBeInViewport()
      await expect(p.locator('#localVideo')).toBeInViewport()
      await draft.fill('The wind ripples through a field of wheat')
      await p.locator('#localVideo').click()
      const panel = p.locator('.localClip')
      await expect(panel.locator('textarea')).toHaveValue(
        'The wind ripples through a field of wheat',
      )
      await expect(panel.locator('[data-setup]')).toBeVisible()
      await panel.locator('textarea').fill('The wind picks up')
      await panel.locator('[data-close]').click()
      await expect(draft).toHaveValue('The wind picks up')
      await models.click()
      await p.locator('.videoModels button').filter({ hasText: '14B' }).click()
      const review = p.locator('.mediaStudio textarea')
      await expect(review).toHaveValue('The wind picks up')
      await expect(p.locator('.mediaStudio form')).toContainText('Provider rates apply')
      await review.fill('The wind slows down')
      await p.getByRole('button', { name: 'Local video draft' }).click()
      await expect(draft).toHaveValue('The wind slows down')
      await draft.clear()
      await p.locator('#composeMedia').click()
      await expect(review).toHaveValue('')
      await p.getByRole('button', { name: 'Local video draft' }).click()
      await p.locator('#filmShots').click()
      await expect(p.locator('#sequenceStart')).toBeVisible()
      expect(calls).toEqual([])
    },
  )
