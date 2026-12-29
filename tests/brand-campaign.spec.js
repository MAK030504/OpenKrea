import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'

const field = (page, name) => page.locator('[data-prop=' + name + ']')
const download = async (page, selector) => {
  const [file] = await Promise.all([page.waitForEvent('download'), selector.click()])
  return readFile(await file.path())
}

for (const width of [1440, 390]) {
  test('ad catalog edits, restores and exports full-size creatives at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await page.goto('./#ad-studio')
    await page.locator('[name=brand]').fill('Cedar')
    await page.locator('[name=claims]').fill('Cotton\nWoven in small batches')
    await page.locator('[name=focus]').fill('31')
    await page.locator('[data-catalog]').click()
    await page.locator('.adCampaign [data-current]').click()
    const product = field(page, 'name')
    await product.fill('Red shoe')
    await product.blur()
    await field(page, 'claim').selectOption('Cotton')
    await field(page, 'count').selectOption('2')
    await page.getByLabel('Story · 9:16').check()
    await page.getByLabel('Preview placement').selectOption('9:16')
    await expect(page.locator('[data-visual] canvas')).toHaveAttribute('height', '1920')
    await expect(page.locator('[data-total]')).toHaveText('4 of 12 ads')
    const picker = page.waitForEvent('filechooser')
    await page.locator('.adCampaign [data-new]').click()
    await (await picker).setFiles('public/photos/1470770841072-f978cf4d019e.jpg')
    await expect(product).toHaveValue('')
    await product.fill('Travel case')
    await product.blur()
    await page.locator('.adCampaign [data-remove]').click()
    await expect(product).toHaveValue('Red shoe')
    await page.locator('.kitHistory [data-undo]').click()
    await expect(product).toHaveValue('Travel case')
    await page.locator('.kitHistory [data-redo]').click()
    await expect(product).toHaveValue('Red shoe')
    await page.locator('.kitHistory [data-undo]').click()
    await expect(page.locator('[data-total]')).toHaveText('6 of 12 ads')
    await page.locator('.adCampaign [data-make]').click()
    await expect(page.locator('[data-batch-message]')).toContainText('6 ads ready. Saved', { timeout: 15000 })
    await expect(page.locator('.adCards')).toHaveCount(2)
    await expect(page.locator('.adCards img')).toHaveCount(6)
    const first = await download(page, page.locator('.adCards button').first())
    expect(first.readUInt32BE(16)).toBe(1080)
    expect(first.readUInt32BE(20)).toBe(1080)
    await page.reload()
    await expect(product).toHaveValue('Travel case')
    await expect(page.locator('[name=focus]')).toHaveValue('31')
    await expect(page.locator('.adCards img')).toHaveCount(6)
    const zip = unzipSync(await download(page, page.locator('[data-batch-zip]')))
    expect(Object.keys(zip)).toHaveLength(6)
    expect(Buffer.from(zip['cedar-red-shoe-1x1-1.png']).equals(first)).toBe(true)
    const story = Buffer.from(zip['cedar-red-shoe-9x16-2.png'])
    expect(story.readUInt32BE(20)).toBe(1920)
    expect(Buffer.from(zip['cedar-red-shoe-1x1-3.png']).equals(first)).toBe(false)
    await page.locator('[name=claims]').fill('Woven in small batches')
    await page.locator('[name=claims]').blur()
    await expect(page.locator('[data-batch-zip]')).toBeHidden()
    await expect(page.locator('[data-gallery]')).toContainText('removed claim')
    await expect(page.locator('[data-make]')).toBeDisabled()
    expect(await page.locator('#desk').evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0)
  })
}

test('Shopify imports stay offline until a photo is requested and paid backgrounds require setup', async ({ page }) => {
  const contacts = []
  await page.route('https://store.example/**', (route) => {
    contacts.push(route.request())
    return route.fulfill({
      path: 'public/photos/1470770841072-f978cf4d019e.jpg',
      contentType: 'image/jpeg',
      headers: { 'access-control-allow-origin': '*' },
    })
  })
  await page.goto('./#ad-studio')
  await page.locator('[data-csv]').setInputFiles({
    name: 'products.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('URL handle,Title,SKU,Product image URL\nbag,"Bag, small",B4,https://store.example/bag.jpg\nbag,,,https://store.example/bag-2.jpg'),
  })
  await expect(field(page, 'name')).toHaveValue('Bag, small')
  await expect(field(page, 'sku')).toHaveValue('B4')
  await page.locator('.adSources select').selectOption({ index: 1 })
  expect(contacts).toHaveLength(0)
  await page.locator('[data-fetch]').click()
  await expect(page.locator('[data-visual] canvas')).toBeVisible()
  expect(contacts.map((r) => r.url())).toEqual(['https://store.example/bag-2.jpg'])
  expect(contacts[0].headers().referer).toBeUndefined()
  await field(page, 'enabled').check()
  await page.locator('[data-setting=engine]').selectOption('fal')
  await expect(page.locator('[data-cost]')).toContainText('paid')
  await page.locator('[data-make]').click()
  await expect(page.locator('#settings')).toBeVisible()
  await expect(page.locator('#provider')).toHaveValue('fal')
  await page.keyboard.press('Escape')
  await expect(page.locator('.adCards img')).toHaveCount(0)
})

test('the agent waits for approval before starting the writer and stops work on request', async ({ page }) => {
  await page.addInitScript(() => {
    window.asked = []
    window.stopped = 0
    // Hold the worker open to verify the message boundary without running inference.
    const Worker = window.Worker
    window.Worker = class {
      constructor(url, options) {
        if (!/\/worker-/.test(String(url))) return new Worker(url, options)
      }
      postMessage(request) {
        window.asked.push(request)
      }
      terminate() {
        window.stopped++
      }
    }
  })
  await page.goto('./#ad-studio')
  await page.locator('[name=claims]').fill('Woven strap\nWater resistant')
  await page.locator('.adCampaign [data-current]').click()
  await field(page, 'claim').selectOption('Woven strap')
  await page.locator('[data-setting=question]').fill('Keep the headline short.')
  await page.locator('.adCampaign [data-ask]').click()
  await expect(page.locator('[data-writing-consent]')).toContainText('367 MB')
  await page.locator('[data-writing-consent] [value=cancel]').click()
  expect(await page.evaluate(() => window.asked.length)).toBe(0)
  await page.locator('.adCampaign [data-ask]').click()
  await page.locator('[data-writing-consent] [value=start]').click()
  await expect.poll(() => page.evaluate(() => window.asked.length)).toBe(1)
  const job = await page.evaluate(() => window.asked[0])
  expect(job.prompt).toContain('Woven strap')
  expect(job.prompt).toContain('Keep the headline short.')
  expect(job.prompt).not.toMatch(/Water resistant|data:image|https:/)
  await page.locator('.adCampaign [data-stop]').click()
  await expect(page.locator('[data-batch-message]')).toContainText('Stopped')
  expect(await page.evaluate(() => window.stopped)).toBe(1)
  await expect(page.locator('[data-answer]')).toHaveText('')
})
