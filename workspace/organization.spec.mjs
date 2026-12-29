import { test, expect } from '@playwright/test'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { workspaceApp } from './server.mjs'

// The API is in-memory and handles the same requests as the deployed workspace.
// No real provider, DNS record, login or invoice is touched.
test('change budget, restrict a tool and restore an archived workspace on a phone', async ({ page, baseURL }) => {
  const db = new DatabaseSync(':memory:')
  const app = workspaceApp(db, new URL(baseURL).origin)
  try {
    await page.route('**/api/**', async route => {
      const req = route.request()
      const response = await app.request(req.url(), {
        method: req.method(), headers: await req.allHeaders(), body: req.postData() || undefined,
      })
      await route.fulfill({
        status: response.status, headers: Object.fromEntries(response.headers), body: await response.text(),
      })
    })
    await page.goto(new URL('#workspace?tab=teams', baseURL).href)
    const owner = page.locator('.teamManager')
    await owner.getByLabel('Your name').fill('Maker')
    await owner.getByLabel('Workspace name').fill('Sketchbook')
    await owner.getByLabel('Email').fill('maker@example.org')
    await owner.getByLabel('Password').fill(randomUUID())
    await owner.getByRole('button', { name: 'Create workspace' }).click()
    await page.getByRole('link', { name: 'Usage and costs' }).click()
    const spending = page.locator('.workspaceCosts')
    await spending.getByLabel('Limit in USD').fill('10.50')
    await spending.getByRole('button', { name: 'Update limit' }).click()
    await expect(spending).toContainText('$10.50')
    await spending.getByRole('button', { name: 'Check cost' }).click()
    await expect(spending.locator('output')).toContainText('$0.00')
    await page.setViewportSize({ width: 390, height: 844 })
    await page.getByRole('link', { name: 'Organization', exact: true }).click()
    const org = page.locator('.orgPanel')
    await org.getByLabel('Black and white conversion').uncheck()
    await expect(org).toContainText('conversion disabled')
    await org.getByLabel('Company domain').fill('studio.example')
    await org.getByRole('button', { name: 'Get verification record' }).click()
    await expect(org.getByLabel('Record name')).toHaveValue('_openkrea.studio.example')
    await expect(org.getByLabel('Value', { exact: true })).toHaveValue(/^openkrea=/)
    await expect(org).toContainText('HTTPS')
    expect(await org.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1)
    page.once('dialog', dialog => dialog.accept())
    await org.getByRole('button', { name: 'Archive workspace' }).click()
    await expect(page.getByRole('link', { name: 'Usage and costs' })).toHaveCount(0)
    await org.getByRole('button', { name: 'Restore workspace' }).click()
    await expect(org.getByLabel('Black and white conversion')).not.toBeChecked()
    await page.getByRole('link', { name: 'Usage and costs' }).click()
    await expect(spending.getByRole('button', { name: 'Check cost' })).toBeDisabled()
    await expect(spending.getByLabel('Limit in USD')).toHaveValue('10.5')
  } finally {
    db.close()
  }
})
