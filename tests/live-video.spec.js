import { test, expect } from '@playwright/test'

for (const width of [390, 1440]) {
  test('Live video opens setup without sending media or paying at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const calls = []
    await page.route('**/*', (route) => {
      if (route.request().method() === 'POST') calls.push(route.request().url())
      return route.continue()
    })
    await page.goto('./#realtime')
    await page.locator('#liveVideo').click()
    const modal = page.getByRole('dialog', { name: 'Live video' })
    await expect(modal).toContainText('Use your own Odyssey key')
    await expect(modal.locator('[data-start]')).toBeHidden()
    await expect(modal.locator('[data-setup]')).toBeVisible()
    expect(await modal.evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0)
    await modal.locator('[data-pair]').click()
    await expect(page.locator('#settings')).toBeVisible()
    expect(calls).toEqual([])
  })
}

test('Live video requires explicit approval for the current inputs and fails closed', async ({ page }) => {
  const calls = []
  await page.addInitScript(() => {
    window.__OPEN_STUDIO__ = { token: 'test-session', origin: 'http://127.0.0.1:48679' }
  })
  await page.route('http://127.0.0.1:48679/**', async (route) => {
    const r = route.request()
    if (r.url().endsWith('/status'))
      return route.fulfill({ json: { providers: [], models: [], gpu: 'CPU', comfy: false } })
    expect(r.url()).toMatch(/live-video$/)
    const input = r.postDataJSON()
    calls.push(input)
    return route.fulfill(input.action === 'inspect'
      ? { json: { configured: true } }
      : { status: 400, json: { error: 'Account unavailable' } })
  })
  await page.goto('./#realtime')
  await page.locator('#liveVideo').click()
  const modal = page.getByRole('dialog', { name: 'Live video' })
  await modal.locator('[data-source]').selectOption('draw')
  await expect(modal.locator('img')).toBeVisible()
  await modal.locator('[data-start]').click()
  expect(calls).toEqual([{ action: 'inspect' }])
  await modal.getByRole('checkbox').check()
  await modal.locator('textarea').fill('A sunflower')
  await expect(modal.getByRole('checkbox')).not.toBeChecked()
  await modal.getByRole('checkbox').check()
  await modal.locator('[data-start]').click()
  await expect(modal.locator('[role=status]')).toContainText('Check your Odyssey account')
  await expect(modal.getByRole('checkbox')).not.toBeChecked()
  await expect(modal.locator('[data-download]')).toBeHidden()
  expect(calls).toEqual([{ action: 'inspect' }, { action: 'connect', approved: true }])
})
