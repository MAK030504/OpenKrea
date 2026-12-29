import test from 'node:test'
import assert from 'node:assert/strict'
import { createMotion, layer, parseMotion } from '../src/tools/motion-engine.js'
import { rigPose, moveLayer } from '../src/tools/motion-rig.js'
import { bounceKeys } from '../src/tools/motion-bounce.js'

test('linked layers follow translation, rotation, scale and opacity through a chain', () => {
  const layers = [layer('Circle'), layer('Bar', { parent: 0 }), layer('Text', { parent: 1 })]
  layers[2].keys[0].x = 60
  const pose = rigPose(layers, [
    { ...layers[0].keys[0], angle: 90, x: 60, scale: 200, alpha: 50 },
    layers[1].keys[0], layers[2].keys[0],
  ], 1000, 500)[2]
  assert.equal(pose.alpha, 0.5)
  assert.ok(Math.abs(pose.matrix[4] - 600) < 0.001)
  assert.ok(Math.abs(pose.matrix[5] - 450) < 0.001)
  assert.ok(Math.abs(pose.drag(0, 0.2)[0] - 0.05) < 0.001)
  assert.equal(moveLayer(layers, 0, 1), 1)
  assert.equal(layers[2].parent, 0)
  assert.equal(layers[0].parent, 1)
  moveLayer(layers, 0, 0)
  assert.equal(layers[1].parent, undefined)
})

test('rig imports reject cycles, broken parents and invalid pivots', () => {
  const data = createMotion()
  data.layers[0].parent = 1
  data.layers[1].pivotX = -14
  assert.deepEqual(parseMotion(data), data)
  for (const setting of [{ parent: 0 }, { parent: 1 }, { parent: -1 }, { parent: NaN }, { pivotY: 80 }]) {
    const copy = structuredClone(data)
    Object.assign(copy.layers[1], setting)
    assert.throws(() => parseMotion(copy), /Invalid Motion/)
  }
})

test('Matter produces deterministic, bounded, editable keys with floor rebound', () => {
  const data = createMotion()
  for (const type of ['Circle', 'Bar']) {
    const part = layer(type)
    const options = { push: 0, lift: 0, gravity: 100, bounce: 85 }
    const keys = bounceKeys(part, data.ratio, data.seconds, options)
    assert.deepEqual(keys, bounceKeys(part, data.ratio, data.seconds, options))
    assert.ok(keys.length <= 24)
    assert.ok(keys.some((k) => k.y > 80))
    assert.ok(keys.some((k, i) => i && k.y < keys[i - 1].y - 3))
    assert.equal(keys[0].t, 0)
    assert.equal(keys.at(-1).t, 1000)
    assert.equal(parseMotion({ ...data, layers: [{ ...part, keys }] }).layers.length, 1)
    assert.throws(() => bounceKeys({ ...part, parent: 0 }, data.ratio, data.seconds, options))
  }
})
