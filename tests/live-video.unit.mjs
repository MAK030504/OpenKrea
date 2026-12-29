import assert from 'node:assert/strict'
import test from 'node:test'
import { Odyssey } from '@odysseyml/odyssey'
import { startSession, recordClip } from '../src/tools/live-session.js'
import { liveVideo } from '../runtime/adapters/odyssey.mjs'
import { chooseProvider, sessionEnvironment } from '../runtime/provider-prompt.mjs'
import { keys } from '../runtime/providers.mjs'

const approval = { action: 'connect', approved: true }
const credentials = {
  sessionId: 'unit', signalingUrl: 'wss://example.invalid', sessionToken: 'stand-in',
  expiresIn: 30, capabilities: { image_to_video: true },
}

test('launcher offers a temporary Odyssey key and only the approved action gets short-lived credentials', async () => {
  for (const method of ['createClientCredentials', 'connectWithCredentials', 'startStream', 'interact', 'endStream', 'disconnect'])
    assert.equal(typeof Odyssey.prototype[method], 'function')
  const choice = await chooseProvider({
    select: async ({ options }) => options.find((item) => item.value === 'odyssey').value,
    isCancel: () => false,
    password: async () => 'noncredential-unit-sentinel',
  })
  const env = sessionEnvironment({}, choice, keys)
  assert.equal(env.ODYSSEY_API_KEY, 'noncredential-unit-sentinel')
  let calls = 0
  class Client {
    constructor(options) {
      assert.equal(options.apiKey, env.ODYSSEY_API_KEY)
      assert.equal(options.apiUrl, 'https://api.odyssey.ml')
    }
    async createClientCredentials() {
      calls++
      return { ...credentials, debug: env.ODYSSEY_API_KEY }
    }
  }
  assert.deepEqual(await liveVideo({ action: 'inspect' }, env, Client), { configured: true })
  await assert.rejects(liveVideo(approval, {}, Client), /Start with provider/)
  await assert.rejects(liveVideo({ action: 'connect' }, env, Client), /Review/)
  await assert.rejects(liveVideo({ ...approval, approved: 'true' }, env, Client), /Review/)
  assert.equal(calls, 0)
  assert.deepEqual(await liveVideo(approval, env, Client), credentials)
  assert.equal(calls, 1)
  await assert.rejects(liveVideo(approval, env, class {
    createClientCredentials() { throw Error(env.ODYSSEY_API_KEY) }
  }), (error) => !error.message.includes(env.ODYSSEY_API_KEY))
})

test('first frame and subsequent instructions share one session until stop', async () => {
  const events = []
  const stream = {}
  const image = new Blob(['drawing'], { type: 'image/png' })
  class Client {
    async connectWithCredentials(info, handlers) {
      assert.deepEqual(info, credentials)
      this.handlers = handlers
      events.push('connected')
      return stream
    }
    async startStream(input) {
      assert.deepEqual(input, { prompt: 'River', portrait: true, image, broadcast: false })
      events.push('started')
    }
    async interact({ prompt }) { events.push(prompt) }
    async endStream() { events.push('ended') }
    disconnect() {
      this.handlers.onDisconnected()
      events.push('disconnected')
    }
  }
  const controller = new AbortController()
  const config = {
    prompt: 'River', image, portrait: true, signal: controller.signal,
    request: async (approved, signal) => {
      assert.equal(approved, true)
      assert.equal(signal, controller.signal)
      return credentials
    },
    status: () => {}, end: () => assert.fail('stale disconnect callback'), Client,
  }
  const session = await startSession(config)
  assert.equal(session.stream, stream)
  await session.direct('  Pan left ')
  await session.direct('Look up')
  controller.abort()
  await assert.rejects(session.direct('Late input'), { name: 'AbortError' })
  assert.deepEqual(events, ['connected', 'started', 'Pan left', 'Look up', 'ended', 'disconnected'])
})

test('unsupported frames and cancelled connects never start generation', async () => {
  const controller = new AbortController()
  class Client { constructor() { assert.fail('must not connect') } }
  const options = { signal: controller.signal, image: new Blob(), Client }
  await assert.rejects(startSession({ ...options, request: async () => ({
    ...credentials, capabilities: { image_to_video: false },
  }) }), /cannot use a picture/)
  await assert.rejects(startSession({ ...options, request: async () => {
    controller.abort()
    return credentials
  } }), { name: 'AbortError' })
})

test('only the remote live video track is saved and final chunks are retained', async (t) => {
  const video = { readyState: 'live' }
  const remote = { getVideoTracks: () => [{ readyState: 'ended' }, video] }
  const previous = [globalThis.MediaStream, globalThis.MediaRecorder]
  t.after(() => { [globalThis.MediaStream, globalThis.MediaRecorder] = previous })
  globalThis.MediaStream = class { constructor(tracks) { assert.deepEqual(tracks, [video]) } }
  globalThis.MediaRecorder = class {
    static isTypeSupported(type) { return type === 'video/mp4' }
    constructor(_, { mimeType }) { assert.equal(mimeType, 'video/mp4') }
    start() {
      this.state = 'recording'
      this.ondataavailable({ data: new Blob(['a']) })
    }
    stop() {
      this.state = 'inactive'
      queueMicrotask(() => {
        this.ondataavailable({ data: new Blob(['b']) })
        this.onstop()
      })
    }
  }
  const stop = recordClip(remote, assert.fail)
  const result = await stop()
  assert.equal(result.type, 'video/mp4')
  assert.equal(await result.text(), 'ab')
})
