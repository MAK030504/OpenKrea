// Deferred local inference check. Only call after building, when the shared
// model slot is available. No provider jobs, keys, or captured voices.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright'
import { launch } from './local-launch.mjs'

const { url, stop } = await launch()
let browser
try {
  browser = await chromium.launch({
    args: ['--disable-gpu'],
    ...(existsSync(chromium.executablePath()) ? {} : {channel:'chrome'}),
  })
  const page = await browser.newPage()
  const unexpected = []
  await page.route('**/*', (route) => {
    const req = route.request()
    const allowed = ['GET','HEAD'].includes(req.method()) &&
      (new URL(req.url()).hostname === '127.0.0.1' ||
        req.url().startsWith('https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231/voices/'))
    if (allowed) return route.continue()
    unexpected.push(new URL(req.url()).origin)
    return route.abort()
  })
  await page.goto(url+'#audio')
  for (const file of ['cmudict.dict','voices/af_heart.bin','onnx/model_quantized.onnx']) {
    assert(await page.evaluate(async (file) => (await fetch('/__models/kokoro/'+file, { method:'HEAD' })).ok, file),
      'Use the shared local speech files before running this check.')
  }
  async function generate(mode) {
    await page.locator('#voiceMode').selectOption(mode)
    await page.locator('#voiceText').fill('I opened the window.\nDo you hear the rain?')
    await page.locator('#voiceConsent').check()
    await page.locator('#makeSpeech').click()
    await page.locator('#makeSpeech:enabled').waitFor({timeout:180000})
    assert.equal(await page.locator('#voiceProgress').textContent(),'Ready to play')
    const clips = await page.locator('.voiceComparison audio:visible').evaluateAll(async (players) =>
      Promise.all(players.map(async (p) => {
        const bytes = await (await fetch(p.src)).arrayBuffer()
        const hash = await crypto.subtle.digest('SHA-256', bytes)
        const decoded = await new OfflineAudioContext(1,1,24000).decodeAudioData(bytes)
        return {
          hash: Array.from(new Uint8Array(hash)),
          duration: decoded.duration,
          audible: decoded.getChannelData(0).some((s) => Math.abs(s) > 0.02),
        }
      })))
    assert(clips.every((clip) => clip.duration > 1 && clip.audible))
    return clips
  }
  const designed = await generate('design')
  assert.equal(designed.length,2)
  assert.notDeepEqual(designed[0].hash,designed[1].hash)
  const dialogue = await generate('dialogue')
  assert.equal(dialogue.length,1)
  assert.notDeepEqual(dialogue[0].hash,designed[0].hash)
  assert.deepEqual(unexpected,[])
} finally {
  await browser?.close()
  stop()
}
