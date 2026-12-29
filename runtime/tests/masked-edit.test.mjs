import { test } from 'node:test'
import assert from 'node:assert/strict'
import { selection } from '../workflows/masked-edit.mjs'
import { graph, createProviders } from '../providers.mjs'
const png =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
test('validate type, mask size and reference before any file is sent', async () => {
  assert.equal(selection({ image: png }), undefined)
  assert.ok(selection({ mask: png, image: png }).length > 0)
  assert.throws(() => selection({ mask: png }), /picture/)
  assert.throws(() => selection({ image: png, mask: png.replace('png', 'jpeg') }), /grayscale/)
  assert.throws(() => selection({ image: png, mask: 'data:image/png;base64,AA==' }), /grayscale/)
  const bytes = Buffer.from(png.split(',')[1], 'base64')
  bytes.writeUInt32BE(2, 16)
  assert.throws(
    () => selection({ image: png, mask: 'data:image/png;base64,' + bytes.toString('base64') }),
    /match/,
  )
  assert.throws(
    () =>
      selection({ image: png, mask: 'data:image/png;base64,' + Buffer.alloc(4194305).toString('base64') }),
    /4 MiB/,
  )
  await assert.rejects(
    createProviders({}, { FAL_KEY: 'unusable' }).generate({
      prompt: 'select',
      provider: 'fal',
      mask: png,
    }),
    /ComfyUI/,
  )
})
for (const model of ['Z-Image Turbo', 'test.safetensors'])
  test('mask and source share exact geometry for ' + model, () => {
    const input = { model, width: 854, height: 512, prompt: 'Winter sky', seed: 16 }
    const result = graph(input, 'landscape.png', 'mask.png')
    const key = (name) => Object.keys(result).find((id) => result[id].class_type === name)
    const sampler = result[key('KSampler')].inputs
    const original = graph(input, 'landscape.png')
    assert.equal(result['910'].inputs.image, 'mask.png')
    for (const k of ['width', 'height', 'crop'])
      assert.equal(result['911'].inputs[k], result[key('ImageScale')].inputs[k])
    assert.equal(result['912'].inputs.channel, 'red')
    assert.deepEqual(result['913'].inputs.samples, original[key('KSampler')].inputs.latent_image)
    assert.deepEqual(sampler.latent_image, [key('SetLatentNoiseMask'), 0])
    assert.deepEqual(result[key('SaveImage')].inputs.images, [key('ImageCompositeMasked'), 0])
    assert.deepEqual(result['914'].inputs.source, original[key('SaveImage')].inputs.images)
    assert.deepEqual(result['914'].inputs.destination, [key('ImageScale'), 0])
    assert.deepEqual(result['914'].inputs.mask, result['913'].inputs.mask)
    assert.equal(original['910'], undefined)
    assert.throws(() => graph(input, undefined, 'mask.png'), /reference/)
  })
