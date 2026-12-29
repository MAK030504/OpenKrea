import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function installMock(page, delay) {
  const calls = []
  const image = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 32
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#00ff00'
    ctx.fillRect(0, 0, 32, 32)
    return canvas.toDataURL()
  })
  await page.route('http://127.0.0.1:8789/**', async (route) => {
    if (route.request().url().endsWith('/status'))
      return route.fulfill({
        json: {
          providers: ['comfyui', 'fal'],
          comfy: true,
          gpu: 'Mock',
          models: ['sd_xl_base_1.0.safetensors'],
        },
      })
    expect(route.request().url()).toMatch(/\/generate$/)
    calls.push(route.request().postDataJSON())
    if (delay) await delay
    return route.fulfill({ json: { image } })
  })
  return calls
}
async function pair(page, provider = 'comfyui') {
  await page.locator('#hardwareButton').click()
  await page.locator('#modelAdvanced summary').click()
  await page.locator('#provider').selectOption(provider)
  await page.locator('#token').fill('test')
  await page.locator('#pair').click()
  await page.locator('#apply').click()
}
async function reference(page, i) {
  await page.locator('#pickRef').click()
  await page.locator('#assetGrid button').nth(i).click()
  await expect(page.locator('#dropMix canvas')).toBeVisible()
}

