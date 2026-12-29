import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', (r) =>
    r.request().url().startsWith(baseURL) ? r.continue() : r.abort(),
  )
})

const button = (page, name) => page.getByRole('button', { name, exact: true })
const card = (page, type) => page.locator('.drawflow-node.graph-' + type).first()
async function move(page, from, to) {
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 8 })
  await page.mouse.up()
}
async function choose(page, ...ids) {
  await button(page, 'Select').click()
  for (const id of ids) await card(page, id).click()
  await expect(page.locator('.groupSelected')).toHaveCount(ids.length)
}

test('marquee, grouped drag, project-only section and note, restore and ungroup', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./#graph')
  const first = card(page, 'input'),
    second = card(page, 'print')
  await expect(page.locator('.graphDesk [role=status]')).toContainText('Rendered 3')
  await button(page, 'Select').click()
  const start = await first.boundingBox(),
    end = await second.boundingBox()
  await move(page, { x: start.x - 8, y: start.y - 8 }, { x: end.x + end.width / 2, y: end.y + 120 })
  await expect(page.locator('.groupSelected')).toHaveCount(2)
  await button(page, 'Group').click()
  const before = await first.boundingBox(),
    other = await second.boundingBox(),
    output = await card(page, 'output').boundingBox()
  await move(page, { x: before.x + 60, y: before.y + 20 }, { x: before.x + 75, y: before.y + 78 })
  const after = await first.boundingBox(),
    peer = await second.boundingBox()
  expect(after.y - before.y).toBeGreaterThan(35)
  expect(peer.y - other.y).toBeCloseTo(after.y - before.y, 0)
  expect(peer.x - other.x).toBeCloseTo(after.x - before.x, 0)
  expect(await card(page, 'output').boundingBox()).toEqual(output)
  await choose(page, 'input', 'print')
  page.once('dialog', (d) => d.accept('Private work area'))
  await button(page, 'Section').click()
  await expect(page.locator('.graphFrame.sections')).toHaveText('Private work area')
  await choose(page, 'input')
  page.once('dialog', (d) => d.accept('Hold until Friday'))
  await button(page, 'Note').click()
  await button(page, 'Save graph').click()
  await expect(page.locator('#toast')).toContainText('Graph saved')
  await page.reload()
  await button(page, 'Restore').click()
  await expect(page.locator('.graphFrame.notes')).toHaveText('Hold until Friday')
  await expect(page.locator('.graphFrame.sections')).toHaveText('Private work area')
  await expect(page.locator('.graphFrame.groups')).toHaveCount(1)
  await choose(page, 'input')
  await button(page, 'Ungroup').click()
  await expect(page.locator('.graphFrame.groups')).toHaveCount(0)
  await button(page, 'Save as app').click()
  const download = page.waitForEvent('download')
  await button(page, 'Export app').click()
  expect(await readFile(await (await download).path(), 'utf8')).not.toMatch(
    /Private work area|Hold until Friday|layout/,
  )
})

test('phone selection can be cleared without deleting nodes', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./#graph')
  await choose(page, 'input', 'print')
  await button(page, 'Clear selection').click()
  await expect(page.locator('.groupSelected')).toHaveCount(0)
  await button(page, 'Done selecting').click()
  await expect(page.locator('.drawflow-node')).toHaveCount(3)
  await button(page, 'Run graph').click()
  await expect(page.locator('.graphDesk [role=status]')).toContainText('Rendered 3')
})

test('typed ports reject wrong wires, suggest compatible nodes, and preserve a caption through reload', async ({
  page,
}) => {
  await page.goto('./#graph?blank=1')
  await button(page, '+ Text').click()
  await page.getByLabel('Caption text').fill('Summer issue')
  await button(page, 'Connect from Text').click()
  const links = page.getByRole('dialog', { name: 'Compatible steps' })
  await expect(links.getByRole('button', { name: 'Add Image output' })).toHaveCount(0)
  await button(page, 'Add Caption').click()
  const caption = card(page, 'caption')
  await expect(caption.locator('.input')).toHaveCount(2)
  await expect(page.locator('.graphCanvas .connection')).toHaveCount(1)
  await card(page, 'text').locator('.output').dragTo(caption.locator('[data-kind=image].input'))
  await expect(page.locator('.graphDesk [role=status]')).toContainText('matching image')
  await expect(page.locator('.graphCanvas .connection')).toHaveCount(1)
  await button(page, '+ Image input').click()
  await button(page, 'Connect from Image input').click()
  await links.getByText(/Caption · input 1/).click()
  await button(page, 'Connect from Caption').click()
  await button(page, 'Add Image output').click()
  await expect(page.locator('.graphDesk [role=status]')).toContainText('Rendered 4')
  const pixels = () =>
    card(page, 'output')
      .locator('canvas')
      .evaluate((c) => c.toDataURL().slice(-1536))
  const value = await pixels()
  await page.getByLabel('Caption position').selectOption('Top')
  await expect.poll(pixels).not.toBe(value)
  await button(page, 'Save graph').click()
  await expect(page.locator('#toast')).toContainText('Graph saved')
  await page.reload()
  await button(page, 'Restore').click()
  await expect(page.getByLabel('Caption text')).toHaveValue('Summer issue')
  await expect(page.getByLabel('Caption position')).toHaveValue('Top')
  await expect(page.locator('.graphDesk [role=status]')).toContainText('Rendered 4')
})

