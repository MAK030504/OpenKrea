import assert from 'node:assert/strict'
import test from 'node:test'
import { liveQueue, liveSize } from '../src/tools/live-redraw.js'
import { graph } from '../runtime/adapters/comfyui.mjs'

test('draw, text and HD requests agree with native graph dimensions and denoise', () => {
  const hd = liveSize('Z-Image Turbo', '2:3', '1024')
  assert.deepEqual(hd, { width: 688, height: 1024, quality: 'full' })
  const fast = liveSize('Z-Image Turbo', '3:2', '512')
  assert.deepEqual(fast, { width: 512, height: 336, quality: undefined })
  assert.equal(liveSize('v1-5-pruned-emaonly.safetensors', '1:1', '1024').width, 512)
  assert.equal(liveSize('sd_xl_base_1.0.safetensors', '1:1', '1024').width, 1024)
  for (const size of [hd, fast]) {
    for (const src of ['drawing.png', undefined]) {
      const nodes = Object.values(graph({
        ...size, prompt: 'Poppies in a vase', seed: 6, strength: 0.55, model: 'Z-Image Turbo',
      }, src))
      const input = nodes.find((n) => n.class_type === (src ? 'ImageScale' : 'EmptySD3LatentImage'))
      assert.equal(input.inputs.width, size.width)
      assert.equal(input.inputs.height, size.height)
      assert.equal(nodes.find((n) => n.class_type === 'KSampler').inputs.denoise, src ? 0.55 : 1)
    }
  }
})

test('only the latest edit is sent and an invalidated ticket cannot be accepted', async () => {
  const sent = []
  let version = 1
  let enabled = true
  const queue = liveQueue(() => ({ value: 0 }), () => enabled, () => sent.push(version))
  const ticket = queue.begin(false)
  assert.equal(ticket.current(), true)
  for (; version < 6; version++) queue.requestFrame()
  assert.equal(ticket.current(), false)
  queue.finish(false)
  await new Promise((resolve) => setTimeout(resolve, 10))
  const second = queue.begin(true)
  assert.deepEqual(sent, [6])
  assert.match(second.elapsed(), /^\d+ ms$/)
  enabled = false
  queue.requestFrame()
  queue.finish(false)
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.deepEqual(sent, [6])
  assert.equal(second.current(), false)
})
