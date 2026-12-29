import { test, expect } from '@playwright/test'
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'

const output = 'A copper lantern on a writing desk'
async function fakeWriter(page, baseURL) {
  const outside = []
  await page.context().route('**/*', (r) => {
    if (r.request().url().startsWith(baseURL)) return r.continue()
    outside.push(r.request().url())
    return r.abort()
  })
  await page.addInitScript((text) => {
    window.jobs = []
    window.stops = 0
    const Original = window.Worker
    window.Worker = class {
      constructor(url, options) {
        if (!/\/worker-/.test(url.toString())) return new Original(url, options)
      }
      postMessage(data) {
        window.jobs.push(data)
        this.onmessage({ data: { percent: 35, label: 'Checking writer' } })
        if (window.finishWriter) this.onmessage({ data: { text } })
      }
      terminate() {
        window.stops++
      }
    }
  }, output)
  return outside
}
test('Transformers.js browser distribution is unchanged', async () => {
  const root = 'node_modules/@huggingface/transformers/'
  const pkg = JSON.parse(await readFile(root + 'package.json', 'utf8'))
  expect(pkg.version).toBe('4.3.2')
  expect(pkg.exports.default.default).toBe('./dist/transformers.web.js')
  const browser = await readFile(root + pkg.exports.default.default)
  expect(createHash('sha256').update(browser).digest('hex')).toBe(
    'cd7d3236182f456b0b7833015f956df0c71ad63c0ef8bb4d9857d2a787c076e7',
  )
  const bytes = await readFile(root + 'dist/transformers.web.min.js')
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(
    'ecaf2c7dce4bcbe882d1ec6e67c2f537720e0e47169e5f7e60f2c019fba91682',
  )
})

test('Image draft requires explicit writer approval, can stop and retry, and returns text without rendering', async ({
  page,
  baseURL,
}) => {
  const outside = await fakeWriter(page, baseURL)
  await page.goto('./#image')
  await page.locator('#description').fill('Old lantern')
  await page.locator('#moreSettings').click()
  await page.locator('#assistPrompt').click()
  await expect(page.locator('#brief')).toHaveValue(/Old lantern/)
  await page.locator('#askAgent').click()
  await expect(page.locator('#writerStart')).toContainText('367 MB')
  await page.locator('#writerStart [value=cancel]').click()
  expect(await page.evaluate(() => window.jobs.length)).toBe(0)
  await page.locator('#askAgent').click()
  await page.locator('#writerStart [value=start]').click()
  await expect(page.locator('#agentStatus')).toContainText('35%')
  await page.locator('#stopAgent').click()
  await expect(page.locator('#agentStatus')).toContainText('Stopped')
  await expect(page.locator('#brief')).toHaveValue(/Old lantern/)
  expect(await page.evaluate(() => window.stops)).toBe(1)
  await page.evaluate(() => {
    window.finishWriter = true
  })
  await page.locator('#askAgent').click()
  await page.locator('#writerStart [value=start]').click()
  await expect(page.locator('#conversation .assistant')).toHaveText(output)
  await page.locator('#brief').fill('Shorten that')
  await page.locator('#askAgent').click()
  await expect(page.locator('#conversation .assistant')).toHaveCount(2)
  expect(await page.evaluate(() => window.jobs.at(-1).prompt)).toContain(output)
  await page.locator('#agentImage').click()
  await expect(page.locator('#description')).toHaveValue(output)
  expect(outside).toEqual([])
})

