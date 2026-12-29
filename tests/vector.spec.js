import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

function artwork(page) {
  return page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = 180
    c.height = 120
    const g = c.getContext('2d')
    g.fillStyle = '#fff'
    g.fillRect(10, 10, 160, 100)
    g.fillStyle = '#ac4741'
    g.fillRect(55, 25, 70, 70)
    return c.toDataURL().split(',')[1]
  })
}
async function pixels(img) {
  await img.decode()
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  const g = c.getContext('2d')
  g.drawImage(img, 0, 0)
  return [
    c.width,
    c.height,
    ...[0.015, 0.2, 0.5].map((x) => [...g.getImageData(c.width * x, c.height / 2, 1, 1).data]),
  ]
}
for (const width of [1440, 390]) {
  test(
    'vector comparison, rapid retrace and transparent 2× export at ' + width,
    async ({ page: p, baseURL }) => {
      const errors = []
      p.on('pageerror', (e) => errors.push(e.message))
      await p.route('**/*', (route) =>
        route.request().url().startsWith(baseURL) ? route.continue() : route.abort(),
      )
      await p.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      await p.goto('./#apps/vectorize')
      await expect(p.locator('#vectorInfo')).toContainText('paths')
      await p.evaluate(() => document.fonts.ready)
      const button = p.getByRole('button', { name: 'Add a picture', exact: true })
      const bounds = await button.boundingBox()
      expect([bounds.width, bounds.height]).toEqual([179, 44])
      expect(Math.abs(bounds.y - (width === 390 ? 244 : 437))).toBeLessThan(6)
      await p.getByLabel('Compare example').fill('61')
      await expect(p.locator('.entryBefore')).toHaveCSS('clip-path', 'inset(0px 39% 0px 0px)')
      const pick = p.waitForEvent('filechooser')
      await button.click()
      await (
        await pick
      ).setFiles({
        name: 'ink.png',
        mimeType: 'image/png',
        buffer: Buffer.from(await artwork(p), 'base64'),
      })
      const preview = p.locator('.vectorDesk #svgPreview')
      await expect(preview).toBeVisible()
      await expect(p.locator('#vectorInfo')).toContainText('paths')
      const original = await preview.evaluate(pixels)
      expect(original[2]).toEqual([0, 0, 0, 0])
      expect(original[4][3]).toBe(255)
      await p.locator('#vecCompare').click()
      await expect(preview).toBeHidden()
      await p.locator('#vecCompare').click()
      await p.locator('#traceMode').selectOption('smooth')
      await p.locator('#traceMode').selectOption('ink')
      await expect(p.locator('#colors')).toBeHidden()
      await expect(p.locator('#vectorInfo')).toContainText('paths')
      const clear = [0, 0, 0, 0],
        black = [0, 0, 0, 255]
      expect(await preview.evaluate(pixels)).toEqual([180, 120, clear, [255, 255, 255, 255], black])
      // Both changes happen in the same task, before a worker can return.
      const blocked = await p.evaluate(() => {
        for (const input of ['#inkThreshold', '#clearPaper']) {
          const node = document.querySelector(input)
          if (node.type === 'checkbox') node.checked = true
          else node.value = '193'
          node.dispatchEvent(new Event('change'))
        }
        return ['#svgSave', '#vectorRaster', '#vectorEdit'].every(
          (sel) => document.querySelector(sel).disabled,
        )
      })
      expect(blocked).toBe(true)
      const download = p.waitForEvent('download')
      await p.locator('#svgSave').click()
      const svg = await readFile(await (await download).path(), 'utf-8')
      expect(svg).toContain('viewBox="0 0 180 120"')
      expect(svg.match(/<path/g)).toHaveLength(1)
      expect(svg).not.toContain('opacity="0"')
      expect(svg).not.toMatch(/<image|<script|NaN/)
      expect(await preview.evaluate(pixels)).toEqual([180, 120, clear, clear, black])
      await p.locator('#rasterScale').selectOption('2')
      await p.locator('#vectorRaster').click()
      await expect(p.locator('#filesList article strong')).toHaveText(['Vector preview', 'ink.png'])
      await p.reload()
      expect(await p.locator('#filesList article img').first().evaluate(pixels)).toEqual([
        360,
        240,
        clear,
        clear,
        black,
      ])
      expect(errors).toEqual([])
    },
  )
}
