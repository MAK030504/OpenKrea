import { test, expect } from '@playwright/test'

for (const width of [1440, 390])
  test(
    'picture, camera and local or paid motion drafts at ' + width,
    async ({ page: p, baseURL }) => {
      const calls = []
      await p.route('**/*', (r) => {
        const req = r.request()
        if (req.method() === 'POST') calls.push(req.url())
        return req.url().startsWith(baseURL) ? r.continue() : r.abort()
      })
      const phone = width === 390
      await p.setViewportSize({ width, height: phone ? 844 : 900 })
      await p.goto('./#apps/image-to-video')
      const action = p.locator('#motionAction')
      const method = p.locator('#motionModel')
      const source = p.locator('#motionPhoto')
      await expect(action).toBeEnabled()
      await expect(source).toHaveAttribute('src', /./)
      await p.evaluate(() => document.fonts.ready)
      const stage = p.locator('.entryDemo')
      const bounds = await stage.boundingBox()
      expect(bounds.x).toEqual(phone ? 16 : 592)
      expect(bounds.width).toEqual(phone ? 358 : 784)
      expect(Math.abs(bounds.y - (phone ? 266 : 112))).toBeLessThanOrEqual(phone ? 24 : 1)
      expect(Math.round(bounds.height)).toEqual(phone ? 201 : 441)
      await expect(action).toHaveText('Upload an image')
      await expect(action).toBeInViewport()
      const canvas = p.locator('#motionPreview')
      const frame = () => canvas.evaluate((c) => c.toDataURL())
      const before = await frame()
      await expect.poll(frame).not.toEqual(before)
      await p.locator('#motionPause').click()
      const paused = await frame()
      await p.waitForTimeout(160)
      expect(await frame()).toEqual(paused)
      await p.locator('#motionCompare').fill('78')
      await expect(source).toHaveCSS('clip-path', /22%/)
      const png = await p.evaluate(() => {
        const c = document.createElement('canvas')
        c.width = 320
        c.height = 180
        const g = c.getContext('2d')
        g.fillStyle = '#1269aa'
        g.fillRect(0, 0, 320, 180)
        g.fillStyle = '#fdd033'
        g.fillRect(35, 60, 85, 85)
        return c.toDataURL()
      })
      const content = Buffer.from(png.split(',')[1], 'base64')
      if (phone) {
        const upload = p.waitForEvent('filechooser')
        await action.click()
        await (await upload).setFiles({ name: 'scene.png', mimeType: 'image/png', buffer: content })
      } else {
        const dataTransfer = await p.evaluateHandle(
          (bytes) => {
            const data = new DataTransfer()
            data.items.add(new File([Uint8Array.from(bytes)], 'scene.png', { type: 'image/png' }))
            return data
          },
          [...content],
        )
        await stage.dispatchEvent('drop', { dataTransfer })
        await dataTransfer.dispose()
      }
      await expect(source).toHaveAttribute('src', png)
      await expect(action).toHaveText('Review local video')
      await p.getByRole('button', { name: 'Pan right', exact: true }).click()
      const prompt = p.locator('#motionText')
      await expect(prompt).toHaveValue(/Pan right/)
      await prompt.fill('A paper boat drifts across the lake.')
      await action.click()
      const panel = p.locator('dialog.localClip')
      await expect(panel.locator('textarea')).toHaveValue('A paper boat drifts across the lake.')
      await expect(panel.locator('img')).toHaveJSProperty('naturalWidth', 320)
      await expect(panel.locator('[data-setup]')).toBeVisible()
      await panel.locator('[data-close]').click()
      await method.selectOption('paid')
      await expect(action).toHaveText('Review paid draft')
      await action.click()
      await expect(p.locator('#mediaThumb')).toHaveAttribute('src', png)
      await expect(p.locator('.mediaStudio textarea')).toHaveValue(
        'A paper boat drifts across the lake.',
      )
      await p.getByRole('button', { name: 'Try local video' }).click()
      await expect(source).toHaveAttribute('src', png)
      await expect(prompt).toHaveValue('A paper boat drifts across the lake.')
      await method.selectOption('camera')
      await p.getByRole('button', { name: 'Tilt up', exact: true }).click()
      await expect(prompt).toHaveValue('A paper boat drifts across the lake.')
      await action.click()
      await expect(p.locator('[data-move]')).toHaveValue('Tilt up')
      await expect(p.locator('.seqStage canvas')).toBeVisible()
      expect(calls).toEqual([])
    },
  )
