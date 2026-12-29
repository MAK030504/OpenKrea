import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { runner } from '../server.mjs'
import { wan, compactWan, inspectWan, createWan, composeWan } from '../workflows/wan.mjs'
const hardware = { comfy: true, unified: true, memoryGB: 24, diskGB: 45 }
const input = {
  model: 'wan-t2v',
  action: 'submit',
  ratio: '16:9',
  prompt: 'A small wave',
  seed: 123,
  seconds: 3,
}
function mockDefinitions(files, omit) {
  return async (url) => {
    const name = url.split('/').at(-1)
    if (name === omit) return {}
    const required = {
      clip_name: ['COMBO', { options: files }],
      unet_name: [files],
      vae_name: [files],
      type: [['wan']],
    }
    return { [name]: { input: { required } } }
  }
}
const names = wan.files.map((f) => f.name)
test('Wan is an Apache pack, only offered on a capable host with all required nodes', async () => {
  assert.equal(wan.license, 'Apache-2.0')
  assert.equal(wan.files.length, 3)
  for (const f of wan.files) assert.match(f.sha, /^[0-9a-f]{64}$/)
  const ready = await inspectWan(hardware, mockDefinitions(names))
  assert.equal(ready.ready, true)
  assert.equal(ready.canInstall, false)
  assert.equal(ready.gb, 11.3)
  const missing = await inspectWan(hardware, mockDefinitions(names.slice(1)))
  assert.equal(missing.canInstall, true)
  assert.equal(missing.ready, false)
  for (const hw of [{ comfy: false }, { memoryGB: 16 }, { unified: false, vramGB: 8 }, { diskGB: 11 }])
    assert.equal((await inspectWan({ ...hardware, ...hw }, mockDefinitions([]))).canInstall, false)
  assert.equal((await inspectWan(hardware, mockDefinitions([], 'WanVaceToVideo'))).canInstall, false)
})
test('sampler and trim wiring supports text and a single loose reference, with CPU encoding on macOS', () => {
  const prompt = composeWan(input, undefined, 'darwin')
  assert.equal(prompt['127'].inputs.device, 'cpu')
  assert.equal(prompt['105'].inputs.text, input.prompt)
  assert.equal(prompt['109'].inputs.length, 49)
  assert(!prompt['109'].inputs.reference_image && !prompt['73'])
  assert.deepEqual(prompt['118'].inputs.trim_amount, ['109', 3])
  assert.deepEqual(prompt['119'].inputs.samples, ['118', 0])
  const withImage = composeWan({ ...input, ratio: '9:16', seconds: 5 }, 'reference.png', 'linux')
  assert.equal(withImage['73'].inputs.image, 'reference.png')
  assert.deepEqual(withImage['109'].inputs.reference_image, ['73', 0])
  assert.equal(withImage['109'].inputs.height, 512)
  assert.equal(withImage['109'].inputs.length, 81)
  for (const bad of [
    { ratio: '__proto__' },
    { seconds: 2 },
    { seed: -1 },
    { prompt: ' ' },
    { images: ['a', 'b'] },
  ])
    assert.throws(() => composeWan({ ...input, ...bad }))
})
function harness(version = '0.42.0') {
  const posts = []
  let job,
    running = false
  const call = async (url, options) => {
    if (url.endsWith('/queue'))
      return { queue_running: running ? [[12, 'studio-id']] : [], queue_pending: [] }
    if (url.endsWith('/system_stats')) return { system: { comfyui_version: version } }
    if (url.endsWith('/prompt')) {
      const { prompt } = JSON.parse(options.body)
      assert.equal(prompt['108'].inputs.seed, 123)
      return { prompt_id: 'studio-id' }
    }
    if (url.endsWith('/history/studio-id')) return { 'studio-id': job }
    throw Error('Unexpected ' + url)
  }
  const context = { status: async () => ({ result: hardware }), state: {}, locked: () => false }
  const video = createWan({
    call,
    inspect: async () => ({ ready: true }),
    read: async (f) => f.filename,
    post: async (...args) => posts.push(args),
  })
  return {
    run: (args) => video({ ...input, ...args }, context),
    posts,
    history: (v) => (job = v),
    start: () => (running = true),
  }
}
test('only this launcher can access an MP4 or interrupt its own job', async () => {
  const app = harness()
  await assert.rejects(app.run({ images: ['data:image/png;base64,ZQ=='] }), /match/)
  const { id } = await app.run({})
  assert.notEqual(id, 'studio-id')
  const read = () => app.run({ action: 'status', id })
  assert.equal((await read()).state, 'pending')
  await assert.rejects(harness().run({ action: 'cancel', id }), /same studio/)
  app.history({ status: { status_str: 'error' } })
  assert.equal((await read()).state, 'failed')
  app.history({ outputs: { 69: { images: [{ filename: 'clip.mp4', type: 'output' }] } } })
  assert.equal((await read()).video, 'clip.mp4')
  app.start()
  await assert.rejects(app.run({}), /Wait/)
  assert.equal((await app.run({ action: 'cancel', id })).state, 'cancelled')
  assert.deepEqual(app.posts, [
    ['/queue', { delete: ['studio-id'] }],
    ['/interrupt', { prompt_id: 'studio-id' }],
  ])
  await assert.rejects(read(), /same studio/)
})
test('older services cannot receive an interrupt that may stop an unrelated job', async () => {
  const app = harness('0.3.0')
  const { id } = await app.run({})
  app.start()
  await assert.rejects(app.run({ action: 'cancel', id }), /cannot safely/)
  assert.deepEqual(app.posts, [['/queue', { delete: ['studio-id'] }]])
})
test('video route requires the launcher session and a separate install action, then reports progress', async (t) => {
  let downloads = 0
  let finish
  const server = runner('example', {
    hardware: async () => hardware,
    checkpointDir: async () => '/test',
    inventory: async () => ({ comfy: true, models: [] }),
    wan: { call: mockDefinitions([]) },
    install: async (model, directory, progress) => {
      assert.equal(model.id, 'wan-t2v')
      downloads++
      progress(45)
      await new Promise((r) => {
        finish = r
      })
      progress(100)
    },
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    finish?.()
    server.close()
    server.closeAllConnections()
  })
  const host = 'http://127.0.0.1:' + server.address().port
  const request = (action, secret = 'example') =>
    fetch(host + (action ? '/local-video' : '/status'), {
      method: action ? 'POST' : 'GET',
      headers: { authorization: 'Bearer ' + secret, 'content-type': 'application/json' },
      ...(action && { body: JSON.stringify({ action, model: 'wan-t2v' }) }),
    })
  assert.equal((await request('install', 'wrong')).status, 401)
  assert.equal((await (await request('inspect')).json()).canInstall, true)
  assert.equal(downloads, 0)
  assert.equal((await request('install')).status, 202)
  assert.equal((await request('install')).status, 409)
  const info = await (await request()).json()
  assert.equal(info.progress, 45)
  assert.equal(info.installingModel, 'wan-t2v')
  assert.equal(downloads, 1)
  finish()
  assert.equal((await (await request()).json()).installing, false)
})