test('two image prompts blend locally and produce a reproducible batch of variations', async ({
  page,
}) => {
  await page.goto('./#apps/edit/image-to-image')
  const calls = await installMock(page)
  await reference(page, 1)
  await reference(page, 2)
  const mix = () => page.locator('#dropMix canvas').evaluate((c) => c.toDataURL().slice(-150))
  const previous = await mix()
  await page.locator('#referenceMix').fill('10')
  expect(await mix()).not.toBe(previous)
  await page.locator('#referenceStrength').fill('38')
  await page.locator('#description').fill('Foggy harbor')
  await page.locator('#imageStyle').selectOption('Ink')
  await page.locator('#imageAspect').selectOption('16:9')
  await page.locator('#moreSettings').click()
  await page.locator('#imageCount').selectOption('3')
  await page.locator('#imageSeed').fill('314')
  await pair(page)
  await page.locator('#submit').click()
  await expect(page.locator('#imageHistory article')).toHaveCount(3)
  expect(calls.map((c) => c.seed)).toEqual([314, 315, 316])
  expect(calls[0]).toMatchObject({ provider: 'comfyui', width: 1024, height: 576, strength: 0.38 })
  expect(calls[0].prompt).toContain('Foggy harbor, black ink')
  expect(calls[0].image).toMatch(/^data:image\/png/)
  await page.reload()
  await page.getByRole('button', { name: 'Reuse prompt' }).first().click()
  await expect(page.locator('#description')).toHaveValue('Foggy harbor')
  await expect(page.locator('#imageStyle')).toHaveValue('Ink')
  await expect(page.locator('#imageSeed')).toHaveValue('316')
  await page.locator('[data-act=image]').first().click()
  await expect(page.locator('#references img')).toHaveCount(1)
})
test('switching from an image prompt to a paid provider never uploads references or batches', async ({
  page,
}) => {
  await page.goto('./#image')
  const calls = await installMock(page)
  await reference(page, 1)
  await page.locator('#description').fill('Test clouds')
  await pair(page, 'fal')
  await page.locator('#submit').click()
  await expect(page.locator('#provider')).toHaveValue('comfyui')
  await page.keyboard.press('Escape')
  await page.locator('#references button').click()
  await page.locator('#submit').click()
  await page.locator('#cancel').click()
  expect(calls).toEqual([])
  await page.locator('#submit').click()
  await page.locator('#confirm').click()
  await expect(page.locator('#imageHistory article')).toHaveCount(1)
  expect(calls).toEqual([{ provider: 'fal', prompt: 'Test clouds' }])
})
test('leaving the image workspace keeps a pending result and prevents more local jobs', async ({
  page,
}) => {
  await page.goto('./#image')
  let resume
  const calls = await installMock(page, new Promise((resolve) => (resume = resolve)))
  await pair(page)
  await page.locator('#description').fill('Test')
  await page.locator('#moreSettings').click()
  await page.locator('#imageCount').selectOption('4')
  await page.locator('#submit').click()
  await expect.poll(() => calls.length).toBe(1)
  await page.locator('#rail [data-tool=files]').click()
  await expect(page.locator('#filesList')).toBeVisible()
  resume()
  await expect(page.locator('#filesList article')).toHaveCount(1)
  expect(calls.length).toBe(1)
})
test('image to private notebook and back to Files contains no pairing token', async ({ page }) => {
  await page.goto('./#image')
  await reference(page, 1)
  await page.locator('#description').fill('Morning sun')
  await page.locator('#imageStyle').selectOption('Studio')
  await page.locator('#imageAspect').selectOption('9:16')
  await page.locator('#openColab').click()
  const download = async (id) => {
    const incoming = page.waitForEvent('download')
    await page.locator(id).click()
    return JSON.parse(await readFile(await (await incoming).path(), 'utf8'))
  }
  const notebook = await download('#colabDialog a[download]')
  expect(notebook.cells[3].source.join('')).toContain('import_openkrea_job')
  const job = await download('#exportJob')
  expect(job).toMatchObject({ format: 'openkrea-image/1', width: 576, height: 1024, redraw: 60 })
  expect(Object.keys(job).sort()).toEqual([
    'format',
    'height',
    'prompt',
    'redraw',
    'reference',
    'seed',
    'width',
  ])
  expect(job.prompt).toContain('Morning sun, product photography')
  const result = Buffer.from(job.reference, 'base64')
  expect(result.readUInt32BE(16)).toBe(576)
  await page.locator('#returnColab').click()
  await page
    .locator('#upload')
    .setInputFiles({ name: 'Result.png', mimeType: 'image/png', buffer: result })
  await expect(page.locator('#filesList strong')).toHaveText('Result.png')
})
test('local brush and rectangle edits preserve outside pixels and retain original revisions', async ({
  page,
}) => {
  await page.goto('./#apps/edit/remove-object')
  const region = page.locator('#regionCanvas')
  const sample = () =>
    region.evaluate((c) => {
      const at = (x, y) => [...c.getContext('2d').getImageData(x, y, 1, 1).data]
      return [at(c.width / 2, c.height / 2), at(2, 2)]
    })
  const first = await sample()
  await region.click()
  expect((await sample())[0]).not.toEqual(first[0])
  await page.locator('#maskUndo').click()
  expect(await sample()).toEqual(first)
  await page.getByRole('button', { name: 'Rectangle' }).click()
  const box = await region.boundingBox()
  await page.mouse.move(box.x + box.width * 0.4, box.y + box.height * 0.4)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6)
  await page.mouse.up()
  await page.locator('#regionEffect').selectOption('Monochrome')
  await page.locator('#regionMix').fill('100')
  await page.locator('#applyRegion').click()
  const after = await sample()
  expect(after[0][0]).toBe(after[0][1])
  expect(after[0]).not.toEqual(first[0])
  expect(after[1]).toEqual(first[1])
  await page.locator('.regionVersions button').first().click()
  expect(await sample()).toEqual(first)
  await region.click()
  await page.getByRole('button', { name: 'Brush' }).click()
  await region.click()
  await page.locator('#regionEffect').selectOption('Heal')
  await page.locator('#applyRegion').click()
  await expect(page.locator('.regionVersions button')).toHaveCount(3)
  await page.locator('#regionKeep').click()
  await page.locator('#regionEnhance').click()
  await expect(page.locator('#before')).toBeVisible()
})
test('local AI region change composites the requested mask', async ({ page }) => {
  await page.goto('./#retouch')
  const calls = await installMock(page)
  await pair(page)
  const region = page.locator('#regionCanvas')
  await region.click()
  await page.locator('#regionEffect').selectOption('AI redraw')
  await page.locator('#regionPrompt').fill('A sprig of mint')
  await page.locator('#applyRegion').click()
  await expect(page.locator('.regionVersions button')).toHaveCount(2)
  expect(calls[0]).toMatchObject({ provider: 'comfyui', prompt: 'A sprig of mint', strength: 0.7 })
  const pixels = await region.evaluate((c) => {
    const at = (x, y) => [...c.getContext('2d').getImageData(x, y, 1, 1).data]
    return [at(c.width / 2, c.height / 2), at(4, 4)]
  })
  expect(pixels[0]).toEqual([0, 255, 0, 255])
  expect(pixels[1]).not.toEqual(pixels[0])
})
test('mobile home search, visual matching, board persistence, ordering and Image handoff', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./')
  await page.locator('#homeGallery').fill('portrait')
  await page.locator('#homeGallery').press('Enter')
  const tiles = page.locator('.boardGrid article')
  await expect(tiles).toHaveCount(2)
  await tiles.last().getByText('Similar').click()
  await expect(tiles.first().locator('strong')).toHaveText('Blue portrait')
  for (const i of [0, 1]) await tiles.nth(i).getByText('+ Add').click()
  await page.locator('#browseBoards').click()
  await page.locator('#boardName').fill('Blue')
  await page.locator('#boardName').blur()
  await tiles.first().getByText('Later').click()
  await expect(tiles.last().locator('strong')).toHaveText('Blue portrait')
  await expect(page.locator('#boardStorage')).toHaveText('Saved in this browser')
  await page.reload()
  await expect(page.locator('#boardName')).toHaveValue('Blue')
  await expect(tiles.last().locator('strong')).toHaveText('Blue portrait')
  await page.locator('#boardSave').click()
  await expect(page.locator('#toast')).toContainText('Saved board')
  const file = page.waitForEvent('download')
  await page.locator('#boardDownload').click()
  const png = await readFile(await (await file).path())
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([2048, 1024])
  await page.locator('#boardSend').click()
  await expect(page.locator('#dropMix canvas')).toBeVisible()
  await page.locator('#editMix').click()
  await page.locator('#result').waitFor()
  await page.getByRole('button', { name: 'Change region' }).click()
  await page.locator('#regionCanvas').click()
  await page.locator('#applyRegion').click()
  await expect(page.locator('.regionVersions button')).toHaveCount(2)
  expect(await page.locator('#desk').evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0)
})
