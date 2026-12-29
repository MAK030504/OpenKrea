import { test, expect } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { Input, BufferSource, ALL_FORMATS } from 'mediabunny'
import { wav } from '../src/tools/wave-file.js'

const track = (p) => p.locator('.motionAudio')
const button = (p, id) => p.locator('.motionStudio [data-' + id + ']')
const field = (p, name) => p.getByLabel(name, { exact: true })
const status = (p) => p.locator('.motionFoot [role=status]')
async function fixture() {
  // One second of deterministic broadband noise between two silent intervals.
  const samples = new Float32Array(48000)
  let seed = 48
  for (let i = 4800; i < 38400; i++) {
    seed = (seed * 16807) % 2147483647
    samples[i] = (seed / 2147483647 - 0.5) * 0.6
  }
  const file = wav(
    {
      sampleRate: 48000,
      numberOfChannels: 1,
      length: samples.length,
      getChannelData: () => samples,
    },
    0,
    1,
    1,
    false,
  )
  return {
    name: 'sample.wav',
    mimeType: 'audio/wav',
    buffer: Buffer.from(await file.arrayBuffer()),
  }
}
async function studio(p) {
  await p.goto('./#motion-studio')
  await expect(status(p)).toContainText('24 fps')
}
async function upload(p) {
  await field(p, 'Audio recording').setInputFiles(await fixture())
  await expect(track(p)).toContainText('sample.wav')
  await expect(p.locator('.laneWave canvas').first()).toBeAttached()
}
async function download(p, id) {
  const file = p.waitForEvent('download')
  await button(p, id).click()
  return readFile(await (await file).path())
}
async function importAudio(p) {
  await studio(p)
  await field(p, 'Seconds').selectOption('1')
  await upload(p)
  for (const [id, value] of [
    ['Audio in', '.25'],
    ['Audio out', '.65'],
    ['Audio offset', '.3'],
  ]) {
    await field(p, id).fill(value)
    await field(p, id).press('Tab')
  }
  await field(p, 'Audio volume').fill('50')
  await expect(track(p)).toContainText('0.40 s in video')
}
async function inspect(p, bytes) {
  const data = await p.evaluate(async (encoded) => {
    const source = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
    const audio = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(source.buffer)
    const channel = audio.getChannelData(0)
    function rms(a, b) {
      const x = channel.slice(a * audio.sampleRate, b * audio.sampleRate)
      return Math.sqrt(x.reduce((sum, v) => sum + v * v, 0) / x.length)
    }
    return [audio.duration, rms(0.05, 0.2), rms(0.4, 0.6), rms(0.8, 0.95)]
  }, bytes.toString('base64'))
  expect(data[0]).toBeGreaterThan(0.95)
  expect(data[0]).toBeLessThan(1.09)
  expect(data[1]).toBeLessThan(0.005)
  expect(data[2]).toBeGreaterThan(0.05)
  expect(data[2]).toBeLessThan(0.115)
  expect(data[3]).toBeLessThan(0.005)
}
test.beforeEach(async ({ page, baseURL }) => {
  await page.route('**/*', (r) =>
    r.request().url().startsWith(baseURL) ? r.continue() : r.abort(),
  )
})
for (const format of ['webm', 'mp4'])
  test(
    (format === 'mp4' ? 'MP4 or its explicit WebM fallback' : 'WebM') +
      ' contains decoded audio at the expected position and volume',
    async ({ page: p }) => {
      await importAudio(p)
      // Linux Chromium may offer H.264 video without an AAC encoder. Probe the
      // fixture's exact configuration independently of the export result.
      const needsFallback =
        format === 'mp4' &&
        !(await p.evaluate(async () => {
          const support = await AudioEncoder.isConfigSupported({
            codec: 'mp4a.40.2',
            numberOfChannels: 1,
            sampleRate: 48000,
            bitrate: 128000,
          })
          return support.supported
        }))
      await button(p, 'export').click()
      await expect(field(p, 'Include audio')).toBeChecked()
      await field(p, 'Video format').selectOption(format)
      await field(p, 'Export resolution').selectOption('360')
      await button(p, 'render').click()
      if (needsFallback) {
        await expect(status(p)).toContainText('AAC audio encoding is unavailable. Choose WebM')
        await expect(p.locator('.motionReady')).toBeHidden()
        await button(p, 'export').click()
        await expect(field(p, 'Include audio')).toBeChecked()
        await field(p, 'Video format').selectOption('webm')
        await button(p, 'render').click()
      }
      const rendered = needsFallback ? 'webm' : format
      await expect(status(p)).toContainText('Ready · ' + rendered.toUpperCase(), { timeout: 11000 })
      const bytes = await download(p, 'download')
      const video = new Input({ formats: ALL_FORMATS, source: new BufferSource(bytes) })
      const audio = await video.getPrimaryAudioTrack()
      expect(await audio.getCodec()).toBe(rendered === 'mp4' ? 'aac' : 'opus')
      expect(await audio.getSampleRate()).toBe(48000)
      expect(await video.getPrimaryVideoTrack()).toBeTruthy()
      video.dispose()
      await inspect(p, bytes)
      await button(p, 'remove-audio').click()
      await expect(p.locator('.motionReady')).toBeHidden()
    },
  )
