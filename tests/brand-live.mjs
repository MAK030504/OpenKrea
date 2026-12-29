// A real browser import from this project's own published page. No third-party
// brand, browser account, or separate remote logo permission is required.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium, expect } from '@playwright/test'
import { preview } from 'vite'

const site = 'https://imagine-art.github.io/OpenKrea/'
const directory = new URL('../docs/runs/brand/', import.meta.url)
const proof = (name) => new URL(name, directory)
const sha = (data) => createHash('sha256').update(data).digest('hex')
const logo = await readFile(new URL('../docs/brand/mark.png', import.meta.url))

async function capture() {
  const server = await preview({ preview: { port: 0, host: '127.0.0.1', open: false } })
  let browser
  try {
    const address = 'http://127.0.0.1:' + server.httpServer.address().port
    browser = await chromium.launch({
      ...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
    })
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const external = []
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))
    await page.route('**/*', (route) => {
      const req = route.request()
      const url = req.url()
      if (url.startsWith(address + '/')) return route.continue()
      if (!url.startsWith(site) || req.method() !== 'GET') return route.abort()
      const headers = req.headers()
      if (headers.cookie || headers.authorization || headers.referer)
        errors.push('The browser sent private headers.')
      external.push(url)
      return route.continue()
    })
    await page.goto(address + '/#ads')
    await page.locator('#brandWebsite').click()
    await page.locator('.brandImport [type=url]').fill(site)
    assert.deepEqual(external, [])
    const reply = page.waitForResponse((res) => res.url() === site)
    await page.locator('[data-read]').click()
    const html = await reply
    assert.equal(html.status(), 200)
    await page.locator('[data-review]:visible').waitFor({ timeout: 16000 })
    assert.equal(await page.locator('[data-field=brand]').inputValue(), 'OpenKrea')
    assert.deepEqual(external, [site])
    const icon = await page.locator('[data-address]').innerText()
    assert(icon.startsWith(site + 'assets/mark-') && icon.endsWith('.png'))
    const response = page.waitForResponse((res) => res.url() === icon)
    await page.locator('[data-logo-read]').click()
    const mark = await response
    assert.equal(mark.status(), 200)
    assert.equal(sha(await mark.body()), sha(logo))
    await page.locator('.brandImport img:visible').waitFor()
    await page.locator('.brandImport img').evaluate((el) => el.decode())
    const screen = await page.screenshot()
    await page.locator('[data-apply]').click()
    await page.locator('[data-store]').click()
    await page.locator('.kitDesk [role=status]').filter({ hasText: /saved/i }).waitFor()
    await page.reload()
    await expect(page.locator('.kitForm [name=brand]')).toHaveValue('OpenKrea')
    await expect(page.locator('.kitForm [name=accent]')).toHaveValue('#4aaeff')
    assert.deepEqual(external, [site, icon])
    assert.deepEqual(errors, [])
    const receipt = {
      timestamp: new Date().toISOString(),
      site,
      icon,
      brand: 'OpenKrea',
      accent: '#4aaeff',
      sha256: sha(logo),
      requests: external.length,
    }
    await mkdir(directory, { recursive: true })
    await writeFile(proof('website.png'), screen)
    await writeFile(proof('receipt.json'), JSON.stringify(receipt, null, 2) + '\n')
  } finally {
    await browser?.close()
    await new Promise((resolve) => server.httpServer.close(resolve))
  }
}
if (process.argv.includes('--capture')) await capture()
const receipt = JSON.parse(await readFile(proof('receipt.json'), 'utf8'))
assert.equal(receipt.site, site)
assert.equal(receipt.brand, 'OpenKrea')
assert.equal(receipt.requests, 2)
assert.equal(receipt.sha256, sha(logo))
assert((await readFile(proof('website.png'))).length > 10000)
console.log('Verified a logo and palette import from the OpenKrea site.')
