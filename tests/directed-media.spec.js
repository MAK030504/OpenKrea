import { test, expect } from '@playwright/test'

for (const width of [390, 1440]) {
  for (const tool of ['lipsync', 'recast', 'style']) {
    test(tool + ' restores the saved project at ' + width + ' without restoring consent', async ({ page }) => {
      await page.setViewportSize({ width, height: 900 })
      const calls = []
      page.on('request', req => { if (req.method() === 'POST') calls.push(req.url()) })
      await page.goto('./#' + tool)
      const form = page.locator('.directed form')
      const field = name => form.locator('[name=' + name + ']')
      await expect(form).toBeVisible()
      if (tool === 'lipsync') {
        await page.locator('[data-example]').first().click()
        await expect(form.locator('#faceAudio')).toBeVisible()
        await field('sync').selectOption('remap')
        await field('lipModel').selectOption('lipsync-2-pro')
      } else if (tool === 'recast') {
        await form.locator('[data-add]').click()
        await field('portrait1').setInputFiles('public/photos/1470770841072-f978cf4d019e.jpg')
        await field('target1').fill('Speaker on the right')
        await field('keepAudio').uncheck()
        await field('portraitRights1').check()
      } else {
        await form.locator('[data-example]').click()
        await field('shape').selectOption('portrait_4_3')
        await field('scale').fill('68')
      }
      if (tool !== 'style') await field('rights').check()
      await form.locator('[data-save]').click()
      await expect(page.locator('[data-note]')).toContainText('Draft saved')
      await page.reload()
      await form.locator('[data-load]').click()
      await expect(page.locator('[data-note]')).toContainText('reopened')
      if (tool !== 'style') await expect(field('rights')).not.toBeChecked()
      if (tool === 'lipsync') {
        await expect(field('sync')).toHaveValue('remap')
        await expect(field('lipModel')).toHaveValue('lipsync-2-pro')
        await expect(form.locator('#faceAudio')).toBeVisible()
      } else if (tool === 'recast') {
        await expect(field('target1')).toHaveValue('Speaker on the right')
        await expect(field('portraitRights1')).not.toBeChecked()
        await expect(field('keepAudio')).not.toBeChecked()
        await expect(form.locator('[data-source=portrait1] img')).toBeVisible()
      } else {
        await expect(field('scale')).toHaveValue('68')
        await expect(field('description')).toHaveValue(/porcelain/)
      }
      await form.locator('[data-undo]').click()
      await expect(form.locator('[data-redo]')).toBeEnabled()
      await form.locator('[data-redo]').click()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
      expect(calls).toEqual([])
    })
  }
}
