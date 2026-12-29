import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
import { appliedStyle, sourceDetails, sourceLinks } from '../src/tools/asset-source.js'
import { privateInputs, retryInputs } from '../src/tools/image-actions.js'
import { archive } from '../src/tools/file-import.js'
import { photos } from '../src/photos.js'

const src = 'data:image/png;base64,AQID'
const files = ['original', 'duplicate'].map((id) => ({ id, src, title: id }))
const runner = { checkpoint: () => 'Z-Image Turbo', mode: () => 'comfyui', pixel: () => false }
const recipe = { model: 'Z-Image Turbo', referenceCount: 2, draft: 'A wave', seed: 0 }

test('matching pixels retain selected file identity and fail closed on deletion', () => {
  const generationContext = privateInputs(runner, [src, src], files, ['duplicate', 'original'])
  assert.deepEqual(generationContext.refs, [{ id: 'duplicate' }, { id: 'original' }])
  const row = { generationContext, recipe }
  assert.deepEqual(sourceLinks(row, files).map((ref) => ref.source.id), ['duplicate', 'original'])
  assert.deepEqual(retryInputs(row, runner, files), [src, src])
  assert.throws(() => retryInputs(row, runner, [files[0]]), /Restore/)
  assert.throws(() => privateInputs(runner, [src], [files[0]], ['duplicate']), /Restore/)
  assert.match(sourceLinks(row, [files[0]])[0].reason, /removed/)
  assert.match(sourceLinks(row, [{ ...files[1], deletedAt: 1 }])[0].reason, /Trash/)
  assert.equal(sourceLinks({ generationContext: privateInputs(runner, [src], files) }, files)[0].canvas, src)
  assert.equal(sourceLinks({ generationContext: privateInputs(runner, [photos[0]], files) }, files)[0].example.id, 'sample-0')
})

test('training provenance and related styles remain distinct in the project and private in archives', async () => {
  const jobs = [
    { requestId: 'related-job', url: 'https://example.invalid/other' },
    { requestId: 'source-job', url: 'https://example.invalid/trained' },
  ]
  const item = {
    id: 'result', src, title: 'Result', recipe: { ...recipe, extra: 'sensitive' },
    provenance: { styleJob: 'source-job', requestId: 'private-run', styleStrength: 0 },
    generationContext: { linkedStyle: 'related-job', refs: [{ snapshot: src }] },
  }
  assert.equal(appliedStyle(item, jobs), jobs[1])
  assert.equal(appliedStyle(item, jobs.slice(0, 1)), undefined)
  const details = Object.fromEntries(sourceDetails(item))
  assert.equal(details.Seed, 0)
  assert.equal(details.Strength, 0)
  assert.equal(details['Training ID'], 'source-job')
  assert.equal(details['Generation ID'], 'private-run')
  for (const includeInfo of [true, false]) {
    const blob = await archive([item], null, includeInfo)
    const entries = unzipSync(new Uint8Array(await blob.arrayBuffer()))
    assert.deepEqual([...entries['result.png']], [1, 2, 3])
    if (!includeInfo) assert.deepEqual(Object.keys(entries), ['result.png'])
    else {
      const json = strFromU8(entries['index.json'])
      assert.deepEqual(JSON.parse(json)[0].recipe, recipe)
      assert.doesNotMatch(json, /sensitive|source-job|related-job|private-run|snapshot|data:image/)
    }
  }
})
