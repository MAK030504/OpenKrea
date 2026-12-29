import { test, expect } from '@playwright/test'

const button = (page, name) => page.getByRole('button', { name, exact: true })

async function webOnly(page) {
  // No weights or requests in the control tests. For real images see tests/local-sprite.mjs.
  await page.addInitScript(() => {
    window.starts = []
    window.stops = 0
    window.Worker = class {
      postMessage(data) {
        window.starts.push(data)
        this.onmessage({ data: { percent: 30, label: 'Reading model' } })
      }
      terminate() {
        window.stops++
      }
    }
  })
}

test('Mini Pixel Art requires Generate, explains the dimensions and cancels on navigation', async ({
  page,
}) => {
  await webOnly(page)
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./#image?setup=auto')
  await page.locator('#quickPixel').click()
  await expect(page.locator('#modelSummary')).toContainText('16 × 16')
  await expect(page.locator('#modelSummary')).toContainText('36 MB')
  await button(page, 'Use Mini Pixel Art').click()
  await expect(page.locator('#pickRef')).toBeDisabled()
  await expect(page.locator('#imageStyle')).toBeDisabled()
  await expect(page.locator('#imageAspect')).toBeDisabled()
  await page.locator('#moreSettings').click()
  await expect(page.locator('#outputSize')).toHaveText('16 × 16')
  await page.locator('#imageSeed').fill('42')
  await page.locator('#description').fill('Blue potion bottle with a gold cap')
  expect(await page.evaluate(() => window.starts)).toEqual([])
  await page.locator('#submit').click()
  await expect(page.locator('#job')).toContainText('30%')
  expect(await page.evaluate(() => window.starts)).toEqual([
    { seed: 42, prompt: 'Blue potion bottle with a gold cap' },
  ])
  await page.goto('./#files')
  await expect.poll(() => page.evaluate(() => window.stops)).toBe(1)
  await expect(page.locator('#filesList article')).toHaveCount(0)
})

test('Pocket icons preserves model inputs and can stop and resume without a server', async ({
  page,
}) => {
  await webOnly(page)
  await page.goto('./#nodes?tab=templates')
  const tile = page.locator('.nodeTiles button').filter({ hasText: 'Pocket icons' })
  await expect(tile).toContainText('Free pixel art')
  await tile.click()
  await button(page, 'Save as app').click()
  await expect(page.locator('.appInputs textarea')).toHaveValue('A red apple with a green leaf')
  expect(await page.evaluate(() => window.starts)).toEqual([])
  await button(page, 'Run app').click()
  await expect(page.locator('.runProgress summary')).toHaveText('Step 1 of 3')
  await button(page, 'Stop').click()
  await expect(page.locator('.runProgress summary')).toHaveText('Stopped · 0 of 3')
  await button(page, 'Resume').click()
  await expect(page.locator('.runProgress summary')).toHaveText('Step 1 of 3')
  expect(await page.evaluate(() => window.starts)).toEqual(
    Array(2).fill({ seed: 7, prompt: 'A red apple with a green leaf' }),
  )
  await button(page, 'Stop').click()
  await expect.poll(() => page.evaluate(() => window.stops)).toBe(2)
})
