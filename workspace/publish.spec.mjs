import { test, expect } from '@playwright/test'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { Hono } from 'hono'
import { installPublish } from './publish.mjs'
import { installBilling } from './billing.mjs'

// Route browser requests to an ephemeral Hono app. The second browser has
// no workspace session, even if the first browser has just visited the form.
test('host a release privately, share an embed, process a photo and revoke the link', async ({ page, browser, baseURL }) => {
  const db = new DatabaseSync(':memory:')
  const guest = await browser.newContext({ viewport: { width: 390, height: 844 } })
  try {
    const app = new Hono()
    const api = new Hono()
    const me = { userId: 'owner', workspace: 'studio', name: 'Editor', role: 'owner' }
    db.exec(`CREATE TABLE workspaces(id TEXT, archived INTEGER);
      CREATE TABLE members(userId TEXT, workspace TEXT, role TEXT);
      INSERT INTO workspaces VALUES ('studio',0);
      INSERT INTO members VALUES ('owner','studio','owner');`)
    const auth = { session: c => c.req.header('test-actor') === 'owner' ? me : null }
    api.get('/teams/me', c => c.json(me))
    auth.billing = installBilling(api, db, auth)
    installPublish(api, db, auth)
    app.onError((error, c) => c.json({ error: error.message }, error.status || 500))
    app.route('/api', api)
    for (const [context, actor] of [[page.context(), 'owner'], [guest, 'guest']]) {
      await context.route('**/api/**', async route => {
        const req = route.request()
        const res = await app.request(req.url(), {
          method: req.method(), body: req.postData() || undefined,
          headers: { ...(await req.allHeaders()), 'test-actor': actor },
        })
        await route.fulfill({ status: res.status, headers: Object.fromEntries(res.headers), body: await res.text() })
      })
    }
    await page.goto(new URL('#workspace?tab=publish', baseURL).href)
    await page.getByRole('button', { name: 'Host privately' }).click()
    const owner = page.locator('.publishedList article').first()
    await expect(owner.getByRole('combobox')).toHaveValue('private')
    const visitor = await guest.newPage()
    await visitor.goto(await owner.getByRole('link', { name: 'Open form' }).getAttribute('href'))
    await expect(visitor.getByRole('status')).toContainText('private')
    await owner.getByRole('combobox').selectOption('link')
    await owner.getByRole('button', { name: 'Create link' }).click()
    const code = await owner.getByLabel('Embed code').inputValue()
    await visitor.goto('about:blank')
    await visitor.setContent(code)
    const frame = visitor.frameLocator('iframe')
    await frame.locator('input[type=file]').setInputFiles(fileURLToPath(new URL('../docs/runs/image/output.png', import.meta.url)))
    await frame.getByRole('button', { name: 'Run app' }).click()
    await expect(frame.getByRole('link', { name: 'Download PNG' })).toHaveAttribute('href', /^data:image\/png;base64,/)
    expect(await frame.locator('body').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    expect(db.prepare('SELECT outcome FROM usage_receipts').get().outcome).toBe('completed')
    await owner.getByRole('combobox').selectOption('private')
    page.once('dialog', dialog => dialog.accept())
    await owner.getByRole('button', { name: 'Update access' }).click()
    await expect(owner.getByRole('button', { name: 'Update access' })).toBeDisabled()
    await frame.getByRole('button', { name: 'Run app' }).click()
    await expect(frame.getByRole('status')).toContainText('private')
  } finally {
    await guest.close()
    db.close()
  }
})
