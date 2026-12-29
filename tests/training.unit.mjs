import test from 'node:test'
import assert from 'node:assert/strict'
import { strFromU8, unzipSync } from 'fflate'
import { datasetZip, freshSet, validateSet } from '../src/tools/training-data.js'
import { runMedia } from '../runtime/adapters/media.mjs'

const example = () => ({
  ...freshSet(),
  trigger: 'ARCS',
  items: [1, 2, 3].map((n) => ({
    file: new File([Uint8Array.of(n)], 'duplicate.png', { type: 'image/png' }),
    caption: n === 3 ? 'White clouds' : '',
  })),
})

test('FLUX archives preserve every original and caption without filenames or internal metadata', async () => {
  const project = example()
  const { blob, captions } = await datasetZip(project)
  const data = unzipSync(new Uint8Array(await blob.arrayBuffer()))
  assert.equal(captions, true)
  assert.deepEqual(Object.keys(data), ['0.png', '0.txt', '1.png', '1.txt', '2.png', '2.txt'])
  assert.equal(strFromU8(data['1.txt']), 'ARCS')
  assert.equal(strFromU8(data['2.txt']), 'ARCS, White clouds')
  assert.equal(data['2.png'][0], 3)
  const exported = await datasetZip(project, { exporting: true })
  const zip = unzipSync(new Uint8Array(await exported.blob.arrayBuffer()))
  const metadata = JSON.parse(strFromU8(zip['openkrea.json']))
  assert.equal(metadata.steps, 500)
  assert.equal(metadata.files[2].caption, 'White clouds')
  assert.equal(metadata.model, 'flux')
})

test('trainer retains trigger-only behavior unless custom captions require caption mode', async () => {
  const project = example()
  for (const captions of [true, false]) {
    if (!captions) project.items[2].caption = ''
    const zip = await datasetZip(project)
    const source = 'data:application/zip;base64,' + Buffer.from(await zip.blob.arrayBuffer()).toString('base64')
    const request = { kind: 'train', action: 'submit', confirmed: true, trigger: 'ARCS',
      rights: true, source, steps: 1000, captions: zip.captions }
    const client = { queue: { async submit(endpoint, { input }) {
      assert.equal(endpoint, 'fal-ai/flux-lora-fast-training')
      assert.equal(input.is_style, !captions)
      assert.equal(input.trigger_word, 'ARCS')
      assert.equal(input.create_masks, false)
      assert.equal(input.data_archive_format, 'zip')
      assert.equal(input.images_data_url.type, 'application/zip')
      return { request_id: 'trained' }
    } } }
    assert.deepEqual(await runMedia(request, client), { requestId: 'trained' })
    await assert.rejects(runMedia({ ...request, rights: false }, client), /rights/)
    await assert.rejects(runMedia({ ...request, confirmed: false }, client), /Confirm/)
  }
})

test('partial sets are editable, invalid inputs and interrupted work cannot be submitted', async () => {
  validateSet(freshSet(), true)
  assert.throws(() => validateSet(freshSet()), /3–30/)
  assert.throws(() => validateSet({ ...example(), trigger: 'bad value' }), /trigger/)
  assert.throws(() => validateSet({ ...example(), model: 'other' }), /trainer/)
  await assert.rejects(datasetZip(example(), { signal: AbortSignal.abort() }), { name: 'AbortError' })
})
