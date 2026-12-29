import { test } from 'node:test'
import assert from 'node:assert/strict'
import { keyAt } from '../src/local/vendor/fuobe/camera-path.js'
import { locate } from '../src/tools/shot-render.js'

const a = { t: 0, x: 0, y: 0, z: 2, aimX: 0, aimY: 0, aimZ: 0, lens: 24, ease: 'Linear' }
const b = { t: 0.25, x: 1, y: 0.1, z: 3, aimX: 0.5, aimY: 0.2, aimZ: -1, lens: 56, ease: 'Linear' }
const c = { ...a, t: 1, ease: 'Accelerate' }

test('the camera follows explicit shot timing, interpolating every channel', () => {
  const keys = [a, b, c]
  assert.deepEqual(keyAt(keys, 0), a)
  assert.deepEqual(keyAt(keys, 1), c)
  const timeline = [{ seconds: 1 }, { seconds: 8 }]
  const mark = (time) => keyAt(keys, locate(timeline, time).progress)
  assert.deepEqual(mark(2), {
    t: 0.125, x: 0.5, y: 0.05, z: 2.5, aimX: 0.25, aimY: 0.1, aimZ: -0.5, lens: 40, ease: 'Linear',
  })
  assert.equal(mark(3).lens, 56)
  assert.equal(mark(6).lens, 48)
  assert.equal(mark(6).x, 0.75)
  assert.equal(mark(9).x, 0)
})