test('phone waveform, Web Audio clock, WAV, undo, storage and portable project preserve the mix', async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 })
  await importAudio(p)
  await expect(field(p, 'Audio waveform')).toBeVisible()
  await p.locator('.laneWave').click({ position: { x: 90, y: 20 } })
  expect(+(await field(p, 'Playhead').inputValue())).toBeGreaterThan(0)
  await button(p, 'play').click()
  await expect(button(p, 'play')).toHaveText('Pause')
  await expect.poll(async () => +(await field(p, 'Playhead').inputValue())).toBeGreaterThan(400)
  await button(p, 'play').click()
  const bytes = await download(p, 'audio-wav')
  await inspect(p, bytes)
  await button(p, 'save').click()
  await expect(status(p)).toContainText('Project saved')
  await button(p, 'export').click()
  const json = await download(p, 'json')
  const recording = JSON.parse(json.toString()).audio
  expect(recording.src).toMatch(/^data:audio\/wav;base64,/)
  expect(recording).toMatchObject({ start: 0.25, end: 0.65, offset: 0.3, volume: 50 })
  await button(p, 'remove-audio').click()
  await expect(track(p)).toContainText('Add audio')
  await button(p, 'undo').click()
  await expect(field(p, 'Audio offset')).toHaveValue('0.3')
  await p.reload()
  await button(p, 'open').click()
  await expect(field(p, 'Audio volume')).toHaveValue('50')
  await button(p, 'remove-audio').click()
  await p
    .locator('[type=file][data-file]')
    .setInputFiles({ name: 'with-audio.json', mimeType: 'application/json', buffer: json })
  await expect(track(p)).toContainText('sample.wav')
  expect((await download(p, 'audio-wav')).equals(bytes)).toBe(true)
  expect(await p.locator('#desk').evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0)
})
test('microphone is only requested on record and its stream stops on use and navigation', async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    window.streamRequests = []
    navigator.mediaDevices.getUserMedia = async (constraints) => {
      const ctx = new AudioContext()
      await ctx.resume()
      const destination = ctx.createMediaStreamDestination()
      const sample = ctx.createBuffer(1, 48000, 48000)
      sample.getChannelData(0).forEach((_, i, a) => {
        a[i] = (Math.random() - 0.5) * 0.1
      })
      const source = ctx.createBufferSource()
      source.buffer = sample
      source.loop = true
      source.connect(destination)
      source.start()
      const stream = destination.stream
      window.streamRequests.push({ constraints, stream, ctx, source, destination })
      return stream
    }
  })
  await studio(p)
  expect(await p.evaluate(() => streamRequests.length)).toBe(0)
  await button(p, 'record').click()
  await expect(button(p, 'use')).toBeEnabled()
  await p.waitForTimeout(700)
  await button(p, 'use').click()
  await expect(track(p)).toContainText('Microphone recording')
  expect(await p.evaluate(() => streamRequests[0].stream.getTracks()[0].readyState)).toBe('ended')
  await button(p, 'record').click()
  await expect(button(p, 'use')).toBeEnabled()
  await p.goto('./#home')
  await expect(p.locator('#hero')).toBeVisible()
  expect(await p.evaluate(() => streamRequests[1].stream.getTracks()[0].readyState)).toBe('ended')
})
test('Audio tool hands a trimmed selection to the current Motion project', async ({ page: p }) => {
  await studio(p)
  await field(p, 'Motion name').fill('Narration test')
  await p.goto('./#audio')
  await p.locator('#soundFile').setInputFiles(await fixture())
  await expect(p.locator('#toMotion')).toBeEnabled()
  await p.locator('#startAt').fill('0.10')
  await p.locator('#endAt').fill('0.90')
  await p.locator('#toMotion').click()
  await expect(track(p)).toContainText('Audio selection')
  await expect(field(p, 'Motion name')).toHaveValue('Narration test')
  await expect(field(p, 'Audio out')).toHaveValue('0.8')
})
test('a missing audio encoder blocks rendering unless silent output is explicitly selected', async ({
  page: p,
}) => {
  await p.addInitScript(() => {
    Object.defineProperty(window, 'AudioEncoder', { value: undefined, configurable: true })
  })
  await importAudio(p)
  await button(p, 'export').click()
  await field(p, 'Export resolution').selectOption('360')
  await button(p, 'render').click()
  await expect(status(p)).toContainText('Opus audio encoding is unavailable')
  await button(p, 'export').click()
  await field(p, 'Include audio').uncheck()
  await button(p, 'render').click()
  await expect(status(p)).toContainText('Ready')
  const media = new Input({
    formats: ALL_FORMATS,
    source: new BufferSource(await download(p, 'download')),
  })
  expect(await media.getPrimaryAudioTrack()).toBeNull()
  expect(await media.getPrimaryVideoTrack()).toBeTruthy()
  media.dispose()
})

