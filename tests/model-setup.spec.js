import { test, expect } from '@playwright/test'

const token = 'private-test-launcher-token'
const origin = 'http://127.0.0.1:43876'
const file = 'sd_xl_base_1.0.safetensors'
async function launcher(page, extra = {}) {
  const state = {
    gpu: 'Fixture',
    vramGB: 8,
    memoryGB: 16,
    diskGB: 20,
    providers: ['comfyui', 'fal'],
    comfy: true,
    models: [file],
    ...extra,
  }
  const calls = []
  const image = await page.evaluate(() => document.createElement('canvas').toDataURL())
  await page.addInitScript(
    (cfg) => {
      window.__OPEN_STUDIO__ = Object.freeze(cfg)
    },
    { token, origin },
  )
  await page.route(origin + '/**', async (route) => {
    const req = route.request()
    expect(req.headers().authorization).toBe('Bearer ' + token)
    if (req.url() === origin + '/status') return route.fulfill({ json: state })
    calls.push(req.postDataJSON())
    if (req.url() === origin + '/install') {
      state.models = [file]
      state.recommendation.installed = true
      return route.fulfill({ json: {} })
    }
    expect(req.url()).toBe(origin + '/generate')
    return route.fulfill({ json: { image } })
  })
  return calls
}

test('phone setup hides technical options and links to working browser and Colab tools', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./#image?setup=auto')
  await expect(page.locator('#automaticChoice')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('#modelConnection')).toHaveText('Browser ready')
  await expect(page.locator('#guidedName')).toHaveText('Browser filters')
  for (const id of [
    'token',
    'provider',
    'friendlyModel',
    'checkpoint',
    'setupHelp',
    'downloadReview',
  ])
    await expect(page.locator('#' + id)).toBeHidden()
  expect(await page.locator('#settings').innerText()).not.toMatch(
    /npm |token|127\.0\.0\.1|safetensors/,
  )
  await expect(page.locator('#getLocal')).toHaveAttribute(
    'href',
    'https://github.com/imagine-art/OpenKrea/releases/latest',
  )
  await page.locator('#useNotebook').click()
  await expect(page.locator('#colabDialog')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.locator('#pickModel').click()
  await page.locator('#useModel').click()
  await expect(page.locator('#live')).toBeVisible()
  await expect(page.locator('#filters')).toBeVisible()
})

test('launcher pairs in memory on a dynamic port and renders with the best fitting installed model', async ({
  page,
}) => {
  const calls = await launcher(page)
  await page.goto('./#image')
  await expect(page.locator('#currentModel')).toHaveText('SDXL Base')
  await page.locator('#pickModel').click()
  await expect(page.locator('#modelConnection')).toHaveText('Local app connected')
  await expect(page.locator('#guidedName')).toHaveText('SDXL Base')
  await expect(page.locator('#getLocal')).toBeHidden()
  expect(
    await page.evaluate(() => [
      window.__OPEN_STUDIO__,
      document.querySelector('#token').value,
      JSON.stringify([localStorage, sessionStorage]),
    ]),
  ).toEqual([undefined, '', expect.not.stringContaining(token)])
  await page.locator('#useModel').click()
  await page.locator('#description').fill('Willow')
  await page.locator('#submit').click()
  await expect(page.locator('#imageHistory article')).toHaveCount(1)
  expect(calls).toEqual([
    expect.objectContaining({ provider: 'comfyui', model: file, width: 1024, prompt: 'Willow' }),
  ])
})
test('automatic on limited hardware stays free and choosing a paid model still requires confirmation', async ({
  page,
}) => {
  const calls = await launcher(page, { vramGB: 2 })
  await page.goto('./#image?setup=manual')
  await expect(page.locator('#modelConnection')).toHaveText('Local app connected')
  await expect(page.locator('#manualChoice')).toHaveAttribute('aria-pressed', 'true')
  await page.locator('#friendlyModel').selectOption('sdxl')
  await expect(page.locator('#nextTitle')).toContainText('more memory')
  await expect(page.locator('#useModel')).toBeHidden()
  await page.locator('#automaticChoice').click()
  await expect(page.locator('#guidedName')).toHaveText('Browser filters')
  await page.locator('#manualChoice').click()
  await page.locator('#friendlyModel').selectOption('fal')
  await expect(page.locator('#modelSummary')).toContainText('may charge')
  await page.locator('#useModel').click()
  await page.locator('#description').fill('Desert')
  await page.locator('#submit').click()
  await expect(page.locator('#bill')).toBeVisible()
  await page.locator('#cancel').click()
  expect(calls).toEqual([])
})
test('a missing compatible model requires review and consent before the mock download', async ({
  page,
}) => {
  const calls = await launcher(page, {
    models: [],
    recommendation: {
      id: 'sdxl',
      name: file,
      gb: 7,
      installed: false,
      license: 'Fixture',
      url: 'https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0',
    },
  })
  await page.goto('./#image?setup=auto')
  await expect(page.locator('#reviewInstall')).toBeVisible()
  await expect(page.locator('#downloadReview')).toBeHidden()
  await page.locator('#reviewInstall').click()
  await expect(page.locator('#downloadName')).toContainText('7 GB')
  await expect(page.locator('#install')).toBeDisabled()
  await page.locator('#consent').check()
  await page.locator('#manualChoice').click()
  await page.locator('#automaticChoice').click()
  await page.locator('#reviewInstall').click()
  await expect(page.locator('#consent')).not.toBeChecked()
  expect(calls).toEqual([])
  await page.locator('#consent').check()
  await page.locator('#install').click()
  await expect(page.locator('#guidedName')).toHaveText('SDXL Base')
  await page.locator('#useModel').click()
  await expect(page.locator('#currentModel')).toHaveText('SDXL Base')
  expect(calls).toEqual([{ id: 'sdxl', acceptLicense: true }])
})
test('a failed launcher connection leaves browser tools usable and gives a recovery hint', async ({
  page,
}) => {
  await page.addInitScript(
    (cfg) => {
      window.__OPEN_STUDIO__ = cfg
    },
    { origin, token },
  )
  await page.route(origin + '/**', (route) =>
    route.fulfill({ status: 403, json: { error: 'denied' } }),
  )
  await page.goto('./#image?setup=auto')
  await expect(page.locator('#modelFeedback')).toContainText('Reopen the local app')
  await page.locator('#useModel').click()
  await expect(page.locator('#filters')).toBeVisible()
})
