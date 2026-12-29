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
    'Edit this graph opens the previewed graph and both editors can return to the workflow library at ' +
      width +
      'px',
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      await page.goto('./#nodes')
      await expect(page.locator('.nodeDemo canvas')).toHaveCount(3)
      const output = await digest(page.locator('.nodeDemo canvas').last())
      expect(output).not.toBe(await digest(page.locator('.nodeDemo canvas').first()))
      await button(page, 'Edit this graph').click()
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
      await expect(button(page, 'Edit this graph')).toBeVisible()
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
  await expect(button(page, 'Starters')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.nodeTiles button')).toHaveCount(11)
  await expect(
    page.locator('.nodeTiles button').filter({ hasText: 'Botanical variations' }),
  ).toContainText('4 nodes')
  await page.getByLabel('Find a starter').fill('comparison')
  await expect(page.locator('.nodeTiles button')).toHaveCount(1)
  await button(page, 'Demos').click()
  await expect(page).toHaveURL(/#nodes\?tab=examples$/)
  await page.reload()
  await expect(button(page, 'Demos')).toHaveAttribute('aria-pressed', 'true')
  const source = await digest(page.locator('.nodeDemo canvas').first())
  await expect(page.locator('.nodeTiles button')).toHaveCount(2)
  await page.locator('.nodeTiles button').first().click()
  await expect(page.locator('.graphDesk [role=status]')).toContainText('Rendered 3')
  await expect.poll(() => digest(page.locator('.graph-input canvas'))).not.toBe(source)
  await page.goBack()
  await expect(button(page, 'Demos')).toHaveAttribute('aria-pressed', 'true')
  await page.goBack()
  await expect(button(page, 'Starters')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.nodeTiles button')).toHaveCount(11)
  await button(page, 'My graphs').click()
  await expect(page).toHaveURL(/#nodes\?tab=projects$/)
  await expect(button(page, 'Quick filters')).toBeVisible()
})

test('local project and app searches reopen the selected saved workflow', async ({ page }) => {
  await page.goto('./#nodes')
  await button(page, 'Edit this graph').click()
  await page.getByLabel('Project name').fill('Night florals')
  await button(page, 'Save graph').click()
  await expect(page.locator('#toast')).toContainText('Graph saved')
  await button(page, 'Save as app').click()
  await expect(page).toHaveURL(/#apps$/)
  await page.locator('#sidebar [href="#nodes?tab=apps"]').click()
  await expect(page).toHaveURL(/#nodes\?tab=apps$/)
  await page.getByLabel('Find an app').fill('night')
  await page.locator('.nodeTiles button').filter({ hasText: 'Night florals' }).click()
  await expect(page.locator('.appLibrary option:checked')).toContainText('Night florals')
  await page.locator('#sidebar [data-tool=nodes]').click()
  await page.getByLabel('Find a graph').fill('unrelated')
  await expect(page.locator('#projectTabs [role=status]')).toHaveText('No matches')
  await page.getByLabel('Find a graph').fill('FLORALS')
  await page.locator('.nodeTiles button').click()
  await expect(page.getByLabel('Project name')).toHaveValue('Night florals')
})

test('agent templates update the local preview with the selected brief', async ({ page }) => {
  await page.goto('./#agent')
  const cover = page.locator('#conversation img')
  await expect(cover).toBeVisible()
  const original = await cover.getAttribute('src')
  await button(page, 'Campaigns').click()
  await page.locator('.templateGrid button').first().click()
  await expect(cover).not.toHaveAttribute('src', original)
  await expect(page.locator('#brief')).not.toHaveValue('')
})

for (const width of [1440, 390]) {
  test(
    'sort, filter and open a browser starter without overwriting saved apps at ' + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
      await page.goto('./#nodes?tab=apps')
      const cards = page.locator('.nodeTiles button:not(.newWorkflowTile)')
      await expect(cards).toHaveCount(9)
      await expect(cards.first().locator('span')).toHaveText('Starter')
      await page.getByLabel('Sort workflows').selectOption('size')
      await expect(cards.first()).toContainText('Botanical variations')
      await button(page, 'Filter workflows').click()
      await button(page, 'My apps').click()
      await expect(cards).toHaveCount(0)
      await expect(page.locator('#projectTabs [role=status]')).toHaveText('No matches')
      await button(page, 'Browser effects').click()
      await expect(cards).toHaveCount(5)
      await page.getByLabel('Sort workflows').selectOption('name')
      const names = await cards.locator('b').allTextContents()
      expect(names).toEqual([...names].sort())
      await page.getByLabel('Find an app').fill('blue')
      await expect(cards).toHaveCount(1)
      await cards.first().click()
      await expect(page).toHaveURL(/#apps\?starter=cool-blue-print$/)
      await page.reload()
      await expect(page.locator('.appLibrary option:checked')).toContainText('Cool blue print')
      await expect(button(page, 'Delete')).toBeDisabled()
      await button(page, 'Select asset').click()
      await page.locator('#assetGrid button').first().click()
      await expect(page.locator('.appInputs img')).toBeVisible()
      await button(page, 'Run app').click()
      await expect(page.locator('.appOutput canvas')).toBeVisible()
      await button(page, 'Save to Files').click()
      await expect(page.locator('#toast')).toContainText('Saved in Files')
      await button(page, 'Edit a copy').click()
      await expect(page.getByLabel('Project name')).toHaveValue('Cool blue print copy')
      await button(page, 'Save as app').click()
      await expect(page.locator('.appLibrary option:checked')).toContainText(
        'Cool blue print copy · v1',
      )
      await page.goto('./#nodes?tab=apps')
      await button(page, 'Filter workflows').click()
      await button(page, 'My apps').click()
      await expect(cards).toHaveCount(1)
      await expect(cards.first().locator('span')).toHaveText('Saved')
      await expect(cards.first()).toContainText('Cool blue print copy')
    },
  )
}

test('blank graph link survives reload and leaves the default starter intact', async ({ page }) => {
  await page.goto('./#nodes?tab=templates')
  await page.getByRole('link', { name: /Blank graph/ }).click()
  await expect(page).toHaveURL(/#graph\?blank=1$/)
  await page.reload()
  await expect(page.locator('.graphDesk [role=status]')).toContainText('Start with')
  await expect(page.locator('.drawflow-node')).toHaveCount(0)
  await button(page, '+ Image input').click()
  await expect(page.locator('.drawflow-node')).toHaveCount(1)
  await page.goto('./#graph')
  await expect(page.locator('.drawflow-node')).toHaveCount(3)
})

test('Quick filters keeps reordered strengths through reload, Graph and app export', async ({
  page,
}) => {
  await page.goto('./#nodes?tab=filters')
  const output = page.locator('#nodeResult canvas')
  await expect(output).toBeVisible()
  const base = await digest(output)
  await page.getByLabel('Filter 1 strength').press('Home')
  await expect.poll(() => digest(output)).not.toBe(base)
  await button(page, 'Move filter 1 later').click()
  await expect(page.locator('#step1')).toHaveValue('Cyanotype')
  await expect(page.getByLabel('Filter 2 strength')).toHaveValue('0')
  await page.getByLabel('Filter 2 strength').press('PageUp')
  await expect(page.getByLabel('Filter 2 strength')).toHaveValue('10')
  const adjusted = await digest(output)
  await button(page, 'Save workflow').click()
  await expect(page.locator('#toast')).toContainText('Workflow saved')
  await page.reload()
  await expect(page.getByLabel('Filter 2 strength')).toHaveValue('10')
  expect(await digest(output)).toBe(adjusted)
  await page.locator('#changeInput').click()
  await page.locator('#assetGrid button').last().click()
  await expect.poll(() => digest(output)).not.toBe(adjusted)
  const photo = await digest(output)
  await button(page, 'Edit in Graph').click()
  await expect(page.locator('.graph-print [name=mix]').last()).toHaveValue('10')
  await expect.poll(() => digest(page.locator('.graph-output canvas'))).toBe(photo)
  await button(page, 'Save as app').click()
  const exportFile = page.waitForEvent('download')
  await button(page, 'Export app').click()
  const { readFile } = await import('node:fs/promises')
  const app = JSON.parse(await readFile(await (await exportFile).path(), 'utf8'))
  expect(app.entries.filter((n) => n.type === 'print').map((n) => [n.value, n.mix])).toEqual([
    ['Mono', 72],
    ['Cyanotype', 10],
  ])
  expect(JSON.stringify(app)).not.toContain('data:image')
  app.entries[1].mix = -12
  await page
    .locator('.appLibrary input[type=file]')
    .setInputFiles({
      name: 'invalid.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(app)),
    })
  await expect(page.locator('#toast')).toContainText('Filter strength')
})
