import test from 'node:test'
import assert from 'node:assert/strict'
import { tilePlan } from '../src/local/vendor/enhancer/tiles.js'
import { outputSize, creativePrompt } from '../src/tools/enhance-render.js'
import { runMedia } from '../runtime/adapters/media.mjs'

test('all output pixels have coverage, overlap ramps meet and no tile exceeds the model', () => {
  for (const edge of [512, 1024]) {
    for (const [width, height] of [[1, 1], [512, 512], [513, 775], [2251, 1223], [4096, 4096], [8192, 20]]) {
      const { tiles, xs, ys } = tilePlan(width, height, edge)
      const stride = xs.length + 1
      assert.equal(tiles.length, stride * (ys.length + 1))
      for (const [i, t] of tiles.entries()) {
        assert(t.width > 0 && t.width <= edge && t.height > 0 && t.height <= edge)
        assert(t.x >= 0 && t.y >= 0 && t.x + t.width <= width && t.y + t.height <= height)
        if (i % stride === 0) assert.equal(t.x + t.left, 0)
        else {
          const prior = tiles[i - 1]
          assert.equal(t.x + t.left, prior.x + prior.width)
          assert.equal(t.x + t.left / 2, xs[i % stride - 1])
        }
        if (i < stride) assert.equal(t.y + t.top, 0)
        else {
          const prior = tiles[i - stride]
          assert.equal(t.y + t.top, prior.y + prior.height)
          assert.equal(t.y + t.top / 2, ys[Math.floor(i / stride) - 1])
        }
        if ((i + 1) % stride === 0) assert.equal(t.x + t.width, width)
        if (i >= tiles.length - stride) assert.equal(t.y + t.height, height)
      }
    }
  }
  assert.throws(() => tilePlan(0, 42, 1024))
})

test('scale preserves odd dimensions and scene notes join the submitted prompt', () => {
  const source = { width: 503, height: 271 }
  for (const factor of [1, 2, 4, 8]) assert.deepEqual(outputSize(source, factor + '×'), {
    width: 503 * factor, height: 271 * factor,
  })
  assert.equal(outputSize({ width: 4096, height: 2160 }, 2), null)
  assert.deepEqual(outputSize({ width: 8192, height: 8192 }, 'Fit'), { width: 4096, height: 4096 })
  assert.match(creativePrompt({ scene: 'Portrait', detailPrompt: 'Fine grain' }), /^Fine grain, .*skin/)
  assert.equal(creativePrompt({ scene: 'Auto', detailPrompt: 'Fine grain' }), 'Fine grain')
})

test('Clarity queues one reviewed upload, downloads its actual result and cancels by handle', async (t) => {
  const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+sRYQAAAAASUVORK5CYII=', 'base64')
  const source = 'data:image/png;base64,' + bytes.toString('base64')
  const calls = []
  const client = { queue: {
    async submit(name, { input }) {
      assert.equal(name, 'fal-ai/clarity-upscaler')
      assert.equal(input.image_url.type, 'image/png')
      assert.deepEqual(Buffer.from(await input.image_url.arrayBuffer()), bytes)
      const { image_url, ...options } = input
      assert.deepEqual(options, {
        creativity: .37, prompt: 'Leaves', resemblance: .6, upscale_factor: 4, enable_safety_checker: true,
      })
      calls.push('submit')
      return { request_id: 'reviewed-job' }
    },
    async status(_, { requestId }) { calls.push(requestId); return { status: 'COMPLETED' } },
    async result(_, { requestId }) {
      calls.push(requestId)
      return { data: { image: { url: 'https://fal.media/result.png' } } }
    },
    async cancel(_, { requestId }) { calls.push(requestId) },
  } }
  t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(String(url), 'https://fal.media/result.png')
    return new Response(bytes, { headers: { 'content-type': 'image/png' } })
  })
  const job = { kind: 'enhance', action: 'submit', confirmed: true,
    source, prompt: 'Leaves', strength: .37, likeness: .6, factor: 4, extra: 'ignored' }
  for (const invalid of [{ source: 'https://invalid' }, { confirmed: false }, { factor: 8 },
    { strength: -1 }, { likeness: 2 }, { prompt: '  ' }])
    await assert.rejects(runMedia({ ...job, ...invalid }, client))
  assert.deepEqual(calls, [])
  const { requestId } = await runMedia(job, client)
  const handle = { kind: 'enhance', requestId }
  const result = await runMedia({ ...handle, action: 'status' }, client)
  assert.equal(result.image, source)
  await runMedia({ ...handle, action: 'cancel' }, client)
  assert.deepEqual(calls, ['submit', 'reviewed-job', 'reviewed-job', 'reviewed-job'])
})
