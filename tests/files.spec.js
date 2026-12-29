import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
const fileRows = (page) => page.locator('#filesList article')
const accept = (page, text) => page.once('dialog', (dialog) => dialog.accept(text))
const download = async (page, selector) => {
  const pending = page.waitForEvent('download')
  await page.locator(selector).click()
  return unzipSync(await readFile(await (await pending).path()))
}
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', (route) =>
    route.request().url().startsWith(baseURL) ? route.continue() : route.abort(),
  )
  await page.goto('./#files')
  await expect(page.locator('#uploadFile')).toBeEnabled()
})
for (const width of [1440, 390]) {
  test(
    'nested folders, command preview, tags and reversible Trash at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      accept(page, 'Studio/Print')
      await page.locator('#newFolder').click()
      await expect(page.locator('#breadcrumbs')).toHaveText('All / Studio / Print')
      await page.locator('#saveCanvas').click()
      await expect(fileRows(page)).toHaveCount(1)
      await page.locator('#breadcrumbs button').nth(1).click()
      await expect(page.locator('#folders')).toContainText('Print')
      await page.locator('#folders button').click()
      await page.getByLabel('List view').click()
      await page.reload()
      await expect(page.locator('#filesList')).toHaveAttribute('data-layout', 'list')
      await page.keyboard.press('Control+k')
      await page.locator('#query').fill('Canvas')
      await page.locator('#matches [data-file]').click()
      const viewer = page.locator('.filePreview')
      await expect(viewer.locator('img')).toBeVisible()
      accept(page, 'Spring artwork')
      await viewer.getByText('Rename').click()
      await expect(viewer.locator('b')).toHaveText('Spring artwork')
      accept(page, 'blue, white, blue')
      await viewer.getByText('Tags').click()
      await expect(viewer.locator('small')).toContainText('blue, white')
      await viewer.getByLabel('Close preview').click()
      await page.locator('#fileSearch').fill('white')
      await expect(fileRows(page)).toHaveCount(1)
      await page.locator('#fileSearch').fill('violet')
      await expect(fileRows(page)).toHaveCount(0)
      await page.locator('#fileSearch').clear()
      await page.getByLabel('Select Spring artwork').check()
      accept(page)
      await page.locator('#trashFiles').click()
      await expect(fileRows(page)).toHaveCount(0)
      await page.reload()
      await expect(fileRows(page)).toHaveCount(0)
      await page.locator('[data-mode=trash]').click()
      await expect(fileRows(page)).toHaveCount(1)
      await fileRows(page).getByText('Restore').click()
      await expect(fileRows(page)).toHaveCount(0)
      await page.locator('[data-mode=all]').click()
      await expect(fileRows(page)).toHaveCount(1)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
    },
  )
}
test('managed imports recover from reload, selection ZIP includes metadata and sharing omits settings', async ({
  page,
}) => {
  const picture = await page.evaluate(() => document.createElement('canvas').toDataURL())
  await page.evaluate(() => {
    Object.defineProperty(FileReader.prototype, 'readAsDataURL', {
      value: () => {
        window.startedReading = true
      },
    })
  })
  await page.locator('#filePicker').setInputFiles([
    { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('A little yellow flower') },
    {
      name: 'reference.png',
      mimeType: 'image/png',
      buffer: Buffer.from(picture.split(',')[1], 'base64'),
    },
  ])
  await page.waitForFunction(() => window.startedReading)
  await expect(fileRows(page)).toHaveCount(1)
  await page.reload()
  await expect(page.locator('#resumeImport')).toHaveText('Resume')
  await page.locator('#resumeImport').click()
  await expect(fileRows(page)).toHaveCount(2)
  await expect(page.locator('#importProgress')).toBeHidden()
  await page.reload()
  await expect(fileRows(page)).toHaveCount(2)
  await page.getByLabel('Select notes.txt').check()
  const exported = await download(page, '#exportFiles')
  const manifest = JSON.parse(strFromU8(exported['index.json']))
  expect(manifest).toHaveLength(1)
  expect(manifest[0].title).toBe('notes.txt')
  expect(strFromU8(exported[manifest[0].filename])).toBe('A little yellow flower')
  await page.evaluate(() => Object.defineProperty(navigator, 'canShare', { value: undefined }))
  const zipped = await download(page, '#shareFiles')
  expect(Object.keys(zipped)).toEqual([manifest[0].filename])
  await page.locator('#selectPage').click()
  await expect(page.locator('#selectedCount')).toHaveText('2 selected')
  await page.locator('#moreFilters').click()
  await page.locator('#typeFilter').selectOption('text')
  await expect(fileRows(page)).toHaveCount(1)
  await page.locator('#clearFilters').click()
  await expect(fileRows(page)).toHaveCount(2)
})
test('drag into folder, preview a missing attachment, reconnect and erase only after confirmation', async ({
  page,
}) => {
  await page.locator('#filePicker').setInputFiles({
    name: 'story.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from('# A scene'),
  })
  await expect(fileRows(page)).toHaveCount(1)
  accept(page, 'Manual')
  await page.locator('#newFolder').click()
  await page.locator('#breadcrumbs button').first().click()
  await fileRows(page).first().dragTo(page.locator('#folders button'))
  await expect(page.locator('#folders')).toContainText('1 item')
  await page.evaluate(async () => {
    const db = await new Promise((resolve) => {
      const req = indexedDB.open('openkrea-library')
      req.onsuccess = () => resolve(req.result)
    })
    await new Promise((resolve) => {
      const t = db.transaction('items', 'readwrite')
      const store = t.objectStore('items')
      const req = store.get('data')
      req.onsuccess = () => store.delete(req.result[0].blobKey)
      t.oncomplete = resolve
    })
    db.close()
  })
  await page.getByLabel('Preview story.md').click()
  await expect(page.locator('.filePreview')).toContainText('file is missing')
  const choose = page.waitForEvent('filechooser')
  await page.getByText('Reconnect file').click()
  await (
    await choose
  ).setFiles({ name: 'story.md', mimeType: 'text/markdown', buffer: Buffer.from('# Restored') })
  await expect(page.locator('.filePreview')).toContainText('Download this file')
  await page.getByLabel('Close preview').click()
  await page.getByLabel('Select story.md').check()
  accept(page)
  await page.locator('#trashFiles').click()
  await page.locator('[data-mode=trash]').click()
  await page.getByLabel('Select story.md').check()
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.locator('#purgeFiles').click()
  await expect(fileRows(page)).toHaveCount(1)
  accept(page)
  await page.locator('#purgeFiles').click()
  await expect(fileRows(page)).toHaveCount(0)
  await page.reload()
  await page.locator('[data-mode=trash]').click()
  await expect(fileRows(page)).toHaveCount(0)
})

test('saved video clips can be moved to Trash and restored across reload', async ({ page }) => {
  await page.evaluate(async () => {
    const db = await new Promise((resolve) => {
      const req = indexedDB.open('openkrea-library')
      req.onsuccess = () => resolve(req.result)
    })
    await new Promise((resolve) => {
      const t = db.transaction('items', 'readwrite')
      t.objectStore('items').put(
        [{ id: 'sample', name: 'Shelf sample', blob: new Blob(['video'], { type: 'video/webm' }) }],
        'video-library-v1',
      )
      t.oncomplete = resolve
    })
    db.close()
  })
  await page.reload()
  const shelf = page.locator('.clipShelf')
  accept(page)
  await shelf.getByText('Delete', { exact: true }).click()
  await expect(shelf).toBeHidden()
  await page.reload()
  await expect(shelf).toBeHidden()
  await page.locator('[data-mode=trash]').click()
  await shelf.getByText('Restore').click()
  await expect(shelf).toBeHidden()
  await page.locator('[data-mode=all]').click()
  await expect(shelf.getByText('Edit', { exact: true })).toBeVisible()
})
