import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'

test.beforeEach(async ({ context }) => {
  // Never request models or make a paid submission during the ordinary browser suite.
  await context.route('https://**', (route) => route.abort())
})

test('speech starts locally, validates text, and keeps the script private when switching to the paid form', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('./#audio')
  await page.locator('#speech').click()
  const text = page.locator('#voiceText')
  await text.fill('...')
  await page.locator('#makeSpeech').click()
  await expect(page.locator('#voiceProgress')).toHaveText('Enter English words or numbers.')
  await text.fill('A private draft')
  await page.locator('#localVoice').selectOption('am_adam')
  await expect(page.locator('#desk')).toBeVisible()
  expect(await page.locator('#desk').evaluate((desk) => desk.scrollWidth - desk.clientWidth)).toBe(
    0,
  )
  await page.getByRole('link', { name: /Use fal/ }).click()
  await page.locator('#composeMedia').click()
  await expect(page.locator('.mediaStudio textarea[aria-label=Prompt]')).toHaveValue('')
  await page.getByRole('link', { name: /Use free speech/ }).click()
  await expect(text).toHaveValue('A private draft')
  await expect(page.locator('#localVoice')).toHaveValue('am_adam')
})

test('a blocked voice file produces an actionable error with no fallback to paid service', async ({
  page,
}) => {
  await page.addInitScript(() => {
    window.Worker = class {
      postMessage() {
        this.onmessage({
          data: { error: 'Could not get this tool ready. Check your connection and try again.' },
        })
      }
      terminate() {}
    }
  })
  const posts = []
  page.on('request', (req) => {
    if (req.method() === 'POST') posts.push(req.url())
  })
  await page.goto('./#speech')
  await page.locator('#voiceText').fill('Rain on the window')
  await page.locator('#makeSpeech').click()
  await expect(page.locator('#voiceProgress')).toContainText('Check your connection')
  await expect(page.locator('#makeSpeech')).toBeEnabled()
  await expect(page.locator('#voicePlayer')).toBeHidden()
  expect(posts).toEqual([])
})

test('stop and navigation release the active speech worker', async ({ page }) => {
  await page.addInitScript(() => {
    window.closedWorkers = 0
    window.Worker = class {
      postMessage() {
        this.onmessage({ data: { status: 'Checking the voice' } })
      }
      terminate() {
        window.closedWorkers++
      }
    }
  })
  await page.goto('./#speech')
  await page.locator('#voiceText').fill('Morning light')
  await page.locator('#makeSpeech').click()
  await expect(page.locator('#stopSpeech')).toBeVisible()
  await expect(page.locator('#voiceText')).toBeDisabled()
  await page.locator('#stopSpeech').click()
  await expect(page.locator('#voiceProgress')).toContainText('Stopped')
  await expect(page.locator('#makeSpeech')).toBeEnabled()
  await page.locator('#makeSpeech').click()
  await page.locator('aside [data-tool=image]').click()
  await expect(page.locator('#description')).toBeVisible()
  expect(await page.evaluate(() => window.closedWorkers)).toBe(2)
})

test('a returned PCM recording downloads and opens in the audio editor', async ({ page }) => {
  await page.addInitScript(() => {
    window.Worker = class {
      postMessage(job) {
        window.voiceJob = job
        const bytes = new ArrayBuffer(48044)
        const view = new DataView(bytes)
        const tag = (s, pos) =>
          Array.from(s).forEach((c, i) => view.setUint8(pos + i, c.charCodeAt(0)))
        tag('RIFF', 0)
        tag('WAVEfmt ', 8)
        tag('data', 36)
        for (const [index, value] of [
          [4, 48036],
          [16, 16],
          [24, 24000],
          [28, 48000],
          [40, 48000],
        ])
          view.setUint32(index, value, true)
        for (const [index, value] of [
          [20, 1],
          [22, 1],
          [32, 2],
          [34, 16],
        ])
          view.setUint16(index, value, true)
        this.onmessage({ data: { blob: new Blob([bytes], { type: 'audio/wav' }) } })
      }
      terminate() {}
    }
  })
  await page.goto('./#speech')
  await page.locator('#voiceText').fill('A small test')
  await page.locator('#voiceSpeed').press('ArrowRight')
  await page.locator('#makeSpeech').click()
  await expect(page.locator('#voicePlayer')).toBeVisible()
  expect(await page.evaluate(() => window.voiceJob)).toMatchObject({
    text: 'A small test',
    voice: 'af_heart',
    speed: 1.05,
    localFiles: false,
  })
  const download = page.waitForEvent('download')
  await page.locator('#downloadSpeech').click()
  expect((await readFile(await (await download).path())).length).toBe(48044)
  await page.locator('#trimSpeech').click()
  await expect(page.locator('#saveAudio')).toBeEnabled()
  await expect(page.locator('#endAt')).toHaveValue('1')
})