test('Video Editor can cancel, retry and trim a Motion soundtrack with its picture', async ({
  page: p,
}) => {
  await importAudio(p)
  await button(p, 'export').click()
  await field(p, 'Video format').selectOption('webm')
  await field(p, 'Export resolution').selectOption('360')
  await button(p, 'render').click()
  await expect(status(p)).toContainText('Ready · WEBM', { timeout: 11000 })
  const buffer = await download(p, 'download')
  await p.goto('./#video-editor')
  await field(p, 'Choose video').setInputFiles({
    name: 'motion.webm',
    mimeType: 'video/webm',
    buffer,
  })
  const state = p.locator('.movieProps [role=status]')
  await expect(state).toContainText('Ready · ')
  await p.locator('[name=start]').fill('0.25')
  await p.locator('[name=end]').fill('0.85')
  await p.locator('[data-export]').click()
  await p.locator('[data-cancel]').click()
  await expect(state).toHaveText('Render cancelled.')
  await expect(p.locator('[data-download]')).toBeHidden()
  for (const muted of [false, true]) {
    await p.locator('[name=mute]').setChecked(muted)
    await p.locator('[data-export]').click()
    await expect(state).toContainText('Ready · ', { timeout: 12000 })
    const download = p.waitForEvent('download')
    await p.locator('[data-download]').click()
    const bytes = await readFile(await (await download).path())
    const input = new Input({ formats: ALL_FORMATS, source: new BufferSource(bytes) })
    const video = await input.getPrimaryVideoTrack()
    expect((await video.computePacketStats()).packetCount).toBe(15)
    expect(await input.computeDuration()).toBeCloseTo(0.6, 1)
    const audio = await input.getPrimaryAudioTrack()
    if (muted) expect(audio).toBeNull()
    else {
      expect(await audio.getCodec()).toBe('opus')
      const rms = await p.evaluate(async (encoded) => {
        const source = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
        const audio = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(source.buffer)
        const channel = audio.getChannelData(0)
        return [0.1, 0.5].map((time) => {
          const section = channel.slice(time * audio.sampleRate, (time + 0.07) * audio.sampleRate)
          return Math.sqrt(section.reduce((sum, v) => sum + v * v, 0) / section.length)
        })
      }, bytes.toString('base64'))
      expect(rms[0]).toBeGreaterThan(0.045)
      expect(rms[1]).toBeLessThan(0.005)
    }
    input.dispose()
  }
})

test('Template handoff excludes recordings and restores the local mix on review', async ({
  page: p,
}) => {
  await importAudio(p)
  await button(p, 'library').click()
  await p.locator('.templateLibrary summary').click()
  const packet = JSON.parse((await download(p, 'save-request')).toString())
  expect(packet.project.audio).toBeUndefined()
  expect(JSON.stringify(packet)).not.toContain('sample.wav')
  packet.project.name = 'Adjusted'
  await p
    .locator('[data-return-file]')
    .setInputFiles({
      name: 'adjusted.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(packet)),
    })
  await button(p, 'use-template').click()
  await expect(field(p, 'Motion name')).toHaveValue('Adjusted')
  await expect(track(p)).toContainText('sample.wav')
  await expect(track(p)).toContainText('0.40 s in video')
})
