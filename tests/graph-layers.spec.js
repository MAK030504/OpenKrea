import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const button = (p, name) => p.getByRole('button', { name, exact: true })
async function workflow(page, rows) {
  await page.goto('./#apps')
  const entries = rows.map(([type, neighbors, value], i) => ({
    id: i + 1,
    type,
    parents: neighbors.map((n) => [n]),
    value,
    x: 60 + 275 * (i % 3),
    y: 80 + 320 * Math.floor(i / 3),
  }))
  await page
    .locator('.appLibrary [type=file]')
    .first()
    .setInputFiles({
      name: 'studio.json',
      mimeType: 'application/json',
      buffer: Buffer.from(
        JSON.stringify({ name: 'Test design', format: 'openkrea-app/1', entries }),
      ),
    })
  await expect(page.locator('.appLibrary h1')).toHaveText('Test design')
}
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', (r) =>
    r.request().url().startsWith(baseURL) ? r.continue() : r.abort(),
  )
})

test('typed text nodes split and join, keep content literal and export text through graph and app', async ({
  page: p,
}) => {
  await workflow(p, [
    ['text', [], 'Discard me\nA green <b>box</b>'],
    ['text', [], 'Outside. Near the sea.'],
    ['split', [1], 'Second line'],
    ['split', [2], 'Last sentence'],
    ['join', [3, 4], 'Dash'],
    ['textOut', [5]],
  ])
  const expected = 'A green <b>box</b> — Near the sea.'
  await button(p, 'Run app').click()
  await expect(p.locator('.appOutput pre')).toHaveText(expected)
  await expect(p.locator('.appOutput pre b')).toHaveCount(0)
  const event = p.waitForEvent('download')
  await button(p, 'Download TXT').click()
  expect(await readFile(await (await event).path(), 'utf8')).toBe(expected)
  await p.locator('.formField[data-field="3-value"] select').selectOption('Third line')
  await button(p, 'Run app').click()
  await expect(p.locator('.appOutput')).toContainText('Add more lines')
  await expect(p.locator('.appOutput pre')).toHaveCount(0)
  await button(p, 'Edit a copy').click()
  await expect(p.locator('.graph-textOut pre')).toHaveText(expected)
  await p.locator('.graph-join select').selectOption('New line')
  await button(p, 'Save graph').click()
  await expect(p.locator('#toast')).toContainText('Graph saved')
  await p.reload()
  await button(p, 'Restore').click()
  const lines = 'A green <b>box</b>\nNear the sea.'
  expect(await p.locator('.graph-textOut pre').textContent()).toBe(lines)
  await button(p, 'Use in Image').click()
  await expect(p.locator('#description')).toHaveValue(lines)
  await expect(p.locator('#imageHistory article')).toHaveCount(0)
})

async function artwork(p, index) {
  const data = await p.evaluate((i) => {
    const c = document.createElement('canvas')
    c.width = c.height = 200
    const g = c.getContext('2d')
    if (i === 1) {
      g.fillStyle = '#fff'
      g.fillRect(25, 25, 150, 150)
      g.fillStyle = '#000'
      g.fillRect(75, 75, 50, 50)
    } else {
      g.fillStyle = i === 0 ? '#783acf' : '#1bc392'
      g.fillRect(0, 0, 200, 200)
    }
    return c.toDataURL().split(',')[1]
  }, index)
  const group = p.locator('.formField[data-field="' + (index + 1) + '-source"]')
  const file = p.waitForEvent('filechooser')
  await button(group, 'Upload').click()
  await (
    await file
  ).setFiles({
    name: 'layer-' + index + '.png',
    mimeType: 'image/png',
    buffer: Buffer.from(data, 'base64'),
  })
  await expect(group.locator('img')).toBeVisible()
}
test('a phone workflow masks a layer by brightness or alpha, and overlays it on a second picture', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await workflow(p, [
    ['input', []],
    ['input', []],
    ['input', []],
    ['mask', [1, 2], 'White keeps'],
    ['overlay', [3, 4], 'Fit'],
    ['output', [4]],
    ['output', [5]],
  ])
  for (let i = 0; i < 3; i++) await artwork(p, i)
  const clear = [0, 0, 0, 0],
    green = [27, 195, 146, 255],
    purple = [120, 58, 207, 255]
  const read = async () =>
    p.locator('.appOutput canvas').evaluateAll((list) =>
      list.map((c) => {
        const g = c.getContext('2d')
        return [0.04, 0.26, 0.5].map((t) => [
          ...g.getImageData(c.width * t, c.height * t, 1, 1).data,
        ])
      }),
    )
  for (const [mode, mask, combined] of [
    ['White keeps', [clear, purple, clear], [green, purple, green]],
    ['Black keeps', [clear, clear, purple], [green, green, purple]],
    ['Alpha keeps', [clear, purple, purple], [green, purple, purple]],
    ['Alpha removes', [purple, clear, clear], [purple, green, green]],
  ]) {
    await p.locator('.formField[data-field="4-value"] select').selectOption(mode)
    await button(p, 'Run app').click()
    await expect(p.locator('.appOutput canvas')).toHaveCount(2)
    expect(await read()).toEqual([mask, combined])
  }
  await p.locator('.formField[data-field="5-value"] select').selectOption('Bottom right')
  await button(p, 'Run app').click()
  await expect(p.locator('.appOutput canvas')).toHaveCount(2)
  expect((await read())[1]).toEqual([green, green, green])
})
