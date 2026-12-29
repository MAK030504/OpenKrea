import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const origin = 'https://gallery.invalid'
const author = { id: 'studioartist001', handle: 'ivy', bio: 'Woodland studies' }
const viewer = { id: 'studioviewer001', handle: 'lea' }
const board = {
  id: 'board0000000001', collectionName: 'studio_posts', title: 'Wetlands', featured: true,
  category: 'board', owner: author.id, expand: { owner: author }, pictures: ['forest.jpg', 'water.jpg'],
}
async function gallery(page) {
  const requests = []
  let granted
  const image = await readFile('public/photos/1470770841072-f978cf4d019e.jpg')
  await page.route(origin + '/**', async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    const method = req.method()
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, accept-language, x-csrf-token',
      'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS' }
    if (method === 'OPTIONS') return route.fulfill({ headers, status: 204 })
    requests.push({ path, method, body: req.postDataBuffer() })
    const respond = (json) => route.fulfill({ headers, json })
    const list = (items) => respond({ items, page: 1, totalPages: 1, totalItems: items.length })
    if (path.endsWith('/auth-with-password')) {
      // Synthetic session for this in-browser transport only.
      const expiry = Buffer.from(JSON.stringify({ exp: Math.ceil(Date.now() / 1000) + 300 })).toString('base64url')
      return respond({ record: author, token: 'test.' + expiry + '.local' })
    }
    if (path.includes('/files/')) return route.fulfill({ headers, body: image, contentType: 'image/jpeg' })
    if (path.endsWith('/studio_members/records')) return list([viewer])
    if (path.endsWith('/studio_posts/records')) {
      if (method === 'POST') return respond(board)
      return list([board])
    }
    if (path.includes('/studio_grants/records')) {
      if (method === 'POST') {
        granted = { id: 'file00000000001', owner: author.id, viewer: viewer.id, title: 'Artwork.png',
          expand: { owner: author, viewer } }
        return respond(granted)
      }
      if (method === 'DELETE') {
        granted = null
        return route.fulfill({ headers, status: 204 })
      }
      return list(granted ? [granted] : [])
    }
    return route.abort()
  })
  return requests
}
async function connect(page) {
  await page.locator('#galleryOrigin').fill(origin)
  await page.getByRole('button', { name: 'Connect gallery' }).click()
  await expect(page.locator('#communityResults')).toContainText('Wetlands')
}
async function signIn(page) {
  await page.getByLabel('Gallery email').fill('ivy@example.invalid')
  await page.getByLabel('Gallery password').fill('in-page-test')
  await page.locator('#signIn').click()
  await expect(page.locator('#galleryUser')).toHaveText('@ivy')
}