test('choose the compact pack only with both GGUF loaders and retain an installed standard pack', async () => {
  const names = compactWan.files.map((item) => item.name)
  assert.equal(compactWan.size, 4446011446)
  assert.equal(compactWan.license, 'Apache-2.0')
  for (const item of compactWan.files) {
    assert.match(item.revision, /^[0-9a-f]{40}$/)
    assert.match(item.sha, /^[0-9a-f]{64}$/)
  }
  const service = (files, omit) => async (url) => {
    const result = await mockDefinitions(files, omit)(url)
    if (result.UnetLoaderGGUF) result.UnetLoaderGGUF.output = ['MODEL']
    if (result.CLIPLoaderGGUF) result.CLIPLoaderGGUF.output = ['CLIP']
    return result
  }
  const compact = await inspectWan(hardware, service(names))
  assert.equal(compact.variant, 'compact')
  assert.equal(compact.gb, 4.5)
  assert.equal(compact.ready, true)
  assert.equal(compact.canInstall, false)
  const standard = await inspectWan(hardware, service([...names, ...wan.files.map((f) => f.name)]))
  assert.equal(standard.gb, 11.3)
  assert.equal(standard.ready, true)
  for (const type of ['UnetLoaderGGUF', 'CLIPLoaderGGUF']) {
    const partial = await inspectWan(hardware, service(names, type))
    assert.equal(partial.ready, false)
    assert.equal(partial.gb, 11.3)
  }
  assert.equal((await inspectWan({ ...hardware, diskGB: 6 }, service([]))).canInstall, true)
  assert.equal((await inspectWan({ ...hardware, diskGB: 5 }, service([]))).canInstall, false)
  const prompt = composeWan(input, 'frame.png', 'darwin', compact.variant)
  assert.deepEqual(prompt['113'], { class_type: 'UnetLoaderGGUF', inputs: { unet_name: names[0] } })
  assert.deepEqual(prompt['127'], {
    class_type: 'CLIPLoaderGGUF',
    inputs: { clip_name: names[1], type: 'wan' },
  })
  assert.equal(prompt['114'].inputs.vae_name, names[2])
  assert.equal(prompt['73'].inputs.image, 'frame.png')
  assert.equal(prompt['109'].inputs.length, 49)
  assert.equal(composeWan(input)['113'].class_type, 'UNETLoader')
})
test('an install and the actual submission use the same detected compact variant', async () => {
  let installed, submitted
  const state = {}
  const context = {
    state,
    status: async () => ({ result: hardware, directory: 'checkpoints' }),
    locked: () => false,
    install: async (pack) => {
      installed = pack
    },
  }
  const run = createWan({
    inspect: async () => ({ variant: 'compact', canInstall: !installed, ready: !!installed }),
    call: async (url, opts) => {
      if (url.endsWith('/queue')) return { queue_running: [], queue_pending: [] }
      if (url.endsWith('/prompt')) {
        submitted = JSON.parse(opts.body).prompt
        return { prompt_id: 'wan-compact-clip' }
      }
      throw new Error('Unexpected ' + url)
    },
  })
  await run({ ...input, action: 'install' }, context)
  await new Promise((resolve) => setImmediate(resolve))
  assert.equal(installed, compactWan)
  assert.equal(state.installing, false)
  await run(input, context)
  assert.equal(submitted['127'].class_type, 'CLIPLoaderGGUF')
  assert.equal(submitted['113'].class_type, 'UnetLoaderGGUF')
})

