import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { renderQueue } from '../src/tools/motion-render.js'
import { graphQueue } from '../runtime/adapters/graph-fal.mjs'

test('one motion render runs at a time, including cancellation, pending removal and retry', async () => {
  const editor = new AbortController()
  const queue = renderQueue(editor.signal, () => {})
  const messages = []
  const first = queue.add('first', async (signal) => {
    messages.push('start')
    await new Promise((resolve) => signal.addEventListener('abort', resolve))
    messages.push('closed')
  })
  const second = queue.add('second', async () => { messages.push('should not happen') })
  const third = queue.add('third', async () => {
    messages.push('third')
    if (messages.length === 3) throw Error('Encoder unavailable')
    return { message: 'OK' }
  })
  assert.equal(first.state, 'running')
  assert.equal(second.state, 'waiting')
  second.cancel()
  first.cancel()
  await Promise.all([first.finished, second.finished, third.finished])
  assert.equal(first.state, 'cancelled')
  assert.equal(second.state, 'cancelled')
  assert.equal(third.state, 'failed')
  assert.deepEqual(messages, ['start', 'closed', 'third'])
  third.retry()
  await third.finished
  assert.equal(third.state, 'ready')
  assert.equal(third.detail, 'OK')
  second.remove()
  assert.deepEqual(queue.jobs, [first, third])
  const pending = queue.add('stop on exit', async (signal) => {
    await new Promise((resolve) => signal.addEventListener('abort', resolve))
  })
  editor.abort()
  await pending.finished
  assert.equal(pending.state, 'cancelled')
})

test('RIFE input matches pinned fal SDK, confirmation, rate, status and cancellation', async () => {
  const types = await readFile(new URL('../runtime/node_modules/@fal-ai/client/src/types/endpoints.d.ts', import.meta.url), 'utf8')
  const endpoint = 'fal-ai/rife/video'
  assert.ok(types.includes('"' + endpoint + '"'))
  const schema = types.split('export type RifeVideoInput = {')[1].split('};')[0]
  const price = { rate: 0.12, unit: 'compute second', currency: 'USD' }
  let calls = 0
  const submit = async (path, { input }) => {
    calls++
    assert.equal(path, endpoint)
    for (const field of Object.keys(input)) assert.match(schema, new RegExp(field + '\\??: '))
    assert.equal(input.video_url.type, 'video/webm')
    assert.equal(input.num_frames, 2)
    assert.equal(input.fps, 24)
    assert.equal(input.use_calculated_fps, false)
    assert.equal(input.loop, false)
    assert.equal(input.audio, undefined)
    return { request_id: 'rife-01' }
  }
  const check = (path, { requestId }) => {
    assert.equal(path, endpoint)
    assert.equal(requestId, 'rife-01')
  }
  const run = graphQueue({ queue: {
    submit, cancel: check, status(...args) { check(...args); return { status: 'COMPLETED' } },
    result() { return { data: { video: { url: 'https://cdn.fal.media/result.mp4' } } } },
  } }, async () => price)
  const request = {
    kind: 'interpolate', action: 'submit', endpoint, video: 'data:video/webm;base64,YQ==',
    audio: 'ignored', confirmed: true, rights: true, frames: 2, price,
  }
  for (const change of [
    { confirmed: false }, { rights: false }, { frames: 5 }, { frames: '2' },
    { video: 'https://example.org' }, { price: { ...price, rate: 0 } }, { endpoint: 'unlisted' },
  ]) await assert.rejects(run({ ...request, ...change }, {}))
  const { requestId } = await run(request, {})
  const status = await run({ ...request, requestId, action: 'status' }, {})
  assert.equal(status.url, 'https://cdn.fal.media/result.mp4')
  assert.equal((await run({ ...request, requestId, action: 'cancel' }, {})).status, 'Cancellation requested')
  assert.equal(calls, 1)
})
