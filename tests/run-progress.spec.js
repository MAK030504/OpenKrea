import { test, expect } from '@playwright/test'

const button = (page, name) => page.getByRole('button', { name, exact: true })
const origin = 'http://127.0.0.1:43084'
const model = 'Z-Image Turbo'
async function localStudio(page, respond) {
  const calls = []
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 64
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#8a6b40'
    ctx.fillRect(0, 0, 64, 64)
    return canvas.toDataURL()
  })
  const success = (route) => route.fulfill({ json: { image: png } })
  await page.addInitScript((origin) => {
    window.__OPEN_STUDIO__ = { origin, token: 'test' }
  }, origin)
  await page.route(origin + '/**', (route) => {
    if (route.request().url().endsWith('/status'))
      return route.fulfill({
        json: {
          comfy: true,
          gpu: 'Test',
          models: [model],
          memoryGB: 24,
          unified: true,
          providers: ['comfyui'],
          recommendation: { id: 'z-image', name: model, installed: true, license: 'Apache-2.0' },
        },
      })
    expect(route.request().url()).toBe(origin + '/generate')
    calls.push(route.request().postDataJSON())
    return respond(calls.length, route, success)
  })
  await page.goto('./#nodes?tab=templates')
  await expect(page.locator('#engine span')).toHaveText(model)
  await page.locator('.nodeTiles button').filter({ hasText: 'Botanical variations' }).click()
  await expect(page.locator('.graphDesk [role=status]')).toContainText('Run graph')
  expect(calls).toEqual([])
  return calls
}

test('local template survives reopen, displays per-step failure and retries only the failed request', async ({
  page,
}) => {
  const calls = await localStudio(page, (i, route, success) =>
    i === 2 ? route.fulfill({ status: 409, json: { error: 'Please try again.' } }) : success(route),
  )
  await page.getByLabel('Project name').fill('Garden study')
  await button(page, 'Save graph').click()
  await expect(page.locator('#toast')).toContainText('Graph saved')
  await page.goto('./#nodes')
  await page.reload()
  await expect(page.locator('#engine span')).toHaveText(model)
  await page.locator('.nodeTiles button').filter({ hasText: 'Garden study' }).click()
  expect(calls).toHaveLength(0)
  await button(page, 'Run graph').click()
  const progress = page.locator('.runProgress')
  await expect(progress.locator('summary')).toHaveText('Failed · 2 of 4')
  await progress.locator('summary').click()
  await expect(progress.locator('li span')).toHaveText(['Done', 'Done', 'Failed', 'Skipped'])
  await expect(page.locator('.graph-redraw')).toHaveAttribute('data-step', 'Failed')
  await button(page, 'Retry failed step').click()
  await expect(progress.locator('summary')).toHaveText('Done · 4 of 4')
  await expect(progress.locator('li span')).toHaveText(['Reused', 'Reused', 'Done', 'Done'])
  expect(calls.map((job) => job.seed)).toEqual([72, 82, 82])
  expect(calls[1]).toEqual(calls[2])
  expect(calls[1].image).toMatch(/^data:image\/png/)
  await progress.locator('summary').click()
  await button(page, 'Save image').click()
  await expect(page.locator('#filesList article')).toHaveCount(1)
})

for (const app of [false, true])
  test(
    'stop a running local ' + (app ? 'app' : 'graph') + ' and resume from cached steps',
    async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      let unblock
      const hold = new Promise((resolve) => {
        unblock = resolve
      })
      const calls = await localStudio(page, async (i, route, success) => {
        if (i === 2) await hold
        await success(route)
      })
      if (app) await button(page, 'Save as app').click()
      await button(page, app ? 'Run app' : 'Run graph').click()
      const progress = page.locator('.runProgress')
      try {
        await expect(progress.locator('summary')).toHaveText('Step 3 of 4')
        await expect.poll(() => calls.length).toBe(2)
        await button(page, 'Stop').click()
        await expect(progress.locator('summary')).toHaveText('Stopped · 2 of 4')
      } finally {
        unblock()
      }
      await button(page, 'Resume').click()
      await expect(progress.locator('summary')).toHaveText('Done · 4 of 4')
      expect(calls.map((job) => job.seed)).toEqual([72, 82, 82])
      if (app) await expect(page.locator('.appOutput canvas')).toBeVisible()
    },
  )

test('a failed local branch leaves independent work complete and cached in the app', async ({
  page,
}) => {
  const calls = await localStudio(page, (i, route, success) =>
    i === 1 || i === 5
      ? route.fulfill({ status: 409, json: { error: 'The model failed.' } })
      : success(route),
  )
  await page.goto('./#apps')
  const entries = [0, 1].flatMap((i) => [
    {
      type: 'generate',
      id: 1 + i * 2,
      parents: [],
      x: 0,
      y: i * 400,
      seed: 1 + i,
      value: 'Sample ' + i,
    },
    { type: 'output', id: 2 + i * 2, parents: [[1 + i * 2]], x: 300, y: i * 400 },
  ])
  await page.locator('.appLibrary [type=file]').setInputFiles({
    name: 'branches.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ format: 'openkrea-app/1', name: 'Branches', entries })),
  })
  await button(page, 'Run app').click()
  const progress = page.locator('.runProgress')
  await expect(progress.locator('summary')).toHaveText('Failed · 2 of 4')
  await progress.locator('summary').click()
  await expect(progress.locator('li span')).toHaveText(['Failed', 'Skipped', 'Done', 'Done'])
  await expect(page.locator('.appOutput canvas')).toHaveCount(1)
  await expect(page.locator('.appOutput canvas')).toHaveAttribute('aria-label', 'Output #4')
  await expect(page.locator('.appOutput')).toContainText('The model failed.')
  await button(page, 'Save to Files').click()
  await expect(page.locator('#toast')).toContainText('Saved in Files')
  await button(page, 'Retry failed step').click()
  await expect(progress.locator('li span')).toHaveText(['Done', 'Done', 'Reused', 'Reused'])
  expect(calls.map((job) => job.seed)).toEqual([1, 2, 1])
  await expect(page.locator('.appOutput canvas')).toHaveCount(2)
  await page.locator('.appInputs textarea').last().fill('Changed branch')
  await button(page, 'Run app').click()
  await expect(progress.locator('li span')).toHaveText(['Reused', 'Reused', 'Done', 'Done'])
  expect(calls.map((job) => job.seed)).toEqual([1, 2, 1, 2])
  await expect(progress.locator('.runHistory li')).toHaveCount(3)
  for (let run = 0; run < 5; run++) await button(page, 'Run app').click()
  await expect(progress.locator('.runHistory li')).toHaveCount(6)
  expect(calls.map((job) => job.seed)).toEqual([1, 2, 1, 2])
  await page.locator('.appInputs textarea').last().fill('A second change')
  await button(page, 'Run app').click()
  await expect(progress.locator('li span')).toHaveText(['Reused', 'Reused', 'Failed', 'Skipped'])
  await expect(page.locator('.appOutput canvas')).toHaveCount(1)
  await expect(page.locator('.appOutput canvas')).toHaveAttribute('aria-label', 'Output #2')
})