test('compact prompts skip the two blank video encodes and decode the sampler in time windows', () => {
  for (const [ratio, width, height] of [['16:9', 512, 288], ['9:16', 288, 512], ['1:1', 384, 384]]) {
    for (const seconds of [3, 4, 5]) {
      const options = { ...input, ratio, seconds }
      const empty = composeWan(options, undefined, 'darwin', 'compact')
      assert.equal(empty['109'].class_type, 'EmptyHunyuanLatentVideo')
      assert.deepEqual(empty['109'].inputs, { width, height, length: 16 * seconds + 1, batch_size: 1 })
      assert(!empty['73'])
      const image = composeWan(options, 'reference.png', 'darwin', 'compact')
      assert.equal(image['109'].class_type, 'CosmosPredict2ImageToVideoLatent')
      assert.deepEqual(image['109'].inputs.start_image, ['73', 0])
      assert.deepEqual(image['109'].inputs.vae, ['114', 0])
      assert.equal(image['73'].inputs.image, 'reference.png')
      for (const graph of [empty, image]) {
        assert(!graph['118'])
        assert.deepEqual(graph['108'].inputs.positive, ['105', 0])
        assert.deepEqual(graph['108'].inputs.negative, ['107', 0])
        assert.deepEqual(graph['108'].inputs.latent_image, ['109', 0])
        assert.deepEqual(graph['119'], {
          class_type: 'VAEDecodeTiled',
          inputs: {
            samples: ['108', 0], vae: ['114', 0], tile_size: 512, overlap: 64,
            temporal_size: 16, temporal_overlap: 4,
          },
        })
        for (const node of Object.values(graph))
          for (const edge of Object.values(node.inputs)) if (Array.isArray(edge)) assert(graph[edge[0]])
      }
    }
  }
  assert.throws(() => composeWan({ ...input, images: ['file'] }, undefined, 'darwin', 'compact'), /choose/i)
})

test('compact capabilities follow the installed nodes, with no upload or submission of an unsupported still', async () => {
  const media = compactWan.files.map(f => f.name)
  const optional = 'CosmosPredict2ImageToVideoLatent'
  const service = (...skip) => async url => {
    const name = url.split('/').at(-1)
    if (skip.includes(name)) return {}
    const result = await mockDefinitions(media)(url)
    if (result.UnetLoaderGGUF) result.UnetLoaderGGUF.output = ['MODEL']
    if (result.CLIPLoaderGGUF) result.CLIPLoaderGGUF.output = ['CLIP']
    if (name === optional) result[name].input.optional = { start_image: ['IMAGE'] }
    return result
  }
  const details = await inspectWan(hardware, service('WanVaceToVideo', 'TrimVideoLatent'))
  assert(details.ready && details.supportsReference)
  assert.equal(details.referenceMode, 'first-frame')
  const textOnly = await inspectWan(hardware, service(optional))
  assert(textOnly.ready)
  assert.equal(textOnly.referenceMode, 'none')
  assert.equal(textOnly.supportsReference, false)
  for (const missing of ['EmptyHunyuanLatentVideo', 'VAEDecodeTiled'])
    assert.equal((await inspectWan(hardware, service(missing))).ready, false)
  const standard = await inspectWan(hardware, mockDefinitions(names))
  assert.equal(standard.referenceMode, 'guide')
  const sent = []
  const run = createWan({ inspect: async () => textOnly, call: async url => sent.push(url) })
  await assert.rejects(run({ ...input, images: ['data:image/png;base64,iVBORw0KGgo='] }, {
    status: async () => ({ result: hardware }),
  }), /remove the picture/)
  assert.deepEqual(sent, [])
})
