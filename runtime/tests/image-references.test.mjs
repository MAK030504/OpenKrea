import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runReferences } from '../adapters/image-references.mjs'

const picture = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const request = {
  kind: 'references', action: 'submit', confirmed: true, rights: true, prompt: 'A portrait',
  shape: 'square_hd', format: 'jpeg', seed: 0, appearance: picture, appearanceWeight: 0.35,
  identity: picture, identityWeight: 0.9, model_name: 'discard',
}
const layout = 'blackforestlabs/flux-3/klein/edit-image/lora'
const endpoint = 'fal-ai/lora'
const types = await readFile(new URL('../node_modules/@fal-ai/client/src/types/endpoints.d.ts', import.meta.url), 'utf8')
function schema(type, payload) {
  const block = types.split('export type ' + type + ' = {')[1].split('\n};')[0]
  for (const key of Object.keys(payload)) assert.match(block, new RegExp('\\n    ' + key + '\\??:'))
}

test('fal SDK accepts two ViT-H adapters with independent weights and a single face alone', async () => {
  const jobs = []
  const client = { queue: { submit: async (id, { input }) => {
    assert.equal(id, endpoint)
    assert.ok(types.includes('"' + id + '": {'))
    schema('loraInput', input)
    assert.equal(input.image_encoder_subfolder, 'models/image_encoder')
    assert.equal(input.model_name, 'stabilityai/stable-diffusion-xl-base-1.0')
    assert.equal(input.image_format, 'jpeg')
    assert.equal(input.image_size, 'square_hd')
    assert.equal(input.seed, 0)
    for (const item of input.ip_adapter) {
      schema('IPAdapter', item)
      assert.equal(item.path, 'h94/IP-Adapter')
      assert.equal(item.subfolder, 'sdxl_models')
      assert.equal(item.image_url.type, 'image/png')
    }
    jobs.push(input.ip_adapter.map(({ weight_name, scale }) => [weight_name, scale]))
    return { request_id: 'receipt' }
  } } }
  assert.deepEqual(await runReferences(request, client), { requestId: 'receipt' })
  await runReferences({ ...request, appearance: undefined }, client)
  const face = ['ip-adapter-plus-face_sdxl_vit-h.safetensors', 0.9]
  assert.deepEqual(jobs, [[['ip-adapter-plus_sdxl_vit-h.safetensors', 0.35], face], [face]])
})

test('layout validates source size before sending only sanitized boxes to the SDK', async () => {
  const box = { x_min: 0, x_max: 1, y_min: 0, y_max: 1 }
  const boxes = [
    { label: 'leaf', description: 'A leaf', box },
    { label: 'bud', description: 'A bud', source_image_index: 0, source_box: box, target_box: box },
  ]
  const client = { queue: { submit: async (id, { input }) => {
    assert.equal(id, layout)
    assert.ok(types.includes('"' + id + '": {'))
    schema('EditLoRAInput', input)
    schema('EditBoundingBox', input.bounding_boxes[0])
    schema('Box', input.bounding_boxes[0].box)
    schema('EditBoundingBox', input.bounding_boxes[1])
    assert.deepEqual(input.bounding_boxes, boxes)
    assert.equal(input.image_urls[0].type, 'image/png')
    assert.equal(input.output_format, 'jpeg')
    assert.equal(input.enable_prompt_expansion, false)
    return { request_id: 'receipt' }
  } } }
  const edit = { ...request, kind: 'layout', source: picture, boxes: [{ ...boxes[0], extra: 1 }, boxes[1]] }
  await runReferences(edit, client)
  await assert.rejects(runReferences({ ...edit, boxes: [] }, client), /region/)
  const tiny = { ...boxes[0], box: { ...box, x_max: 0.5 } }
  await assert.rejects(runReferences({ ...edit, boxes: [tiny] }, client), /pixel/)
})

test('invalid requests fail before an upload, status request or charge', async () => {
  for (const patch of [
    { confirmed: false }, { rights: false }, { seed: -1 }, { shape: 'any' }, { prompt: ' ' },
    { appearanceWeight: 1.1 }, { identityWeight: 0 }, { format: 'svg' }, { kind: 'constructor' },
    { identity: 'https://test.invalid/ref.png' }, { appearance: picture.replace('png', 'jpeg') },
    { identity: null, appearance: null }, { action: 'cancel', requestId: '../job' },
  ]) await assert.rejects(runReferences({ ...request, ...patch }, {}), (e) => e.constructor === Error)
})

test('rate, progress, result and cancel are bound to the right endpoint', async (t) => {
  t.mock.method(globalThis, 'fetch', async (url) => Response.json({ prices: [{
    endpoint_id: url.searchParams.get('endpoint_id'), unit_price: 1, unit: 'image', currency: 'USD',
  }] }))
  for (const [kind, id] of [['layout', layout], ['references', endpoint]]) {
    const run = (action) => runReferences({ action, kind, requestId: '123' }, { queue }, {})
    const url = 'https://fal.media/result.png'
    let status = 'IN_QUEUE'
    const queue = {
      async status(key) { assert.equal(key, id); return { status } },
      async result(key) { assert.equal(key, id); return { data: { images: [{ url }] } } },
      async cancel(key, params) { assert.equal(key, id); assert.equal(params.requestId, '123') },
    }
    assert.equal((await run('rate')).endpoint, id)
    assert.deepEqual(await run('status'), { status })
    status = 'COMPLETED'
    assert.deepEqual(await run('status'), { status, url })
    assert.deepEqual(await run('cancel'), { status: 'Cancellation requested' })
  }
})
