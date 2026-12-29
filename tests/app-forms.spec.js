import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const builder = (page) => page.getByRole('dialog', { name: 'Design app form' })
const field = (page, name) => builder(page).locator('[data-field="' + name + '"]')
const input = (page, name) => page.locator('.formField[data-field="' + name + '"]')
async function exportApp(page) {
  const pending = page.waitForEvent('download')
  await button(page, 'Export app').click()
  return JSON.parse(await readFile(await (await pending).path(), 'utf8'))
}
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', (r) =>
    r.request().url().startsWith(baseURL) ? r.continue() : r.abort(),
  )
})

test('workflow form labels, defaults, order and output choices survive restore and export', async ({
  page,
}) => {
  await page.goto('./#graph')
  await page.getByLabel('Project name').fill('Print series')
  await button(page, 'Connect from Print filter').click()
  await button(page, 'Add Image output').click()
  await button(page, 'App form').click()
  const source = field(page, '1-source')
  await source.getByLabel('Label', { exact: true }).fill('Cover photograph')
  await source.getByLabel('Description').fill('Use a square photo')
  await source.getByLabel('Required').uncheck()
  await button(page, 'Apply form').click()
  await expect(builder(page).getByRole('status')).toContainText('Choose a sample picture')
  await source.getByLabel('Default').selectOption('4')
  await source.locator('img').evaluate((img) => img.decode())
  const strength = field(page, '2-mix')
  await strength.getByLabel('Default').fill('47')
  await strength.getByLabel('Label', { exact: true }).fill('Tint')
  await strength.getByLabel('Earlier').click()
  await strength.getByLabel('Earlier').click()
  await field(page, '2-value').getByLabel('Show in app').uncheck()
  await field(page, '3-output').getByLabel('Label', { exact: true }).fill('Original order')
  await field(page, '4-output').getByLabel('Label', { exact: true }).fill('First print')
  await field(page, '4-output').getByLabel('Earlier').click()
  await button(page, 'Apply form').click()
  await expect(builder(page)).toHaveCount(0)
  await button(page, 'Save graph').click()
  await expect(page.locator('#toast')).toContainText('Graph saved')
  await page.reload()
  await button(page, 'Restore').click()
  await expect(page.locator('.graph-output')).toHaveCount(2)
  await button(page, 'Save as app').click()
  await expect(page.locator('.appInputs .formField b')).toHaveText(['Tint *', 'Cover photograph'])
  await expect(input(page, '1-source')).toContainText('Use a square photo')
  await expect(input(page, '2-value')).toHaveCount(0)
  await expect(page.getByLabel('Tint', { exact: true })).toHaveValue('47')
  await page.getByLabel('Tint', { exact: true }).fill('72')
  await button(page, 'Run app').click()
  await expect(page.locator('.appOutput h2')).toHaveText(['First print', 'Original order'])
  await expect(page.locator('.appOutput canvas')).toHaveCount(2)
  const app = await exportApp(page)
  expect(JSON.stringify(app)).not.toMatch(/data:image|\.jpg|attachment|token/i)
  expect(app.form[0]).toMatchObject({ label: 'Tint', initial: '47' })
  await page.reload()
  await expect(page.getByLabel('Tint', { exact: true })).toHaveValue('47')
  await expect(page.locator('.appHistory summary')).toContainText('v1 · 1')
  await page.locator('.appHistory summary').click()
  await expect(page.locator('.appHistory li')).toContainText('Done · 2 outputs')
  const history = await page.evaluate(async () => {
    const id = document.querySelector('[aria-label="App version"]').value
    return new Promise((resolve) => {
      const request = indexedDB.open('openkrea-library')
      request.onsuccess = () => {
        const store = request.result.transaction('items').objectStore('items')
        const result = store.get('workflow-history-' + id)
        result.onsuccess = () => resolve(result.result)
      }
    })
  })
  expect(Object.keys(history[0]).sort()).toEqual(['at', 'ms', 'outputs', 'status'])
  await button(page, 'Edit a copy').click()
  await button(page, 'App form').click()
  await expect(field(page, '2-mix').getByLabel('Default')).toHaveValue('47')
})

