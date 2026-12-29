import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import { graphQueue, graphRate, oneSubmission } from '../adapters/graph-fal.mjs'

const price = { rate: 0.04, unit: 'image', currency: 'USD' }
const kinds = {
  transfer: ['fal-ai/kling-video/v3/standard/motion-control', 'fal-ai/kling-video/v3/pro/motion-control'],
  lipSync: ['fal-ai/sync-lipsync/v2'],
  reference: ['fal-ai/flux-pro/kontext', 'fal-ai/flux-kontext/dev'],
}

test('fal SDK schema, typed uploads, fresh prices and single approval per paid step', async () => {
  const types = await readFile(new URL('../node_modules/@fal-ai/client/src/types/endpoints.d.ts', import.meta.url), 'utf8')
  const jobs = []
  const run = graphQueue({ queue: {
    async submit(endpoint, { input }) {
      jobs.push({ endpoint, input })
      return { request_id: 'receipt' }
    },
    async status() { return { status: 'COMPLETED' } },
    async result() { return { data: { video: { url: 'https://fal.media/video.mp4' }, images: [{ url: 'https://fal.media/image.jpg' }] } } },
  } }, async () => price)
  for (const [kind, endpoints] of Object.entries(kinds)) {
    for (const endpoint of endpoints) {
      assert.ok(types.includes('"' + endpoint + '"'))
      const payload = { kind, action: 'submit', endpoint, confirmed: true, rights: true,
        image: 'data:image/png;base64,YQ==', prompt: 'Sunset', video: 'data:video/mp4;base64,YQ==',
        audio: 'data:audio/wav;base64,YQ==', price, arbitrary: 'discard' }
      for (const changes of [{ rights: false }, { confirmed: false }, { price: { ...price, rate: 0 } },
        { endpoint: 'https://other.example' }, kind === 'reference' ? { image: 'bad' } : { video: 'bad' }])
        await assert.rejects(run({ ...payload, ...changes }, {}))
      assert.deepEqual(await run(payload, {}), { requestId: 'receipt' })
      const { input } = jobs.at(-1)
      assert.equal(jobs.at(-1).endpoint, endpoint)
      if (kind !== 'reference') assert.equal(input.video_url.type, 'video/mp4')
      if (kind !== 'lipSync') assert.equal(input.image_url.type, 'image/png')
      if (kind === 'lipSync') assert.equal(input.audio_url.type, 'audio/wav')
      if (kind === 'reference') assert.equal(input.prompt, 'Sunset')
      if (kind === 'transfer') assert.equal(input.character_orientation, 'video')
      assert.equal(input.arbitrary, undefined)
      const job = await run({ kind, endpoint, action: 'status', requestId: 'receipt' }, {})
      assert.equal(job.url, 'https://fal.media/' + (kind === 'reference' ? 'image.jpg' : 'video.mp4'))
    }
  }
  assert.equal(jobs.length, 5)
})

test('pricing uses exact endpoint and the queue transport refuses repeat posts', async t => {
  const endpoint = kinds.transfer[0]
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.origin + url.pathname, 'https://api.fal.ai/v1/models/pricing')
    assert.equal(url.searchParams.get('endpoint_id'), endpoint)
    return Response.json({ prices: [{ endpoint_id: endpoint, unit_price: 0.1, currency: 'USD', unit: 'second' }] })
  })
  assert.equal((await graphRate(endpoint)).rate, 0.1)
  const send = oneSubmission(async () => 42)
  assert.equal(await send('https://queue.fal.run/' + endpoint, { method: 'POST' }), 42)
  assert.throws(() => send('https://queue.falrun.com/' + endpoint, { method: 'POST' }), /queue/)
  assert.equal(await send('https://queue.fal.run/status', { method: 'GET' }), 42)
})
