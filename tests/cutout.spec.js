import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const button = (p, name) => p.getByRole('button', { name, exact: true })
async function product(page) {
  const url = await page.evaluate(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 220
    const g = c.getContext('2d')
    g.fillStyle = '#fff'
    g.fillRect(0, 0, 220, 220)
    g.fillStyle = '#244282'
    g.fillRect(44, 44, 132, 132)
    g.fillStyle = '#fff'
    g.fillRect(88, 88, 44, 44)
    return c.toDataURL()
  })
  return {
    name: 'product.png',
    mimeType: 'image/png',
    buffer: Buffer.from(url.split(',')[1], 'base64'),
  }
}
async function exportPixels(p, name) {
  const waiting = p.waitForEvent('download')
  await button(p, name).click()
  const buffer = await readFile(await (await waiting).path())
  expect(buffer.toString('ascii', 1, 4)).toBe('PNG')
  return p.evaluate(async (data) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + data
    await image.decode()
    const c = document.createElement('canvas')
    c.width = c.height = image.width
    const g = c.getContext('2d')
    g.drawImage(image, 0, 0)
    return {
      width: c.width,
      samples: [0.05, 0.3, 0.5].map((x) => [
        ...g.getImageData(x * c.width, x * c.height, 1, 1).data,
      ]),
    }
  }, buffer.toString('base64'))
}
const expected = [
  [0, 0, 0, 0],
  [36, 66, 130, 255],
  [255, 255, 255, 255],
]
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', (route) =>
    route.request().url().startsWith(baseURL) ? route.continue() : route.abort(),
  )
})
for (const width of [1440, 390])
  test(
    'edge cutout, enclosed detail, brush correction and PNG export at ' + width,
    async ({ page: p }) => {
      const posted = []
      p.on('request', (r) => {
        if (r.method() === 'POST') posted.push(r.url())
      })
      await p.setViewportSize({ width, height: width === 1440 ? 900 : 844 })
      await p.goto('./#apps/background-remover')
      const upload = button(p, 'Add a picture')
      await expect(upload).toBeVisible()
      await p.evaluate(() => document.fonts.ready)
      const bounds = await upload.boundingBox()
      expect(bounds.width).toBe(179)
      expect(bounds.height).toBe(44)
      expect(Math.abs(bounds.y - (width === 390 ? 266 : 421))).toBeLessThan(6)
      await p.getByLabel('Compare example').fill('87')
      await expect(p.locator('.entryBefore')).toHaveCSS('clip-path', 'inset(0px 13% 0px 0px)')
      const pick = p.waitForEvent('filechooser')
      await upload.click()
      await (await pick).setFiles(await product(p))
      const output = p.getByLabel('Cutout preview')
      await expect(output).toBeVisible()
      const png = () => exportPixels(p, 'Download PNG')
      expect(await png()).toEqual({ width: 220, samples: expected })
      await output.click({ position: { x: 110, y: 110 } })
      expect((await png()).samples[2][3]).toBe(0)
      await button(p, 'Undo').click()
      await button(p, 'Redo').click()
      expect((await png()).samples[2][3]).toBe(0)
      await button(p, 'Restore').click()
      await output.click({ position: { x: 110, y: 110 } })
      expect((await png()).samples[2][3]).toBe(255)
      await button(p, 'Erase').click()
      await output.click({ position: { x: 66, y: 66 } })
      expect((await png()).samples[1][3]).toBe(0)
      await button(p, 'Undo').click()
      await button(p, 'Remove matching edge colors').click()
      await p.locator('[data-back]').selectOption('Custom color')
      await p.getByLabel('Cutout background color').fill('#ff3311')
      expect((await png()).samples[0]).toEqual([255, 51, 17, 255])
      await p.locator('[data-back]').selectOption('Transparent')
      await button(p, 'Original').click()
      expect((await png()).samples).toEqual(expected)
      await button(p, 'Save to Files').click()
      await expect(p.locator('.cutoutProps [role=status]')).toContainText('Saved in Files')
      expect(await p.locator('#desk').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
      await p.goto('./#files')
      await p.reload()
      // Every image has a Cutout action. Count titles and verify the original file survived too.
      await expect(p.locator('#filesList article strong')).toHaveText(['Cutout', 'product.png'])
      const saved = await p
        .locator('#filesList article img')
        .first()
        .evaluate(async (img) => {
          await img.decode()
          const canvas = document.createElement('canvas')
          canvas.width = canvas.height = 220
          const g = canvas.getContext('2d')
          g.drawImage(img, 0, 0, 220, 220)
          return [11, 66, 110].map((x) => [...g.getImageData(x, x, 1, 1).data])
        })
      expect(saved).toEqual(expected)
      expect(posted).toEqual([])
    },
  )
test('the paid cutout form is a separate explicit route, and Assets return to local correction', async ({
  page: p,
}) => {
  await p.goto('./#remove')
  await p.getByRole('link', { name: /BiRefNet/ }).click()
  await expect(p.locator('.mediaStudio')).toBeVisible()
  await p.getByRole('link', { name: /local color tool/ }).click()
  await button(p, 'Choose from Files').click()
  await p.locator('#assetGrid button').first().click()
  await expect(p.getByLabel('Cutout preview')).toBeVisible()
  await button(p, 'Use in Image').click()
  await expect(p.locator('#referencePanel')).toBeVisible()
})
test('a cutout workflow exports alpha and retains white interior details in a standalone app', async ({
  page: p,
}) => {
  await p.goto('./#graph?blank=1')
  await button(p, '+ Image input').click()
  await button(p, 'Connect from Image input').click()
  await button(p, 'Add Cutout').click()
  await button(p, 'Connect from Cutout').click()
  await button(p, 'Add Image output').click()
  await button(p, 'Save as app').click()
  const pick = p.waitForEvent('filechooser')
  await button(p, 'Upload').click()
  await (await pick).setFiles(await product(p))
  await expect(p.locator('.appInputs img')).toBeVisible()
  await button(p, 'Run app').click()
  await expect(p.locator('.appOutput canvas')).toBeVisible()
  const { samples, width } = await exportPixels(p, 'Download PNG')
  expect(width).toBe(1024)
  expect(samples).toEqual(expected)
})

test('subject selection waits for a click, rejects a corrupt file and stops without changing the mask', async ({
  page: p,
}) => {
  let requests = 0
  let release
  const untilStopped = new Promise((resolve) => {
    release = resolve
  })
  await p.route('**/*u2netp.onnx', async (route) => {
    requests++
    if (requests === 1) return route.fulfill({ status: 200, body: Buffer.from('invalid') })
    await untilStopped
    await route.abort().catch(() => {})
  })
  await p.goto('./#remove')
  await button(p, 'Choose from Files').click()
  await p.locator('#assetGrid button').first().click()
  const canvas = p.getByLabel('Cutout preview')
  const before = await canvas.evaluate((c) => c.toDataURL())
  const find = p.getByRole('button', { name: /^Find subject/ })
  const status = p.locator('.cutoutProps [role=status]')
  expect(requests).toBe(0)
  try {
    await find.click()
    await expect(status).toContainText('Could not verify')
    expect(requests).toBe(1)
    expect(await canvas.evaluate((c) => c.toDataURL())).toEqual(before)
    await find.click()
    await expect.poll(() => requests).toBe(2)
    await p.locator('.cutoutProps').getByRole('button', { name: 'Stop', exact: true }).click()
    await expect(status).toContainText('Stopped')
    expect(await canvas.evaluate((c) => c.toDataURL())).toEqual(before)
    await button(p, 'Reset').click()
    await expect(button(p, 'Undo')).toBeEnabled()
  } finally {
    release()
  }
})

test('Find subject graph waits for Run and can retry a damaged model file', async ({ page: p }) => {
  let requests = 0
  await p.route('**/*u2netp.onnx', async (route) => {
    requests++
    await route.fulfill({ status: 200, body: Buffer.from('bad') })
  })
  await p.goto('./#graph?blank=1')
  await button(p, '+ Image input').click()
  await button(p, 'Connect from Image input').click()
  await button(p, 'Add Find subject').click()
  await button(p, 'Connect from Find subject').click()
  await button(p, 'Add Image output').click()
  await button(p, 'Save graph').click()
  await expect(p.locator('#toast')).toContainText('Graph saved')
  await p.reload()
  await button(p, 'Restore').click()
  await expect(p.locator('.graph-subject select')).toHaveValue('0')
  expect(requests).toBe(0)
  await button(p, 'Run graph').click()
  await expect(p.locator('.graphDesk [role=status]')).toContainText('Could not verify')
  expect(requests).toBe(1)
  await p.getByRole('button', { name: /Retry/ }).first().click()
  await expect.poll(() => requests).toBe(2)
  await expect(p.locator('.graphDesk [role=status]')).toContainText('Could not verify')
})
