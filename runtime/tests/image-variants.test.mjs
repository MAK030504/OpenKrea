import { test } from 'node:test'
import assert from 'node:assert/strict'
import { graph } from '../adapters/comfyui.mjs'
import { cancelLocalJob } from '../workflows/queue.mjs'
import { dimensions } from '../../src/tools/references.js'

test('Fuobe reference sampler keeps each variation seed, portrait dimensions and redraw', () => {
  for (const seed of [2147483647, 0]) {
    const input = {
      model: 'Z-Image Turbo', prompt: 'Painted porcelain', seed,
      strength: 0.42, ...dimensions('4:5', 512, 16),
    }
    const nodes = Object.values(graph(input, 'blend.png'))
    const inputs = type => nodes.find(n => n.class_type === type).inputs
    assert.equal(inputs('LoadImage').image, 'blend.png')
    assert.equal(inputs('ImageScale').width, 416)
    assert.equal(inputs('ImageScale').height, 512)
    assert.equal(inputs('KSampler').seed, seed)
    assert.equal(inputs('KSampler').denoise, input.strength)
    assert.equal(inputs('CLIPTextEncode').text, input.prompt)
  }
})

test('stop is restricted to the submitted prompt and never interrupts a different job', async () => {
  const commands = []
  const post = async (...args) => commands.push(args)
  const service = (job, version) => async url => url.endsWith('/queue')
    ? { queue_running: [[0, job]] } : { system: { comfyui_version: version } }
  await cancelLocalJob('ours', service('another', '1.0.0'), post)
  await assert.rejects(cancelLocalJob('ours', service('ours', '0.3.0'), post), /cannot safely/)
  await cancelLocalJob('ours', service('ours', '0.42.1'), post)
  assert.deepEqual(commands, [
    ...Array(3).fill(['/queue', { delete: ['ours'] }]),
    ['/interrupt', { prompt_id: 'ours' }],
  ])
})
