// Reads the last verified output unless explicitly asked to perform local inference.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const folder = new URL('../docs/runs/speech/', import.meta.url)
const output = (file) => new URL(file, folder)
const digest = (data) => createHash('sha256').update(data).digest('hex')
const text =
  'A little blue teapot sits beside the window. Outside, the first lemons are ready to pick.'
const timeout = 3 * 60 * 1000

function duration(wav) {
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.toString('ascii', 8, 12), 'WAVE')
  assert.equal(wav.readUInt32LE(4), wav.length - 8)
  assert.equal(wav.readUInt16LE(20), 1)
  assert.equal(wav.readUInt16LE(22), 1)
  assert.equal(wav.readUInt32LE(24), 24000)
  assert.equal(wav.readUInt16LE(34), 16)
  assert.equal(wav.readUInt32LE(40), wav.length - 44)
  let energy = 0
  for (let at = 44; at < wav.length; at += 2) energy += (wav.readInt16LE(at) / 32768) ** 2
  assert(Math.sqrt((energy * 2) / (wav.length - 44)) > 0.001)
  const seconds = (wav.length - 44) / 48000
  assert(seconds > 1 && seconds < 45)
  return seconds
}
async function capture() {
  const { launch } = await import('./local-launch.mjs')
  const { url, stop } = await launch()
  let browser
  try {
    browser = await chromium.launch({
      ...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
      args: [
        '--disable-gpu',
        '--no-proxy-server',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
      ],
    })
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const failures = []
    page.on('pageerror', (error) => failures.push(error.message))
    page.context().on('request', (req) => {
      const remote = new URL(req.url())
      if (
        req.method() === 'POST' ||
        (remote.protocol.startsWith('http') && remote.hostname !== '127.0.0.1')
      ) {
        failures.push('Unexpected request ' + remote.origin)
      }
    })
    await page.goto(url + '#audio')
    const files = ['cmudict.dict', 'voices/af_heart.bin', 'onnx/model_quantized.onnx']
    const stored = await page.evaluate(
      (paths) =>
        Promise.all(
          paths.map(
            async (path) => (await fetch('/__models/kokoro/' + path, { method: 'HEAD' })).ok,
          ),
        ),
      files,
    )
    assert(stored.every(Boolean), 'The launcher must have all three shared speech assets.')
    await page.locator('#speech').click()
    await page.locator('#voiceText').fill(text)
    const started = performance.now()
    await page.locator('#makeSpeech').click()
    await page.locator('#makeSpeech:enabled').waitFor({ timeout })
    const seconds = (performance.now() - started) / 1000
    assert.equal(await page.locator('#voiceProgress').textContent(), 'Ready to play')
    const player = page.locator('#voicePlayer')
    await player.evaluate(async (el) => {
      await el.play()
      await new Promise((resolve, reject) => {
        const deadline = setTimeout(() => reject(Error('Playback did not finish')), 45_000)
        el.onended = () => {
          clearTimeout(deadline)
          resolve()
        }
      })
      if (!el.ended || el.currentTime < 1) throw Error('Playback stopped prematurely.')
    })
    const screenshot = await page.screenshot()
    const download = page.waitForEvent('download')
    await page.locator('#downloadSpeech').click()
    const wav = await readFile(await (await download).path())
    const length = duration(wav)
    await page.locator('#trimSpeech').click()
    await page.locator('#saveAudio:enabled').waitFor()
    assert(Math.abs(Number(await page.locator('#endAt').inputValue()) - length) < 0.01)
    assert.deepEqual(failures, [])
    const receipt = {
      timestamp: new Date().toISOString(),
      model: 'Kokoro-82M v1.0 quantized ONNX',
      license: 'Apache-2.0',
      text,
      voice: 'Heart',
      seconds,
      duration: length,
      playback: 'completed',
      sha256: digest(wav),
    }
    await mkdir(folder, { recursive: true })
    await writeFile(output('output.wav'), wav)
    await writeFile(output('screen.png'), screenshot)
    await writeFile(output('receipt.json'), JSON.stringify(receipt, null, 2) + '\n')
  } finally {
    await browser?.close()
    stop()
  }
}
if (process.argv[2] === '--capture') await capture()
const receipt = JSON.parse(await readFile(output('receipt.json'), 'utf8'))
const wav = await readFile(output('output.wav'))
assert.equal(receipt.model, 'Kokoro-82M v1.0 quantized ONNX')
assert.equal(receipt.license, 'Apache-2.0')
assert.equal(receipt.text, text)
assert.equal(receipt.sha256, digest(wav))
assert.equal(receipt.duration, duration(wav))
assert.equal(receipt.playback, 'completed')
assert(receipt.seconds > 0 && Number.isFinite(Date.parse(receipt.timestamp)))
console.log(
  'Verified a ' +
    receipt.duration.toFixed(2) +
    ' second recording in ' +
    receipt.seconds.toFixed(2) +
    ' seconds.',
)
