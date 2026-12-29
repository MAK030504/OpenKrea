import { test, expect } from '@playwright/test'
import { createRequire } from 'node:module'

// Exercise the real workspace routes in memory. A training result is supplied
// in IndexedDB so this test never submits a paid generation or uploads media.
for (const width of [390, 1440]) test('share one style version at ' + width + 'px', async ({ page }) => {
  const { DatabaseSync } = await import('node:sqlite')
  const { installStyles } = await import('../workspace/styles.mjs')
  const { Hono } = createRequire(new URL('../workspace/package.json', import.meta.url))('hono')
  const db = new DatabaseSync(':memory:')
  try {
    const app = new Hono().basePath('/api')
    const artist = { userId: 'maker', workspace: 'studio', name: 'Artist', role: 'owner' }
    const member = { userId: 'viewer', workspace: 'studio', name: 'Writer', role: 'member' }
    let me = artist
    db.exec(`CREATE TABLE workspaces(id TEXT, archived INTEGER);
      CREATE TABLE members(userId TEXT, workspace TEXT);
      INSERT INTO workspaces VALUES('studio',0);
      INSERT INTO members VALUES('maker','studio'),('viewer','studio');`)
    app.get('/teams/me', c => c.json(me))
    installStyles(app, db, { session: () => me })
    app.onError((error, c) => c.json({ error: error.message }, error.status || 500))
    await page.route('**/api/**', async route => {
      const req = route.request()
      const res = await app.request(req.url(), {
        method: req.method(), headers: await req.allHeaders(), body: req.postData() || undefined,
      })
      await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() })
    })

    await page.setViewportSize({ width, height: 844 })
    await page.goto('/#workspace?tab=styles')
    const shelf = page.locator('.styleShelf')
    const button = name => shelf.getByRole('button', { name, exact: true })
    const cards = shelf.locator('article')
    await expect(shelf).toContainText('Add a completed training result')
    const weights = 'https://fal.media/ink.safetensors'
    await page.evaluate(url => new Promise((resolve, reject) => {
      const request = indexedDB.open('openkrea-library')
      request.onerror = () => reject(request.error)
      request.onsuccess = () => {
        const local = request.result
        const tx = local.transaction('items', 'readwrite')
        tx.oncomplete = () => { local.close(); resolve() }
        tx.onabort = () => reject(tx.error)
        tx.objectStore('items').put([{ title: 'Blue ink', kind: 'train', url, trigger: 'INK_BLUE' }], 'jobs-train')
      }
    }), weights)
    await page.reload()
    await button('Add a style').click()
    await expect(shelf.getByLabel('Style name')).toHaveValue('Blue ink')
    await shelf.getByRole('checkbox').check()
    await button('Save privately').click()
    await expect(cards).toContainText('Private · Version 1')
    const code = await cards.locator('code').innerText()
    page.once('dialog', dialog => dialog.accept())
    await button('Share with team').click()
    await expect(cards).toContainText('Workspace · Version 1')
    await button('Add version').click()
    await shelf.getByLabel('Training result').selectOption('')
    await shelf.getByLabel('FLUX weights link').fill('https://fal.media/new-ink.safetensors')
    await shelf.getByRole('checkbox').check()
    await button('Save privately').click()
    await expect(cards).toHaveCount(2)
    await expect(cards.first()).toContainText('Private · Version 2')
    expect(await page.locator('body').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)

    me = member
    await page.reload()
    await expect(cards).toHaveCount(1)
    await expect(button('Add version')).toHaveCount(0)
    await shelf.getByLabel('Style code').fill(code.toLowerCase())
    await button('Find by code').click()
    await expect(shelf.getByLabel('Search styles')).toHaveValue(code)
    await button('Use style').click()
    await expect(page.locator('.mediaStudio input[name=path]')).toHaveValue(weights)
    await expect(page.locator('.mediaStudio textarea')).toHaveValue('INK_BLUE ')
    me = artist
    await page.goto('/#workspace?tab=styles&code=' + code)
    await expect(cards).toHaveCount(1)
    await button('Make private').click()
    await expect(cards).toContainText('Private · Version 1')
    me = member
    await page.reload()
    await expect(shelf).toContainText('Code unavailable')
    await expect(cards).toHaveCount(0)
  } finally {
    db.close()
  }
})
