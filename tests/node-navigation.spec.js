import { test, expect } from '@playwright/test'

test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', (r) =>
    r.request().url().startsWith(baseURL) ? r.continue() : r.abort(),
  )
})
const button = (page, name) => page.getByRole('button', { name, exact: true })
const digest = async (locator) =>
  locator.evaluate((canvas) => {
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data
    let result = 0
    for (let i = 0; i < data.length; i += 197) result = (Math.imul(result, 31) + data[i]) >>> 0
    return result
  })

for (const width of [1440, 390]) {
  test(
    'New Workflow opens the previewed graph and both editors can return to Overview at ' +
      width +
      'px',
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      await page.goto('./#nodes')
      await expect(page.locator('.nodeDemo canvas')).toHaveCount(3)
      const output = await digest(page.locator('.nodeDemo canvas').last())
      expect(output).not.toBe(await digest(page.locator('.nodeDemo canvas').first()))
      await button(page, 'New Workflow').click()
      await expect(page).toHaveURL(/#graph$/)
      await expect(page.locator('.graphDesk [role=status]')).toContainText('Rendered 3')
      expect(await digest(page.locator('.graph-output canvas'))).toBe(output)
      if (width === 390) await page.locator('#collapse').click()
      await page.locator('#sidebar [data-tool=nodes]').click()
      await expect(page.locator('.nodeLanding')).toBeVisible()
      await button(page, 'Quick filters').click()
      await expect(page).toHaveURL(/#nodes\?tab=filters$/)
      await button(page, '+ Add filter').click()
      await button(page, 'Save workflow').click()
      await expect(page.locator('#toast')).toContainText('Workflow saved')
      await page.reload()
      await expect(page.locator('.chain select')).toHaveCount(3)
      await button(page, 'Reset filters').click()
      await expect(page.locator('.chain select')).toHaveCount(2)
      await page.locator('#overview').click()
      await expect(page).toHaveURL(/#nodes$/)
      await expect(button(page, 'New Workflow')).toBeVisible()
      await button(page, 'Quick filters').click()
      if (width === 390) await page.locator('#collapse').click()
      await page.locator('#sidebar [data-tool=nodes]').click()
      await expect(page.locator('.nodeLanding')).toBeVisible()
    },
  )
}

test('tab addresses survive reload and browser history, and examples open their own source photograph', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./#nodes?tab=templates')
  await expect(button(page, 'Templates')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.nodeTiles button')).toHaveCount(10)
  await expect(
    page.locator('.nodeTiles button').filter({ hasText: 'Botanical variations' }),
  ).toContainText('4 nodes')
  await page.getByLabel('Search templates').fill('comparison')
  await expect(page.locator('.nodeTiles button')).toHaveCount(1)
  await button(page, 'Examples').click()
  await expect(page).toHaveURL(/#nodes\?tab=examples$/)
  await page.reload()
  await expect(button(page, 'Examples')).toHaveAttribute('aria-pressed', 'true')
  const source = await digest(page.locator('.nodeDemo canvas').first())
  await expect(page.locator('.nodeTiles button')).toHaveCount(2)
  await page.locator('.nodeTiles button').first().click()
  await expect(page.locator('.graphDesk [role=status]')).toContainText('Rendered 3')
  await expect.poll(() => digest(page.locator('.graph-input canvas'))).not.toBe(source)
  await page.goBack()
  await expect(button(page, 'Examples')).toHaveAttribute('aria-pressed', 'true')
  await page.goBack()
  await expect(button(page, 'Templates')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.nodeTiles button')).toHaveCount(10)
  await button(page, 'Projects').click()
  await expect(page).toHaveURL(/#nodes\?tab=projects$/)
  await expect(button(page, 'Quick filters')).toBeVisible()
})

test('local project and app searches reopen the selected saved workflow', async ({ page }) => {
  await page.goto('./#nodes')
  await button(page, 'New Workflow').click()
  await page.getByLabel('Project name').fill('Night florals')
  await button(page, 'Save graph').click()
  await expect(page.locator('#toast')).toContainText('Graph saved')
  await button(page, 'Save as app').click()
  await expect(page).toHaveURL(/#apps$/)
  await page.locator('#sidebar [href="#nodes?tab=apps"]').click()
  await expect(page).toHaveURL(/#nodes\?tab=apps$/)
  await page.getByLabel('Search apps').fill('night')
  await page.locator('.nodeTiles button').filter({ hasText: 'Night florals' }).click()
  await expect(page.locator('.appLibrary option:checked')).toContainText('Night florals')
  await page.locator('#sidebar [data-tool=nodes]').click()
  await page.getByLabel('Search projects').fill('unrelated')
  await expect(page.locator('#projectTabs [role=status]')).toHaveText('No matches')
  await page.getByLabel('Search projects').fill('FLORALS')
  await page.locator('.nodeTiles button').click()
  await expect(page.getByLabel('Project name')).toHaveValue('Night florals')
})

test('agent templates update the local preview with the selected brief', async ({ page }) => {
  await page.goto('./#agent')
  const cover = page.locator('#conversation img')
  await expect(cover).toBeVisible()
  const original = await cover.getAttribute('src')
  await button(page, 'Marketing').click()
  await page.locator('.templateGrid button').first().click()
  await expect(cover).not.toHaveAttribute('src', original)
  await expect(page.locator('#brief')).not.toHaveValue('')
})
