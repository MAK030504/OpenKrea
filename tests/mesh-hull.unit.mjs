import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hullGeometry } from '../src/tools/mesh-hull.js'
import { silhouette } from '../src/local/vendor/visual-hull.js'

test('intersect perpendicular silhouettes, keeping only real indexed faces', () => {
  const solid = (n) => new Uint8Array(n * n).fill(1)
  const narrow = (n) => Uint8Array.from({ length: n * n }, (_, i) => Math.abs((i % n) / n - 0.5) < 0.2)
  const geometry = hullGeometry((n) => [solid(n), narrow(n), narrow(n)], 2048)
  assert(geometry.index.count > 30)
  assert(geometry.index.count <= 2048 * 3)
  assert.equal(geometry.attributes.uv.count, geometry.attributes.position.count)
  const { max } = geometry.boundingBox
  assert(max.x < max.y * 0.55)
  assert(max.z < max.y * 0.55)
  for (const i of geometry.index.array) assert(i < geometry.attributes.position.count)
  geometry.dispose()
  assert.throws(() => hullGeometry((n) => [solid(n), new Uint8Array(n * n)], 2048), /overlap/)
})
test('discard white pixels and transparent backgrounds', () => {
  assert.deepEqual([...silhouette([0, 0, 0, 0, 250, 250, 250, 255, 240, 10, 232, 255])], [0, 0, 1])
})
