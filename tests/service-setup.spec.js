import { expect, test } from '@playwright/test'

const origin = 'http://127.0.0.1:47363'
const token = 'launch-session'
async function setup(page, desktop, { error = false, never = false } = {}) {
  const post = []
  const visits = []
  let opening = desktop === 'opening'
  const status = {
    models: [],
    providers: [],
    comfy: false,
    desktop,
    unified: true,
    memoryGB: 24,
    diskGB: 24,
    gpu: 'Example',
  }
  await page.addInitScript(
    (session) => {
      window.__OPEN_STUDIO__ = session
    },
    { origin, token },
  )
  await page.route(origin + '/**', async (route) => {
    const req = route.request()
    expect(req.headers().authorization).toBe('Bearer ' + token)
    if (req.url() === origin + '/status') {
      visits.push(req.method())
      if (opening && !never && visits.length >= 3) {
        status.comfy = true
        status.models = ['Z-Image Turbo']
        status.providers = ['comfyui']
        status.recommendation = {
          id: 'z-image',
          name: 'Z-Image Turbo',
          gb: 12.2,
          license: 'Apache-2.0',
          installed: true,
          url: 'https://huggingface.co/Comfy-Org/Z-Image-Turbo',
        }
        delete status.desktop
      }
      return route.fulfill({ json: status })
    }
    post.push(req.postDataJSON())
    expect(req.url()).toBe(origin + '/start-comfy')
    expect(req.method()).toBe('POST')
    if (error) return route.fulfill({ status: 409, json: { error: 'private-technical-details' } })
    opening = true
    status.desktop = 'opening'
    return route.fulfill({ json: { desktop: 'opening' } })
  })
  await page.goto('./#image?setup=auto')
  await expect(page.locator('#modelConnection')).toHaveText('Local app connected')
  return { post, visits }
}

test('Launch waits for a click and then checks for the image service every two seconds', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const { post, visits } = await setup(page, 'start')
  await expect(page.locator('#startService')).toBeVisible()
  await expect(page.locator('#getService')).toBeHidden()
  await expect(page.locator('#modelAdvanced')).not.toHaveAttribute('open')
  expect(post).toEqual([])
  await page.locator('#startService').click()
  await expect(page.locator('#nextTitle')).toContainText('Opening')
  await expect(page.locator('#startService')).toBeHidden()
  await expect(page.locator('#checkModel')).toBeHidden()
  await expect.poll(() => post.length).toBe(1)
  await page.waitForTimeout(1100)
  expect(visits).toHaveLength(1)
  await expect(page.locator('#useModel')).toHaveText('Use Z-Image Turbo', { timeout: 8500 })
  expect(visits).toEqual(['GET', 'GET', 'GET'])
  expect(post).toEqual([{}])
  await page.locator('#useModel').click()
  await expect(page.locator('#currentModel')).toHaveText('Z-Image Turbo')
})

for (const [state, copy] of [
  ['install', 'Install the image service'],
  ['manual', 'Open the image service'],
  ['restart', 'Reopen the studio'],
])
  test(
    'Offline launcher shows ' + state + ' guidance without starting a service',
    async ({ page }) => {
      const { post } = await setup(page, state)
      await expect(page.locator('#nextTitle')).toHaveText(copy)
      await expect(page.locator('#startService')).toBeHidden()
      await expect(page.locator('#checkModel')).toBeVisible()
      if (state === 'install') {
        await expect(page.locator('#getService')).toBeVisible()
        await expect(page.locator('#getService')).toHaveAttribute(
          'href',
          'https://www.comfy.org/download',
        )
      } else await expect(page.locator('#getService')).toBeHidden()
      await page.locator('#quickPixel').click()
      await expect(page.locator('#getService')).toBeHidden()
      await expect(page.locator('#startService')).toBeHidden()
      expect(post).toEqual([])
    },
  )

test('A refused service launch can be retried and hides private errors', async ({ page }) => {
  const { post } = await setup(page, 'start', { error: true })
  await page.locator('#startService').click()
  await expect(page.locator('#modelFeedback')).toContainText('Open ComfyUI Desktop yourself')
  await expect(page.locator('#startService')).toBeVisible()
  await expect(page.locator('#settings')).not.toContainText('private-technical-details')
  expect(post).toEqual([{}])
})

test('An already opening service times out and stops polling without issuing a second start', async ({
  page,
}) => {
  await page.clock.install()
  const { post, visits } = await setup(page, 'opening', { never: true })
  await expect(page.locator('#nextTitle')).toContainText('Opening')
  await page.clock.fastForward(61_000)
  await expect(page.locator('#nextTitle')).toContainText('taking longer')
  await expect(page.locator('#checkModel')).toBeVisible()
  const count = visits.length
  await page.clock.fastForward(15_000)
  expect(visits).toHaveLength(count)
  expect(post).toEqual([])
})