test('Phone image attachment sends only a local palette to the text writer and keeps the image for handoff', async ({
  page,
  baseURL,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const outside = await fakeWriter(page, baseURL)
  await page.goto('./#agent')
  await page.evaluate(() => {
    window.finishWriter = true
  })
  await page.locator('#agentAdd').click()
  await page.locator('#agentLength').selectOption('64')
  await page.locator('#agentAssets').click()
  await page.locator('#assetGrid button').nth(1).click()
  await expect(page.locator('#agentPhoto img')).toBeVisible()
  await expect(page.locator('#agentPhoto')).toContainText('colors')
  await page.locator('#brief').fill('Describe a room.')
  await page.locator('#askAgent').click()
  await page.locator('#writerStart [value=start]').click()
  await expect(page.locator('#conversation .assistant')).toHaveText(output)
  const job = await page.evaluate(() => window.jobs[0])
  expect(job.maxTokens).toBe(64)
  expect(job.prompt).toContain('colors #')
  expect(JSON.stringify(job)).not.toContain('data:image')
  await page.reload()
  await expect(page.locator('#conversation .user img')).toBeVisible()
  expect(await page.locator('#desk').evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0)
  await page.locator('#agentImage').click()
  await expect(page.locator('#referencePanel')).toBeVisible()
  await expect(page.locator('#description')).toHaveValue(output)
  expect(outside).toEqual([])
})

test('Dictation waits for permission and stops on navigation', async ({ page }) => {
  await page.addInitScript(() => {
    window.mics = 0
    window.aborts = 0
    window.SpeechRecognition = class {
      start() {
        window.mics++
        this.onresult({ results: [[{ transcript: 'Lamp on a desk' }]] })
      }
      abort() {
        window.aborts++
      }
    }
  })
  await page.goto('./#agent')
  page.once('dialog', (dialog) => dialog.dismiss())
  await page.locator('#agentDictate').click()
  expect(await page.evaluate(() => window.mics)).toBe(0)
  page.once('dialog', (dialog) => dialog.accept())
  await page.locator('#agentDictate').click()
  await expect(page.locator('#brief')).toHaveValue('Lamp on a desk')
  await page.goto('./#image')
  await page.locator('#description').waitFor()
  expect(await page.evaluate(() => window.aborts)).toBe(1)
})

test('A missing local model stays recoverable and the real worker rejects broken files', async ({
  page,
  baseURL,
}) => {
  const attempted = []
  await page.context().route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith(baseURL)) return route.continue()
    attempted.push(url)
    return route.fulfill({
      status: 200,
      body: 'invalid model bytes',
      headers: { 'Access-Control-Allow-Origin': '*' },
    })
  })
  await page.goto('./#agent')
  await page.locator('#brief').fill('Short draft')
  await page.locator('#askAgent').click()
  expect(attempted).toHaveLength(0)
  await page.locator('#writerStart [value=start]').click()
  await expect(page.locator('#agentStatus')).toContainText(/verify|writer could not start/)
  expect(attempted.length).toBeGreaterThan(0)
  for (const url of attempted) {
    expect(url).toMatch(
      /^https:\/\/huggingface\.co\/HuggingFaceTB\/SmolLM2-360M-Instruct\/resolve\/a10cc1512eabd3dde888204e902eca88bddb4951\//,
    )
    expect(url).not.toContain('Short draft')
  }
  await expect(page.locator('#brief')).toHaveValue('Short draft')
  await expect(page.locator('#askAgent')).toBeEnabled()
})

test('local writer graph requires review, cancels without work, and exports only the user input', async ({
  page: p,
  baseURL,
}) => {
  const outside = await fakeWriter(p, baseURL)
  const button = (name) => p.getByRole('button', { name, exact: true })
  await p.goto('./#graph?blank=1')
  await button('+ Text').click()
  await p.getByLabel('Caption text').fill('Describe a lantern')
  await button('Connect from Text').click()
  await button('Add Local writer').click()
  await button('Connect from Local writer').click()
  await button('Add Text output').click()
  await expect(p.locator('.graphDesk [role=status]')).toContainText('Run graph')
  expect(await p.evaluate(() => window.jobs)).toEqual([])
  await button('Run graph').click()
  const review = p.getByRole('dialog', { name: 'Review local draft' })
  await expect(review).toContainText('367 MB')
  await expect(review.locator('pre')).toHaveText('Describe a lantern')
  await review.getByRole('button', { name: 'Cancel' }).click()
  await expect(p.locator('.graphDesk [role=status]')).toContainText('writer cancelled')
  expect(await p.evaluate(() => window.jobs)).toEqual([])
  await p.evaluate(() => (window.finishWriter = true))
  await button('Retry failed step').click()
  await button('Use local writer').click()
  await expect(p.locator('.graph-textOut pre')).toHaveText(output)
  await button('Run graph').click()
  await expect(p.locator('.graphDesk [role=status]')).toContainText('Rendered 3')
  const jobs = await p.evaluate(() => window.jobs)
  expect(jobs).toHaveLength(1)
  expect(jobs[0]).toMatchObject({ prompt: 'Describe a lantern', maxTokens: 64, localFiles: false })
  await button('Save as app').click()
  await expect(p.locator('.appInputs')).toContainText('367 MB')
  const event = p.waitForEvent('download')
  await button('Export app').click()
  const json = await readFile(await (await event).path(), 'utf8')
  expect(json).toContain('Describe a lantern')
  expect(json).not.toContain(output)
  await button('Run app').click()
  await expect(review.locator('pre')).toHaveText('Describe a lantern')
  await button('Use local writer').click()
  await expect(p.locator('.appOutput pre')).toHaveText(output)
  expect(outside).toEqual([])
})