for (const width of [390, 1440])
  test('community profile, featured post, editable board copy and local history ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 })
    const calls = await gallery(page)
    await page.goto('./#home')
    await page.locator('.homeSearch [href="#feed"]').click()
    await connect(page)
    await page.getByRole('button', { name: '@ivy' }).click()
    await expect(page.locator('#galleryArtist')).toContainText('Woodland studies')
    await page.getByRole('button', { name: 'Copy board' }).click()
    await expect(page.locator('#boardName')).toHaveValue('Wetlands')
    await expect(page.locator('.boardGrid article')).toHaveCount(2)
    await page.locator('.boardGrid article').first().getByText('Remove').click()
    await expect(page.locator('.boardGrid article')).toHaveCount(1)
    await expect(page.locator('#boardStorage')).toContainText('Saved')
    await page.reload()
    await page.locator('#undoBoard').click()
    await expect(page.locator('.boardGrid article')).toHaveCount(2)
    await page.locator('#redoBoard').click()
    await expect(page.locator('.boardGrid article')).toHaveCount(1)
    await expect(page.locator('#boardStorage')).toContainText('Saved')
    expect(calls.filter((r) => r.method !== 'GET')).toHaveLength(0)
    await page.locator('#postBoard').click()
    await signIn(page)
    await page.getByLabel('Public title').fill('Public study')
    page.once('dialog', (dialog) => dialog.accept())
    await page.getByRole('button', { name: 'Publish to gallery' }).click()
    await expect(page).toHaveURL(/#feed$/)
    const post = calls.find((r) => r.method === 'POST' && r.path.includes('studio_posts'))
    expect(post.body.toString('latin1')).toContain('Public study')
    expect(post.body.toString('latin1')).not.toMatch(/Wetlands|generationContext|password|data:image/)
    expect(await page.locator('#desk').evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(1)
  })

test('review private upload, revoke via server and clear membership on reload', async ({ page }) => {
  const calls = await gallery(page)
  await page.goto('./#files')
  await page.locator('#saveCanvas').click()
  await page.getByRole('button', { name: 'Preview Canvas' }).click()
  await page.getByText('Share privately online').click()
  await connect(page)
  await signIn(page)
  await page.getByPlaceholder('Recipient’s public name').fill('lea')
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.getByText('Review private share').click()
  await expect(page.locator('#communityStatus')).toHaveText('Nothing shared.')
  expect(calls.some((r) => r.method === 'POST' && r.path.includes('studio_grants'))).toBe(false)
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByText('Review private share').click()
  await expect(page.locator('#communityResults')).toContainText('To @lea')
  const upload = calls.find((r) => r.method === 'POST' && r.path.includes('studio_grants'))
  expect(upload.body.toString('latin1')).toContain(viewer.id)
  expect(upload.body.toString('latin1')).not.toContain('generationContext')
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Revoke access' }).click()
  await expect(page.locator('#communityResults article')).toHaveCount(0)
  expect(calls.some((r) => r.method === 'DELETE' && r.path.endsWith('/file00000000001'))).toBe(true)
  await page.reload()
  await expect(page.locator('#galleryAccount')).toBeVisible()
  await expect(page.locator('#galleryProfile')).toBeHidden()
})

test('local CLIP ranks content with no public gallery upload', async ({ page }) => {
  test.skip(!process.env.OPENKREA_CLIP, 'Opt-in browser model check')
  test.setTimeout(360_000)
  const outbound = []
  page.on('request', (r) => { if (r.method() === 'POST') outbound.push(r.url()) })
  await page.goto('./#moodboards')
  await page.locator('#startBoard').click()
  await page.locator('#gallerySearch').fill('red athletic shoe')
  page.once('dialog', (dialog) => dialog.accept())
  await page.locator('#semanticWords').click()
  await expect(page.locator('#boardStatus')).toContainText('Best matches', { timeout: 350_000 })
  await expect(page.locator('.boardGrid article strong').first()).toHaveText('Red sneaker')
  expect(outbound).toEqual([])
})

test('asset source links use stable IDs and keep applied styles separate from related styles', async ({ page }) => {
  await page.goto('./#files')
  await page.locator('#saveCanvas').click()
  await expect(page.locator('#filesList article')).toHaveCount(1)
  await page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('openkrea-library')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const canvas = document.createElement('canvas')
    const src = canvas.toDataURL()
    const source = { id: 'scan1', title: 'Original scan', src, kind: 'upload' }
    const duplicate = { ...source, id: 'scan2', title: 'Copy of scan' }
    const art = {
      id: 'image', src, title: 'Illustration', kind: 'image',
      generationContext: { refs: [{ id: duplicate.id }, { id: source.id }] },
      provenance: { styleJob: 'blue', requestId: 'generation01', model: 'FLUX', styleStrength: 0.4 },
    }
    const tx = db.transaction('items', 'readwrite')
    tx.objectStore('items').put([source, duplicate, art], 'data')
    tx.objectStore('items').put([
      { trigger: 'AQUA', requestId: 'blue', url: 'https://example.invalid/blue' },
      { trigger: 'INK', requestId: 'black', url: 'https://example.invalid/black' },
    ], 'jobs-train')
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  })
  await page.reload()
  const open = async () => {
    await page.getByRole('button', { name: 'Preview Illustration' }).click()
    await page.locator('.assetSource summary').click()
  }
  await open()
  await expect(page.locator('.assetSource')).toContainText('Reference 1 · Copy of scan')
  await expect(page.locator('.assetSource')).toContainText('Reference 2 · Original scan')
  await page.locator('.assetSource select').selectOption('black')
  await expect(page.locator('.assetSource')).toContainText('Open related style · INK')
  await page.reload()
  await open()
  await expect(page.locator('.assetSource select')).toHaveValue('black')
  await expect(page.locator('.assetSource')).toContainText('Reuse trained style · AQUA')
  await page.getByRole('button', { name: 'Reference 1 · Copy of scan' }).click()
  await expect(page.locator('.filePreview b')).toHaveText('Copy of scan')
})
