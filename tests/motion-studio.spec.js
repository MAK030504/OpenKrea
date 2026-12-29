import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { ALL_FORMATS, BufferSource, Input } from 'mediabunny'

const click = (p, name) => p.locator('.motionStudio [data-' + name + ']').click()
const field = (p, label) => p.getByLabel(label, { exact: true })
const tool = (p) => p.locator('.motionStudio')
async function studio(p) {
  await p.goto('./#motion-studio')
  await expect(tool(p).locator('[role=status]')).toContainText('24 fps')
}
async function download(p, action) {
  const file = p.waitForEvent('download')
  await click(p, action)
  return readFile(await (await file).path())
}
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', (route) =>
    route.request().url().startsWith(baseURL) ? route.continue() : route.abort(),
  )
})
test('Motion handoff carries the still, headline and seconds into editable keyframes', async ({
  page: p,
}) => {
  await p.goto('./#motion')
  await p.locator('#savedAsset').click()
  await p.locator('#assetGrid button').first().click()
  await p.locator('#headline').fill('Night crossing')
  await p.locator('#duration').fill('7')
  await p.getByRole('button', { name: /Edit keyframes/ }).click()
  await expect(p).toHaveURL(/#motion-studio$/)
  await expect(field(p, 'Layer text')).toHaveValue('Night crossing')
  await expect(tool(p).locator('[role=status]')).toContainText('7 seconds')
  await click(p, 'export')
  const data = JSON.parse((await download(p, 'json')).toString())
  expect(data.layers[0].src).toMatch(/^data:image\//)
  expect(data.layers.at(-1).text).toBe('Night crossing')
  await click(p, 'still')
  await p.goto('./#files')
  await p.locator('#filesList article [data-act="motion-studio"]').first().click()
  await expect(tool(p).locator('[role=status]')).toContainText('24 fps')
})
test('motion layers, direct manipulation, zoom, undo and imported keys render the same pixels', async ({
  page: p,
}) => {
  await studio(p)
  const canvas = tool(p).locator('canvas')
  const original = await canvas.evaluate((c) => c.toDataURL())
  const r = await canvas.boundingBox()
  await p.mouse.move(r.x + r.width * 0.48, r.y + r.height * 0.5)
  await p.mouse.down()
  await p.mouse.move(r.x + r.width * 0.58, r.y + r.height * 0.58, { steps: 6 })
  await p.mouse.up()
  expect(+(await field(p, 'Horizontal').inputValue())).toBeGreaterThan(55)
  await click(p, 'undo')
  await expect(field(p, 'Horizontal')).toHaveValue('48')
  await click(p, 'redo')
  await expect(field(p, 'Horizontal')).toHaveValue('58')
  await field(p, 'Zoom in').click()
  await expect(field(p, 'Fit canvas')).toHaveText('125%')
  await field(p, 'Fit canvas').click()
  await field(p, 'Playhead').fill('700')
  await click(p, 'key')
  await expect(tool(p).locator('[data-keytime="700"]')).toHaveCount(1)
  await click(p, 'unkey')
  await expect(tool(p).locator('[data-keytime="700"]')).toHaveCount(0)
  await field(p, 'Rotation').fill('17')
  await field(p, 'Easing').selectOption('Bounce')
  await click(p, 'text')
  await field(p, 'Layer text').fill('Hello world')
  await click(p, 'lower')
  await click(p, 'raise')
  await click(p, 'save')
  await expect(tool(p)).toContainText('Project saved')
  await p.reload()
  await click(p, 'open')
  await expect(tool(p).locator('.motionTrack')).toHaveCount(5)
  const current = await canvas.evaluate((c) => c.toDataURL())
  expect(current === original).toBe(false)
  await click(p, 'export')
  const json = await download(p, 'json')
  expect(JSON.parse(json.toString()).layers[3].keys.find((k) => k.t === 700)).toMatchObject({
    angle: 17,
    ease: 'Bounce',
  })
  await click(p, 'delete')
  await p
    .locator('[data-file][type=file]')
    .setInputFiles({ name: 'reopen.json', mimeType: 'application/json', buffer: json })
  await expect(tool(p).locator('.motionTrack')).toHaveCount(5)
  expect(await canvas.evaluate((c, value) => c.toDataURL() === value, current)).toBe(true)
})
test('keyframe ZIP contains distinct PNGs at the selected resolution and invalid imports are inert', async ({
  page: p,
}) => {
  await studio(p)
  await click(p, 'export')
  await field(p, 'Export resolution').selectOption('360')
  const frames = unzipSync(await download(p, 'zip'))
  const images = Object.values(frames).map((bytes) => Buffer.from(bytes))
  expect(images).toHaveLength(3)
  expect(images[0].readUInt32BE(16)).toBe(640)
  expect(images[0].readUInt32BE(20)).toBe(360)
  expect(images[0].equals(images[2])).toBe(false)
  await click(p, 'export')
  const json = JSON.parse((await download(p, 'json')).toString())
  json.layers[0].src = 'https://outside.example/blocked.jpg'
  let requested = false
  p.on('request', (req) => {
    if (req.url().includes('outside.example')) requested = true
  })
  await p
    .locator('[data-file][type=file]')
    .setInputFiles({
      name: 'test.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(json)),
    })
  await expect(tool(p)).toContainText('Invalid Motion project')
  expect(requested).toBe(false)
  await click(p, 'export')
  const png = await download(p, 'png')
  expect(png.readUInt32BE(16)).toBe(640)
})
test('phone route, templates, preview and photo replacement keep the controls on screen', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto('./#motion')
  await p.getByRole('button', { name: /Motion Studio/ }).click()
  await expect(tool(p).locator('.motionTrack')).toHaveCount(4)
  await p.getByRole('button', { name: 'Studio drop', exact: true }).click()
  await expect(field(p, 'Motion aspect')).toHaveValue('1:1')
  await click(p, 'play')
  await expect(tool(p).locator('[data-play]')).toHaveText('Pause')
  await expect.poll(async () => +(await field(p, 'Playhead').inputValue())).toBeGreaterThan(2)
  await click(p, 'play')
  await click(p, 'circle')
  await click(p, 'bar')
  await click(p, 'asset')
  await p.locator('#assetGrid button').first().click()
  await click(p, 'replace')
  await p.locator('#assetGrid button').nth(1).click()
  await expect(tool(p).locator('.motionTrack')).toHaveCount(7)
  await click(p, 'still')
  await expect(tool(p)).toContainText('Frame saved')
  await p.getByRole('button', { name: 'Orbit', exact: true }).click()
  await expect(tool(p).locator('.motionTrack')).toHaveCount(3)
  expect(await p.locator('#desk').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  await click(p, 'export')
  await expect(p.getByRole('dialog', { name: 'Motion export' })).toBeVisible()
  await click(p, 'close')
  await click(p, 'back')
  await expect(p).toHaveURL(/#motion$/)
})
for (const format of ['webm', 'mp4'])
  test(
    'actual ' + format + ' motion render has a 24 fps portrait track and can be edited',
    async ({ page: p }) => {
      await studio(p)
      await field(p, 'Seconds').selectOption('1')
      await field(p, 'Motion aspect').selectOption('9:16')
      await click(p, 'export')
      await field(p, 'Export resolution').selectOption('360')
      await field(p, 'Video format').selectOption(format)
      await click(p, 'render')
      await expect(tool(p).locator('[role=status]')).toContainText('Ready', { timeout: 12000 })
      const movie = new Input({
        formats: ALL_FORMATS,
        source: new BufferSource(await download(p, 'download')),
      })
      const track = await movie.getPrimaryVideoTrack()
      expect(await track.getDisplayWidth()).toBe(360)
      expect(await track.getDisplayHeight()).toBe(640)
      expect((await track.computePacketStats()).packetCount).toBe(24)
      expect(await movie.computeDuration()).toBeCloseTo(1, 1)
      movie.dispose()
      await click(p, 'store')
      await expect(tool(p)).toContainText('Saved in Files')
      await click(p, 'edit')
      await expect(p.locator('[data-size]')).toContainText('360 × 640')
    },
  )
test('a cancelled render releases the editor and clears stale output', async ({ page: p }) => {
  await studio(p)
  await field(p, 'Seconds').selectOption('12')
  await click(p, 'export')
  await click(p, 'render')
  await click(p, 'cancel')
  await expect(tool(p)).toContainText('Render cancelled')
  await expect(tool(p).locator('.motionReady')).toBeHidden()
  await click(p, 'text')
  await expect(tool(p).locator('.motionTrack')).toHaveCount(5)
})

const jsonFile = (value) => ({
  name: 'template.json',
  mimeType: 'application/json',
  buffer: Buffer.from(JSON.stringify(value)),
})

test('Editable motion handoff omits photos, rejects links and applies reviewed text with undo', async ({
  page: p,
}) => {
  await p.goto('./#motion')
  await p.locator('#savedAsset').click()
  await p.locator('#assetGrid button').first().click()
  await p.locator('#headline').fill('Original title')
  await p.getByRole('button', { name: /Edit keyframes/ }).click()
  await expect(field(p, 'Layer text')).toHaveValue('Original title')
  await click(p, 'export')
  const original = JSON.parse((await download(p, 'json')).toString())
  expect(original.layers[0].src).toMatch(/^data:image/)
  await click(p, 'library')
  const modal = p.getByRole('dialog', { name: 'Motion template library' })
  await modal.locator('summary').click()
  await field(p, 'Animation changes').fill('Move the headline down.')
  const packet = JSON.parse((await download(p, 'save-request')).toString())
  expect(packet.request).toBe('Move the headline down.')
  expect(packet.project.layers[0].src).toBeUndefined()
  expect(packet.project.audio).toBeUndefined()
  expect(JSON.stringify(packet)).not.toContain('data:image')
  const imported = modal.locator('[data-return-file]')
  const unsafe = structuredClone(packet)
  unsafe.project.layers[0].src = 'https://invalid.example/private.png'
  await imported.setInputFiles(jsonFile(unsafe))
  await expect(modal.locator('small')).toContainText('without photos')
  await expect(modal.locator('[data-use-template]')).toBeHidden()
  packet.project.layers.at(-1).text = 'Edited headline'
  packet.project.layers.at(-1).keys[0].y = 74
  await imported.setInputFiles(jsonFile(packet))
  await expect(modal.locator('[data-review-template]')).toContainText('Edited headline')
  await expect(field(p, 'Layer text')).toHaveValue('Original title')
  await click(p, 'use-template')
  await expect(field(p, 'Layer text')).toHaveValue('Edited headline')
  await click(p, 'export')
  const result = JSON.parse((await download(p, 'json')).toString())
  expect(result.layers[0].src).toBe(original.layers[0].src)
  expect(result.layers.at(-1).keys[0].y).toBe(74)
  await click(p, 'undo')
  await expect(field(p, 'Layer text')).toHaveValue('Original title')
})

test('Phone template shelf saves, filters, imports a shared library and reopens from Motion', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await p.goto('./#motion')
  await expect(p.locator('.motionChoices button canvas')).toHaveCount(3)
  await p.getByRole('button', { name: 'Orbit' }).click()
  await expect(tool(p).locator('.motionTrack')).toHaveCount(3)
  await field(p, 'Motion name').fill('Orbit in blue')
  await click(p, 'library')
  const modal = p.getByRole('dialog', { name: 'Motion template library' })
  await click(p, 'add-template')
  await expect(modal.locator('[data-local-templates]')).toContainText('Orbit in blue')
  await field(p, 'Search templates').fill('Sunset')
  await expect(modal.locator('[data-local-templates]')).toContainText('No matching')
  const library = JSON.parse((await download(p, 'share')).toString())
  expect(library.entries).toHaveLength(1)
  library.entries[0].project.name = 'Sunset'
  await modal.locator('[data-template-file]').setInputFiles(jsonFile(library))
  await expect(modal.locator('[data-local-templates]')).toContainText('Sunset')
  expect(await modal.evaluate((d) => d.scrollWidth - d.clientWidth)).toBe(0)
  await click(p, 'dismiss')
  await click(p, 'back')
  await p.reload()
  await expect(p.locator('.motionRecent button')).toHaveCount(2)
  await p.getByRole('button', { name: 'Sunset' }).click()
  await expect(field(p, 'Motion name')).toHaveValue('Sunset')
  await expect(tool(p).locator('.motionTrack')).toHaveCount(3)
})

test('motion rig follows parents, reorders safely and bakes undoable physics keys', async ({ page: p }) => {
  await studio(p)
  await click(p, 'circle')
  await p.locator('.motionRig summary').click()
  await field(p, 'Follow layer').selectOption('1')
  await expect(p.locator('[data-fall]')).toBeHidden()
  await click(p, 'lower')
  await click(p, 'export')
  const project = JSON.parse((await download(p, 'json')).toString())
  expect(project.layers[3].parent).toBe(1)
  await field(p, 'Follow layer').selectOption('')
  await click(p, 'fall')
  await expect(tool(p)).toContainText('editable keys')
  const keys = p.locator('.motionTrack').nth(1).locator('[data-keytime]')
  expect(await keys.count()).toBeGreaterThan(3)
  await click(p, 'undo')
  await expect(keys).toHaveCount(1)
  await click(p, 'redo')
  await click(p, 'save')
  await expect(tool(p)).toContainText('Project saved')
  await p.reload()
  await click(p, 'open')
  await expect(tool(p).locator('.motionTrack')).toHaveCount(5)
  expect(await keys.count()).toBeGreaterThan(3)
})

test('a queue renders independent snapshots, can cancel individual jobs and never uploads without setup', async ({ page: p }) => {
  await studio(p)
  await field(p, 'Seconds').selectOption('12')
  await field(p, 'Motion name').fill('Long')
  await click(p, 'export')
  await click(p, 'render')
  await field(p, 'Motion name').fill('Short')
  await field(p, 'Seconds').selectOption('1')
  await click(p, 'export')
  await field(p, 'Export resolution').selectOption('360')
  await click(p, 'render')
  const rows = tool(p).locator('.motionQueue section > div')
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText('Long.webm')
  await expect(rows.last()).toContainText('Short.webm')
  const cancel = rows.first().getByRole('button', { name: 'Cancel' })
  if (await cancel.isVisible()) {
    await cancel.click()
    await expect(rows.first()).toHaveAttribute('data-state', 'cancelled')
  }
  await expect(rows.last()).toHaveAttribute('data-state', 'ready', { timeout: 18000 })
  const video = new Input({ formats: ALL_FORMATS, source: new BufferSource(await download(p, 'download')) })
  expect(await video.computeDuration()).toBeCloseTo(1, 1)
  video.dispose()
  await click(p, 'export')
  await field(p, 'Frame interpolation').selectOption('2')
  await expect(tool(p).locator('[data-render]')).toHaveText('Set up fal')
  await click(p, 'render')
  await expect(p.locator('#settings')).toBeVisible()
  await expect(p.locator('#provider')).toHaveValue('fal')
  await expect(rows).toHaveCount(2)
})
