import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { createServer, request } from 'node:http'
import { mkdtemp, writeFile, rm, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { serve } from '../launch.mjs'

test('launcher keeps pairing out of public responses and restricts ComfyUI to this studio', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'studio-launch-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await writeFile(join(directory, 'asset.js'), 'public')
  const listen = async (server) => {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    t.after(() => {
      server.close()
      server.closeAllConnections()
    })
    return 'http://127.0.0.1:' + server.address().port
  }
  const comfyOrigin = await listen(
    createServer((req, res) => {
      res.setHeader('set-cookie', 'unexpected=yes')
      res.end(
        JSON.stringify({
          url: req.url,
          method: req.method,
          auth: req.headers.authorization,
          cookie: req.headers.cookie,
        }),
      )
    }),
  )
  const origin = 'http://127.0.0.1:8789'
  const modelDirectory = await mkdtemp(join(tmpdir(), 'studio-models-'))
  t.after(() => rm(modelDirectory, { recursive: true, force: true }))
  await mkdir(join(modelDirectory, 'kokoro'))
  await writeFile(join(modelDirectory, 'kokoro/af_heart.bin'), Buffer.alloc(522240, 88))
  await writeFile(join(modelDirectory, 'kokoro/cmudict.dict'), 'truncated')
  await writeFile(join(modelDirectory, 'kokoro/private'), 'never serve')
  await mkdir(join(modelDirectory, 'mini-pixel-art'))
  await writeFile(join(modelDirectory, 'mini-pixel-art/palette.bin'), Buffer.alloc(12291, 80))
  const base = await listen(
    serve({ directory, html: '<head></head>', token: 'test-session', origin, comfyOrigin, modelDirectory }),
  )
  const get = (path, headers = {}, method = 'GET') =>
    new Promise((resolve, reject) => {
      request(base + path, { method, headers }, (res) => {
        let data = ''
        res.on('data', (chunk) => (data += chunk))
        res.on('end', () => resolve({ code: res.statusCode, headers: res.headers, data }))
      })
        .on('error', reject)
        .end()
    })
  assert.equal((await get('/')).data, '<head><script src="/.studio.js"></script></head>')
  assert.equal((await get('/asset.js')).data, 'public')
  assert.equal((await get('/runtime/server.mjs')).code, 404)
  const script = { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'script' }
  const cutout = '/__models/u2net/u2netp.onnx'
  assert.equal((await get(cutout, script, 'HEAD')).code, 404)
  await mkdir(join(modelDirectory, 'u2net'))
  await writeFile(join(modelDirectory, 'u2net/u2netp.onnx'), Buffer.alloc(4574861))
  assert.equal((await get(cutout, script, 'HEAD')).headers['content-length'], '4574861')
  assert.equal((await get(cutout, { 'sec-fetch-site': 'cross-site' })).code, 403)
  for (const speaker of ['af_bella', 'am_adam', 'am_michael']) {
    const asset = '/__models/kokoro/voices/' + speaker + '.bin'
    await writeFile(join(modelDirectory, 'kokoro/' + speaker + '.bin'), Buffer.alloc(522240))
    assert.equal((await get(asset, script, 'HEAD')).headers['content-length'], '522240')
    assert.equal((await get(asset)).code, 403)
  }
  const voice = '/__models/kokoro/voices/af_heart.bin'
  assert.equal((await get(voice)).code, 403)
  assert.equal((await get(voice, { 'sec-fetch-site': 'cross-site' })).code, 403)
  assert.equal((await get(voice, script, 'POST')).code, 403)
  const head = await get(voice, script, 'HEAD')
  assert.equal(head.headers['content-length'], '522240')
  assert.equal(head.data, '')
  const bytes = await get(voice, { 'sec-fetch-site': 'same-origin' })
  assert.equal(bytes.data.length, 522240)
  assert.equal(bytes.headers['cache-control'], 'no-store')
  for (const name of ['private', 'voices/../private', 'cmudict.dict', 'onnx/model_q8f16.onnx', 'onnx/model_quantized.onnx'])
    assert.equal((await get('/__models/kokoro/' + name, script)).code, 404)
  const palette = '/__models/mini-pixel-art/palette.bin'
  assert.equal((await get(palette, script)).data, 'P'.repeat(12291))
  assert.equal((await get(palette)).code, 403)
  assert.equal((await get('/__models/mini-pixel-art/model.onnx', script)).code, 404)
  const entry = '/.studio.js'
  for (const bad of [
    {},
    { ...script, host: 'example.org' },
    { ...script, origin: 'https://example.org' },
    { ...script, 'sec-fetch-site': 'cross-site' },
  ])
    assert.equal((await get(entry, bad)).code, 403)
  const session = await get(entry, script)
  assert.equal(session.headers['cache-control'], 'no-store')
  assert.match(session.data, /test-session/)
  assert.ok(session.data.includes(base + '/__comfy'))
  const authorized = {
    'sec-fetch-site': 'same-origin',
    'x-open-studio': '1',
    cookie: 'private=yes',
    authorization: 'Bearer test-session',
  }
  assert.equal((await get('/__comfy/system_stats', script)).code, 403)
  assert.equal((await get('/__comfy/admin', authorized)).code, 403)
  assert.equal((await get('/__comfy/prompt', authorized)).code, 403)
  assert.equal(
    (await get('/__comfy/prompt', { ...authorized, origin: 'https://example.org' }, 'POST')).code,
    403,
  )
  for (const [url, method] of [
    ['/prompt', 'POST'],
    ['/system_stats', 'GET'],
    ['/object_info/Example', 'GET'],
    ['/view?filename=x.png', 'GET'],
  ]) {
    const data = await get('/__comfy' + url, authorized, method)
    assert.deepEqual(JSON.parse(data.data), { url, method })
    assert.equal(data.headers['set-cookie'], undefined)
  }
})
