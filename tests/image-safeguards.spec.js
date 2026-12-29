import { expect, test } from '@playwright/test'

const pixels = canvas => canvas.evaluate(c => c.toDataURL())

test('selection undo and redo restore the same mask and a new edit clears the redo branch', async ({ page }) => {
  await page.goto('./#retouch')
  const mask = page.locator('#regionCanvas')
  const original = await pixels(mask)
  await mask.click()
  const marked = await pixels(mask)
  expect(marked).not.toEqual(original)
  await page.locator('#maskUndo').click()
  expect(await pixels(mask)).toEqual(original)
  await page.locator('#maskRedo').click()
  expect(await pixels(mask)).toEqual(marked)
  await page.locator('#maskUndo').click()
  await page.locator('#maskAll').click()
  await expect(page.locator('#maskRedo')).toBeDisabled()
})

test('cutout history includes backgrounds, softness and cancelled backdrop choices', async ({ page }) => {
  await page.goto('./#remove')
  await page.getByRole('button', { name: 'Choose from Files', exact: true }).click()
  await page.locator('#assetGrid button').first().click()
  const surface = page.getByLabel('Cutout preview')
  const original = await pixels(surface)
  const back = page.locator('[data-back]')
  await back.selectOption('Custom color')
  await page.getByLabel('Cutout background color').fill('#1234ff')
  const colored = await pixels(surface)
  await page.locator('[data-feather]').fill('2')
  await page.locator('[data-undo]').click()
  await expect(page.locator('[data-feather]')).toHaveValue('0')
  expect(await pixels(surface)).toEqual(colored)
  await page.locator('[data-undo]').click()
  await page.locator('[data-undo]').click()
  await expect(back).toHaveValue('Transparent')
  expect(await pixels(surface)).toEqual(original)
  await page.locator('[data-redo]').click()
  await page.locator('[data-redo]').click()
  expect(await pixels(surface)).toEqual(colored)
  await back.selectOption('Picture')
  await expect(page.locator('#assets')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(back).toHaveValue('Custom color')
  expect(await pixels(surface)).toEqual(colored)
})

test('failed vector storage leaves a downloadable result and no success message', async ({ page }) => {
  await page.goto('./#vectorize')
  await expect(page.locator('#svgSave')).toBeEnabled()
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function (value, key) {
      if (key === 'data') throw new DOMException('Full', 'QuotaExceededError')
      return put.apply(this, arguments)
    }
  })
  await page.locator('#vectorRaster').click()
  await expect(page.locator('#toast')).toContainText('Files could not save')
  await expect(page.locator('#svgSave')).toBeEnabled()
  await expect(page.locator('#vectorRaster')).toBeEnabled()
  await expect(page).toHaveURL(/#vectorize/)
})

test('a worker startup failure does not offer an empty SVG or a stale PNG', async ({ page }) => {
  await page.addInitScript(() => {
    const Worker = window.Worker
    window.Worker = class extends Worker {
      constructor(url, options) {
        if (String(url).includes('vector-trace')) throw new Error('Disabled for this check')
        super(url, options)
      }
    }
  })
  await page.goto('./#vectorize')
  await expect(page.locator('#vectorInfo')).toContainText('Tracing could not start')
  await expect(page.locator('#svgSave')).toBeDisabled()
  await expect(page.locator('#vectorRaster')).toBeDisabled()
})