test('one output can feed eight inputs, then suggestions stop', async ({ page }) => {
  await page.goto('./#graph?blank=1')
  await button(page, '+ Image input').click()
  for (let i = 0; i < 8; i++) {
    await button(page, 'Connect from Image input').click()
    await button(page, 'Add Image output').click()
  }
  await expect(page.locator('.graphDesk [role=status]')).toContainText('Rendered 9')
  await button(page, 'Connect from Image input').click()
  await expect(page.locator('.graphDesk [role=status]')).toContainText('up to 8')
  await expect(page.locator('.graphCanvas .connection')).toHaveCount(8)
})

test.describe('Touchscreen', () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } })
  test('touch selection, connection suggestions and save stay reachable', async ({ page }) => {
    await page.goto('./#graph')
    await button(page, 'Select').tap()
    await card(page, 'input').tap()
    await card(page, 'print').tap()
    await expect(page.locator('.groupSelected')).toHaveCount(2)
    await button(page, 'Group').tap()
    await expect(page.locator('.graphFrame.groups')).toHaveCount(1)
    await button(page, 'Connect from Print filter').tap()
    await button(page, 'Add Image output').tap()
    await expect(page.locator('.graphDesk [role=status]')).toContainText('Rendered 4')
    await expect(button(page, 'Save graph')).toBeInViewport()
    await expect(button(page, 'Run graph')).toBeInViewport()
    await expect(button(page, 'Save as app')).toBeInViewport()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390)
  })
})

test('portable app validation enforces the same typed ports and wire limits', async ({ page }) => {
  await page.goto('./#apps')
  const importGraph = (entries) =>
    page.locator('.appLibrary input[type=file]').setInputFiles({
      name: 'app.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({ format: 'openkrea-app/1', name: 'Invalid wires', entries }),
      ),
    })
  const output = (id) => ({ id, x: 300, y: id * 110, type: 'output', parents: [[1]] })
  await importGraph([{ id: 1, x: 12, y: 12, type: 'text', parents: [], value: 'Test' }, output(2)])
  await expect(page.locator('#toast')).toContainText('matching image')
  await importGraph([
    { id: 1, x: 12, y: 12, type: 'input', parents: [] },
    ...Array.from({ length: 9 }, (_, i) => output(i + 2)),
  ])
  await expect(page.locator('#toast')).toContainText('up to 8')
  await expect(page.locator('.appLibrary option')).not.toContainText(['Invalid wires'])
})

test('keyboard selection, temporary pan and wheel zoom leave node inputs available', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('./#graph')
  await expect(button(page, 'Pan')).toHaveAttribute('aria-pressed', 'true')
  const first = card(page, 'input'),
    second = card(page, 'print')
  await first.click({ modifiers: ['Shift'] })
  await second.click({ modifiers: ['Shift'] })
  await expect(page.locator('.groupSelected')).toHaveCount(2)
  await page.locator('.graphCanvas').focus()
  const start = await first.boundingBox()
  await page.keyboard.down('Space')
  await move(page, { x: start.x + 28, y: start.y + 23 }, { x: start.x + 52, y: start.y + 70 })
  await page.keyboard.up('Space')
  const end = await first.boundingBox()
  expect(end.y - start.y).toBeGreaterThan(35)
  await expect(page.locator('.groupSelected')).toHaveCount(2)
  await button(page, 'Pan').click()
  await expect(page.locator('.groupSelected')).toHaveCount(0)
  await page.mouse.move(800, 400)
  await page.mouse.wheel(0, 120)
  await expect.poll(async () => (await first.boundingBox()).width).toBeLessThan(end.width)
  await button(page, '+ Text').click()
  const text = page.getByLabel('Caption text')
  await text.fill('A')
  await text.press('Space')
  await text.press('B')
  await expect(text).toHaveValue('A B')
})
