// Only --capture requests generation, after the shared launcher verifies all files.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
const folder = new URL('../docs/runs/writer/', import.meta.url)
const output = (name) => new URL(name, folder)
const prompt = 'Write one sentence describing a small red canoe on a lake at sunrise.'
const model = 'SmolLM2-360M-Instruct Q8'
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
      )
        failures.push('Unexpected request ' + remote.origin)
    })
    await page.goto(url + '#agent')
    const files = [
      'config.json',
      'generation_config.json',
      'tokenizer.json',
      'tokenizer_config.json',
      'onnx/model_quantized.onnx',
    ]
    const stored = await page.evaluate(
      (paths) =>
        Promise.all(
          paths.map(
            async (path) => (await fetch('/__models/smollm2/' + path, { method: 'HEAD' })).ok,
          ),
        ),
      files,
    )
    assert(stored.every(Boolean), 'All writer assets must already be installed.')
    await page.locator('#brief').fill(prompt)
    await page.locator('#agentAdd').click()
    await page.locator('#agentLength').selectOption('64')
    await page.locator('#askAgent').click()
    const start = performance.now()
    await page.locator('#writerStart [value=start]').click()
    await page.locator('#askAgent:visible').waitFor({ timeout: 180_000 })
    const seconds = (performance.now() - start) / 1000
    assert.equal(await page.locator('#agentStatus').textContent(), '')
    const draft = await page.locator('#conversation .assistant').innerText()
    assert(draft.length > 15 && /lake|canoe|boat|sunrise/i.test(draft))
    assert.notEqual(draft, prompt)
    const screen = await page.screenshot()
    await page.reload()
    assert.equal(await page.locator('#conversation .assistant').innerText(), draft)
    await page.locator('#agentImage').click()
    assert.equal(await page.locator('#description').inputValue(), draft)
    assert.deepEqual(failures, [])
    await mkdir(folder, { recursive: true })
    await writeFile(output('agent.png'), screen)
    await writeFile(
      output('receipt.json'),
      JSON.stringify(
        {
          timestamp: new Date().toISOString(),
          model,
          license: 'Apache-2.0',
          prompt,
          draft,
          seconds,
        },
        null,
        2,
      ) + '\n',
    )
  } finally {
    await browser?.close()
    stop()
  }
}
if (process.argv.includes('--capture')) await capture()
const receipt = JSON.parse(await readFile(output('receipt.json'), 'utf8'))
assert.equal(receipt.model, model)
assert.equal(receipt.prompt, prompt)
assert(receipt.draft.length > 15 && receipt.seconds > 0)
assert((await readFile(output('agent.png'))).length > 10000)
console.log(receipt)
