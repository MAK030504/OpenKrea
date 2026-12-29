import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { desktopService, candidates } from '../desktop.mjs'
import { runner } from '../server.mjs'

test('Desktop detection only looks at installed applications and never auto-launches', async () => {
  let installed = false
  const options = { platform: 'darwin', home: '/home/device', exists: async () => installed }
  const app = await desktopService(options)
  assert.equal(await app.state(false), 'install')
  installed = true
  assert.equal(await app.state(false), 'restart')
  await assert.rejects(app.start(), /Check the computer/)
  assert.equal(await app.state(true), undefined)
  assert.deepEqual(candidates('win32', '', 'relative'), [])
  assert.deepEqual(candidates('win32', '', '//external/device'), [])
  assert.ok(candidates('win32', '', 'C:\\Local').includes('C:\\Local\\Programs\\ComfyUI\\ComfyUI.exe'))
  assert.equal(await (await desktopService({ platform: 'other' })).state(false), 'manual')
})
test('start is explicit, serialized and recoverable after failure and timeout', async () => {
  let now = 0
  const started = []
  const app = await desktopService({
    platform: 'darwin',
    home: '/home/device',
    exists: async (path) => path === '/Applications/ComfyUI.app',
    clock: () => now,
    launch: async (path) => {
      started.push(path)
      if (started.length === 1) throw Error('sensitive local path')
    },
  })
  assert.equal(app.preferred, 'http://127.0.0.1:8000')
  assert.equal(await app.state(false), 'start')
  assert.equal(started.length, 0)
  await assert.rejects(app.start(), /Open ComfyUI from your applications/)
  const pair = await Promise.allSettled([app.start(), app.start()])
  assert.equal(pair.filter((p) => p.status === 'fulfilled').length, 1)
  assert.deepEqual(started, ['/Applications/ComfyUI.app', '/Applications/ComfyUI.app'])
  assert.equal(await app.state(false), 'opening')
  now = 61000
  assert.equal(await app.state(false), 'start')
  await app.start()
  assert.equal(await app.state(true), undefined)
  assert.equal(await app.state(false), 'start')
})
test('only a matching local launcher origin and token may start, with no client parameters', async (t) => {
  let starts = 0,
    running = false
  const origin = 'http://127.0.0.1:4931'
  const desktop = {
    origin: () => origin,
    state: async (ready) => (ready ? undefined : 'start'),
    start: async () => {
      starts++
      return { desktop: 'opening' }
    },
  }
  const server = runner('desktop-only', {
    desktop,
    env: {},
    checkpointDir: async () => null,
    inventory: async () => ({ comfy: running, devices: [], models: [] }),
    hardware: async () => ({ diskGB: null, memoryGB: 6, unified: true }),
    configured: () => [],
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const post = (source = origin, body = {}, token = 'desktop-only') =>
    fetch(base + '/start-comfy', {
      method: 'POST',
      headers: { origin: source, authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  assert.equal((await post('https://imagine-art.github.io')).status, 403)
  assert.equal((await post('http://localhost:4931')).status, 403)
  assert.equal((await post(origin, {}, 'wrong')).status, 401)
  assert.equal((await post(origin, { path: '/other' })).status, 400)
  assert.equal(starts, 0)
  const response = await post()
  assert.equal(response.status, 202)
  assert.deepEqual(await response.json(), { desktop: 'opening' })
  running = true
  assert.equal((await post()).status, 409)
  assert.equal(starts, 1)
})
