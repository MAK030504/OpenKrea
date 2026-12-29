// Use the packaged route and chosen files only. With --blender, install the actual
// downloaded add-on and check the edited pixels in an isolated Blender runtime.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { readFile, mkdir, mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { unzipSync, strFromU8 } from 'fflate'
import { launch } from './local-launch.mjs'
import { apps } from '../src/tools/hosts-archive.js'

const blender = process.argv.includes('--blender')
await mkdir('.observations', { recursive: true })
const tmp = await mkdtemp(join('.observations', 'host-test-'))
const run = (step) => {
  const args = ['tests/hosts-blender.py', tmp, step]
  const python = process.env.BLENDER_PYTHON
  execFileSync(python || 'uv',
    python ? args : ['run', '--no-project', '--python', '3.13', '--with', 'bpy==5.2.6', 'python', ...args],
    { stdio: 'inherit', env: { ...process.env, UV_CACHE_DIR: process.cwd() + '/.observations/cache' } })
}
const { url, stop } = await launch()
let browser
try {
  browser = await chromium.launch(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  const download = async (selector, file) => {
    const pending = page.waitForEvent('download')
    await page.locator(selector).click()
    const item = await pending
    await item.saveAs(join(tmp, file))
    return item.suggestedFilename()
  }
  await page.goto(url)
  await page.locator('#more').click()
  await page.locator('aside [data-tool="hosts"]').click()
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 })
    await page.locator('.hostDesk').waitFor()
    assert(await page.locator('#desk').evaluate((el) => el.scrollWidth <= el.clientWidth))
  }
  for (const app of apps.filter(item => item.id !== 'blender')) {
    await page.locator('.hostDesk button[data-id="' + app.id + '"]').click()
    assert.equal(await page.locator('.hostDesk [data-setup]').textContent(), app.setup)
    assert.equal(await download('[data-get]', 'check.zip'), 'openkrea-' + app.id + '.zip')
    const files = unzipSync(await readFile(join(tmp, 'check.zip')))
    assert.ok(files['openkrea_' + app.id.replaceAll('-', '_') + '/' + app.main]?.length)
  }
  const button = page.locator('.hostDesk button[data-id="blender"]')
  await button.click()
  assert.equal(await download('[data-get]', 'plugin.zip'), 'openkrea-blender.zip')
  const files = unzipSync(await readFile(join(tmp, 'plugin.zip')))
  assert.match(strFromU8(files['openkrea_blender/LICENSE-wuksoy.txt']), /Copyright .* Wuksoy/)
  assert.match(strFromU8(files['openkrea_blender/__init__.py']), /class OPENKREA_OT_import/)
  if (blender) {
    run('send')
    const chooser = page.waitForEvent('filechooser')
    await page.locator('[data-take-file]').click()
    await (await chooser).setFiles(join(tmp, 'selection.png'))
    await page.getByText('160 × 96', { exact: true }).waitFor()
    await page.locator('#aspect').selectOption('1:1')
    await page.getByText('96 × 96', { exact: true }).waitFor()
    await download('#exportArt', 'edit.png')
    run('return')
  }
  assert.deepEqual(errors, [])
  console.log(blender ? 'Blender add-on installed, texture edited and packed.' : 'Desktop apps route and installer verified.')
} finally {
  await browser?.close()
  stop()
  await rm(tmp, { recursive: true, force: true })
}
