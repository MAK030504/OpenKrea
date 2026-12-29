import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

async function upload(page, button, w, h) {
  const data = await page.evaluate(([width, height]) => {
    const c = document.createElement('canvas')
    c.width = c.height = 200
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#147abb'
    ctx.fillRect(100 - width / 2, 100 - height / 2, width, height)
    return c.toDataURL().split(',')[1]
  }, [w, h])
  const pending = page.waitForEvent('filechooser')
  await button.click()
  await (await pending).setFiles({ name: 'view.png', mimeType: 'image/png', buffer: Buffer.from(data, 'base64') })
}

async function exported(page, type) {
  const ready = page.waitForEvent('download')
  await page.locator('[data-export-mesh=' + type + ']').click()
  return readFile(await (await ready).path())
}

for (const width of [1440, 390]) {
  test('build an editable solid with three views at ' + width, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 390 ? 844 : 900 })
    await page.goto('./#mesh')
    await expect(page.locator('#meshInfo')).toContainText('triangles')
    await upload(page, page.locator('#meshSubmit'), 120, 162)
    await expect(page.locator('#meshInfo')).toContainText('200 × 200')
    await page.locator('#meshCells').selectOption('64')
    await expect(page.locator('#meshInfo')).toContainText('8,192 triangles')
    await page.locator('#meshViews summary').click()
    await upload(page, page.getByText('Upload right', { exact: true }), 64, 162)
    await expect(page.locator('#meshMode')).toHaveText('Multi-view mesh')
    await upload(page, page.getByText('Upload top', { exact: true }), 120, 64)
    await expect(page.locator('[data-view=top] img')).toBeVisible()
    await page.locator('#meshMetal').fill('60')
    await page.locator('#meshMatte').fill('22')
    await page.locator('#meshAngle').fill('45')
    await page.locator('#meshUndo').click()
    await expect(page.locator('#meshAngle')).toHaveValue('0')
    await page.locator('#meshRedo').click()
    await page.locator('#meshSave').click()
    await expect(page.locator('#meshInfo')).toContainText('Project saved')
    await page.reload()
    await page.locator('#meshOpen').click()
    await expect(page.locator('#meshAngle')).toHaveValue('45')
    await expect(page.locator('#meshMode')).toHaveText('Multi-view mesh')
    const glb = await exported(page, 'GLB')
    const json = JSON.parse(glb.toString('utf8', 20, 20 + glb.readUInt32LE(12)))
    const faces = json.accessors[json.meshes[0].primitives[0].indices].count / 3
    expect(faces).toBeGreaterThan(50)
    expect(faces).toBeLessThanOrEqual(8192)
    expect(json.materials[0].pbrMetallicRoughness).toMatchObject({ metallicFactor: 0.6, roughnessFactor: 0.22 })
    expect(json.images[0].bufferView).toBeGreaterThanOrEqual(0)
    const stl = await exported(page, 'STL')
    expect(stl.readUInt32LE(80)).toBe(faces)
    expect(stl.length).toBe(84 + 50 * faces)
    await page.locator('#toMesh').fill('SUN')
    await page.locator('#meshLetters').click()
    await expect(page.locator('#meshMode')).toHaveText('Solid outline')
    await expect(page.locator('#meshInfo')).toContainText('1024 × 400')
    expect((await exported(page, 'STL')).readUInt32LE(80)).toBeGreaterThan(0)
    expect(await page.locator('#desk').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
  })
}

test('re-pose a linked Realtime layer without duplicating it', async ({ page }) => {
  await page.goto('./#3d')
  await expect(page.locator('#meshInfo')).toContainText('triangles')
  await page.locator('#meshAngle').fill('24')
  await page.locator('#meshLive').click()
  const edit = page.getByRole('button', { name: 'Edit 3D view' })
  await expect(edit).toBeVisible()
  const layers = page.locator('#layerList option')
  const before = await layers.count()
  await edit.click()
  await expect(page.locator('#meshAngle')).toHaveValue('24')
  await page.locator('#meshAngle').fill('-36')
  await page.locator('#meshLive').click()
  await expect(edit).toBeVisible()
  await expect(layers).toHaveCount(before)
  await edit.click()
  await expect(page.locator('#meshAngle')).toHaveValue('-36')
})