test('mobile form enforces a required upload and preserves failed run history', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./#graph')
  await button(page, 'App form').click()
  await field(page, '1-source').getByLabel('Label', { exact: true }).fill('Your photo')
  await field(page, '3-output').getByLabel('Show in app').uncheck()
  await button(page, 'Apply form').click()
  await expect(builder(page).getByRole('status')).toContainText('Show at least one output')
  await field(page, '3-output').getByLabel('Show in app').check()
  await button(page, 'Apply form').click()
  await button(page, 'Save as app').click()
  await button(page, 'Run app').click()
  await expect(page.locator('.appOutput')).toContainText('Choose a picture for Your photo')
  await button(page, 'Select asset').click()
  await page.locator('#assetGrid button').nth(1).click()
  await expect(page.locator('.appInputs img')).toBeVisible()
  await button(page, 'Run app').click()
  await expect(page.locator('.appOutput canvas')).toBeVisible()
  await expect(page.locator('.appHistory summary')).toContainText('v1 · 2')
  await page.reload()
  await page.locator('.appHistory summary').click()
  const list = page.locator('.appHistory li')
  await expect(list.first()).toContainText('Done')
  await button(page, 'Sort runs · Latest first').click()
  await expect(list.first()).toContainText('Failed')
  expect(await page.locator('#desk').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  page.once('dialog', (dialog) => dialog.accept())
  await button(page, 'Clear history').click()
  await expect(page.locator('.appHistory ol')).toContainText('No runs')
})

test('deleted versions stay retired, sorting and malformed imports leave the draft intact', async ({
  page,
}) => {
  await page.goto('./#graph')
  await page.getByLabel('Project name').fill('New issue')
  await button(page, 'App form').click()
  await field(page, '2-mix').getByLabel('Label', { exact: true }).fill('Strength')
  await button(page, 'Apply form').click()
  await button(page, 'Save graph').click()
  await expect(page.locator('#toast')).toContainText('Graph saved')
  await button(page, 'Save as app').click()
  const current = page.locator('[aria-label="App version"] option:checked')
  await expect(current).toHaveText('New issue · v1')
  async function releaseAgain() {
    await page.goto('./#graph')
    await button(page, 'Restore').click()
    await expect(page.getByLabel('Project name')).toHaveValue('New issue')
    await button(page, 'Save as app').click()
  }
  await releaseAgain()
  await expect(current).toHaveText('New issue · v2')
  page.once('dialog', (d) => d.accept())
  await button(page, 'Delete').click()
  await expect(current).toHaveText('New issue · v1')
  await releaseAgain()
  await expect(current).toHaveText('New issue · v3')
  await page.getByLabel('Strength', { exact: true }).fill('64')
  await button(page, 'Sort apps · Newest').click()
  await expect(page.locator('[aria-label="App version"] option').first()).toHaveText(
    'New issue · v1',
  )
  await expect(current).toHaveText('New issue · v3')
  await expect(page.getByLabel('Strength', { exact: true })).toHaveValue('64')
  const app = await exportApp(page)
  const choose = () =>
    page.locator('.appLibrary input[type=file]').setInputFiles({
      name: 'form.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(app)),
    })
  app.form.find((field) => field.key === 'source').initial = 'https://untrusted.invalid/image'
  await choose()
  await expect(page.locator('#toast')).toContainText('Check the value')
  await expect(current).toHaveText('New issue · v3')
  app.form.find((field) => field.key === 'source').initial = '2'
  app.form.find((field) => field.key === 'source').label = '<img src=x>'
  app.name = 'Imported print'
  await choose()
  await expect(current).toHaveText('Imported print · v1')
  await expect(input(page, '1-source').locator('b')).toHaveText('<img src=x> *')
  await expect(input(page, '1-source').locator('b img')).toHaveCount(0)
  await button(page, 'Run app').click()
  await expect(page.locator('.appOutput canvas')).toHaveCount(1)
})

for (const width of [1440, 390]) {
  test('Apps starter layout, example to PNG and return at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await page.goto('./#apps')
    await expect(page.locator('.appLibrary h1')).toHaveText('Cool blue print')
    await expect(page.locator('.appOutput h2')).toHaveText('Results')
    await expect(button(page, 'Run app')).toBeInViewport()
    await expect(button(page, 'Use example')).toBeInViewport()
    const a = await page.locator('.appInputs').boundingBox()
    const b = await page.locator('.appOutput').boundingBox()
    if (width === 390) expect(b.y).toBeGreaterThanOrEqual(a.y + a.height)
    else expect(b.x).toBeGreaterThanOrEqual(a.x + a.width)
    await button(page, 'Use example').click()
    await expect(page.locator('.appInputs img')).toBeVisible()
    await button(page, 'Run app').click()
    await expect(page.locator('.appOutput canvas')).toBeVisible()
    const incoming = page.waitForEvent('download')
    await button(page, 'Download PNG').click()
    const bytes = await readFile(await (await incoming).path())
    expect(bytes.readUInt32BE(16)).toBe(1024)
    expect(bytes.readUInt32BE(20)).toBe(1024)
    const data = await page
      .locator('.appOutput canvas')
      .evaluate((c) => c.toDataURL().split(',')[1])
    expect(bytes.equals(Buffer.from(data, 'base64'))).toBe(true)
    await page.getByRole('link', { name: 'Browse apps' }).click()
    await expect(page).toHaveURL(/#nodes\?tab=apps$/)
  })
}
