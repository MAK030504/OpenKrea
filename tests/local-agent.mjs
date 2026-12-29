// Live CPU-only test. Optional AGENT_INPUTS directory contains each modelId's pinned files.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'
import { inputModels } from '../src/local/writer/inputs.js'
import { modelId, revision, assets } from '../src/local/writer/model.js'

const evidence = new URL('../docs/runs/agent/', import.meta.url)
const receipt = new URL('chat.json', evidence)
const packs = [modelId + '@' + revision, ...Object.values(inputModels).map(p => p.modelId + '@' + p.revision)]
const input = resolve('docs/runs/speech/output.wav')

async function capture() {
  const { launch } = await import('./local-launch.mjs')
  const { url, stop } = await launch()
  let browser
  try {
    browser = await chromium.launch({
      ...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
      args: ['--disable-gpu', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
        '--use-file-for-fake-audio-capture=' + input],
    })
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    const sources = new Map()
    for (const p of [...Object.values(inputModels), {modelId, revision, assets}]) {
      for (const name in p.assets)
        sources.set('https://huggingface.co/' + p.modelId + '/resolve/' + p.revision + '/' + name, join(p.modelId, name))
    }
    await page.context().route('**/*', async route => {
      const request = route.request()
      const target = new URL(request.url())
      if (request.method() === 'GET') {
        if (target.hostname === '127.0.0.1') return route.continue()
        const file = sources.get(target.href)
        if (file && process.env.AGENT_INPUTS && existsSync(join(process.env.AGENT_INPUTS, file)))
          return route.fulfill({ path: join(process.env.AGENT_INPUTS, file), headers: { 'Access-Control-Allow-Origin': '*' } })
        if (file || target.hostname.endsWith('.hf.co') || target.hostname.endsWith('.huggingface.co'))
          return route.continue()
      }
      errors.push('Unexpected network request ' + request.method() + ' ' + target.hostname)
      return route.abort()
    })
    const locate = id => page.locator('#' + id)
    const click = id => locate(id).click()
    const complete = async () => {
      await page.locator('#askAgent:enabled:visible').waitFor({ timeout: 180000 })
      assert.deepEqual(errors, [])
    }
    await page.goto(url + '#agent')
    await click('agentAdd')
    await click('agentListen')
    await page.getByRole('button', { name: 'Finish dictation' }).waitFor()
    await page.waitForTimeout(6400)
    await click('agentListen')
    await complete()
    const transcript = await locate('brief').inputValue()
    assert.match(transcript, /teapot|window|lemon/i)
    await click('agentAssets')
    await page.locator('#assetGrid button').first().click()
    await click('agentRecognize')
    await complete()
    const labels = await locate('agentPhoto').innerText()
    assert.match(labels, /Possible subjects: .+/)
    await locate('agentLength').selectOption('64')
    await locate('brief').fill('Describe this scene as a poster. ' + transcript)
    await click('askAgent')
    const start = performance.now()
    await page.locator('#writerStart [value=start]').click()
    await complete()
    assert.equal(await locate('agentStatus').textContent(), '')
    const draft = await page.locator('#conversation .assistant').innerText()
    assert(draft.trim().length > 10)
    const seconds = (performance.now() - start) / 1000
    await mkdir(evidence, { recursive: true })
    await page.reload()
    await page.locator('#conversation .user img').waitFor()
    await click('agentImage')
    await locate('referencePanel').waitFor()
    const handoff = await locate('description').inputValue()
    assert.equal(handoff.trim(), draft.trim())
    assert.deepEqual(errors, [])
    await page.goto(url + '#graph?blank=1')
    const button = name => page.getByRole('button', { name, exact: true })
    await button('+ Text').click()
    await page.getByLabel('Caption text').fill('Describe a copper lantern on a black desk.')
    await button('Connect from Text').click()
    await button('Add Local writer').click()
    await button('Connect from Local writer').click()
    await button('Add Text output').click()
    await button('Run graph').click()
    await button('Use local writer').click()
    const graph = await page.locator('.graph-textOut pre').innerText({ timeout: 180000 })
    assert(graph.trim().length > 10)
    assert.deepEqual(errors, [])
    await writeFile(receipt, JSON.stringify({ packs, transcript, labels, draft, handoff, seconds, graph }, null, 2) + '\n')
  } finally {
    await browser?.close()
    stop()
  }
}

if (process.argv.includes('--capture')) await capture()
const data = JSON.parse(await readFile(receipt, 'utf8'))
assert.deepEqual(data.packs, packs)
assert(data.graph.trim().length > 10)
assert.match(data.transcript, /teapot|window|lemon/i)
assert.match(data.labels, /colors #.+Possible subjects: .+/)
assert.equal(data.draft.trim(), data.handoff.trim())
assert(data.seconds > 0 && data.draft.trim().length > 10)
console.log('Verified dictation, photo labels, local writing and image handoff.')
