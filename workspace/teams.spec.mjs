import { test, expect } from '@playwright/test'
import { Hono } from 'hono'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { installTeams } from './teams.mjs'

// Serve real team routes from an isolated database. Neither an existing team
// nor the operator's private studio account is touched by this check.
test('owner invites a person, updates access on a phone and revokes the active session', async ({ browser, page, baseURL }) => {
  const db = new DatabaseSync(':memory:')
  const app = new Hono()
  const api = new Hono()
  installTeams(api, db)
  app.onError((error, c) => c.json({ error: error.message }, error.status || 500))
  app.route('/api', api)
  const phone = await browser.newContext({ viewport: { width: 390, height: 844 } })
  const other = await phone.newPage()
  try {
    for (const browserPage of [page, other]) {
      await browserPage.route('**/api/teams/**', async route => {
        const req = route.request()
        const res = await app.request(req.url(), {
          method: req.method(), headers: await req.allHeaders(), body: req.postData() || undefined,
        })
        await route.fulfill({
          status: res.status, headers: Object.fromEntries(res.headers), body: await res.text(),
        })
      })
    }
    const owner = page.locator('.teamManager')
    const member = other.locator('.teamManager')
    await page.goto(new URL('#workspace?tab=teams', baseURL).href)
    await owner.getByLabel('Your name').fill('Instructor')
    await owner.getByLabel('Workspace name').fill('Ceramic studio')
    await owner.getByLabel('Email').fill('owner@example.org')
    await owner.getByLabel('Password').fill(randomUUID())
    await owner.getByRole('button', { name: 'Create workspace' }).click()
    await owner.getByLabel('Email to invite').fill('apprentice@example.org')
    await owner.getByRole('button', { name: 'Create invite link' }).click()
    const invitation = await owner.getByLabel('Private invitation').inputValue()
    await other.goto(invitation)
    await expect(member).toContainText('Join Ceramic studio')
    await expect(member.getByLabel('Email')).toHaveValue('apprentice@example.org')
    await member.getByLabel('Your name').fill('Apprentice')
    await member.getByLabel('Password').fill(randomUUID())
    await member.getByRole('button', { name: 'Create account and join' }).click()
    await expect(member).toContainText('Members · 2')
    expect(await other.evaluate(() => location.hash)).not.toContain('invite=')
    expect(await member.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    await page.reload()
    const change = page.waitForResponse(res => res.url().endsWith('/api/teams/member'))
    await owner.getByLabel('Role for Apprentice').selectOption('admin')
    expect((await change).ok()).toBe(true)
    await expect(owner.getByLabel('Role for Apprentice')).toHaveValue('admin')
    await other.reload()
    await expect(member.getByLabel('Email to invite')).toBeVisible()
    page.once('dialog', dialog => dialog.accept())
    await owner.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(owner).toContainText('Members · 1')
    await other.reload()
    await expect(member.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  } finally {
    await phone.close()
    db.close()
  }
})
