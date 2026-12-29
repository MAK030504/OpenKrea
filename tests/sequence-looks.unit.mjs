import { test } from 'node:test'
import assert from 'node:assert/strict'
import { measureLook, lookDirections } from '../src/tools/sequence-looks.js'

test('camera looks derive editable notes and palette from opaque samples only', () => {
  const image = new Uint8ClampedArray([2, 32, 146, 255, 0, 0, 0, 255, 250, 255, 255, 0])
  const result = measureLook(image, true, true)
  assert.deepEqual(result.colors, ['#000000', '#022092'])
  assert.match(result.notes, /Low-key lighting/)
  assert.match(result.notes, /cool cast/)
  assert.equal(measureLook(image, false, false).notes, '')
  assert.equal(lookDirections({ look: { ...result, notes: 'Cobalt' } }), 'Cobalt, Palette #000000 #022092')
  assert.equal(lookDirections({}), '')
  assert.throws(() => measureLook(new Uint8ClampedArray(16), true, true))
})
