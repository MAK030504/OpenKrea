import { test } from 'node:test'
import assert from 'node:assert/strict'
import { composeWan, createWan, inspectWan, wan } from '../workflows/wan.mjs'
import { soundBlob } from '../workflows/video-io.mjs'
import { wav } from '../../src/tools/wave-file.js'

const image = 'data:image/png;base64,iVBORw0KGgo='
const keyframes = [0, 1.25, 3].map((time) => ({ time, image }))
const input = { action: 'submit', model: 'wan-t2v', prompt: 'A bird.', seed: 43, seconds: 3, ratio: '16:9', keyframes }
const files = { frames: ['a.png', 'b.png', 'c.png'], audio: 'track.wav' }

// Follow the image slices and joins as the encoder would. Decode nodes are
// stand-ins for counts here, with no generated media or service required.
function sequence(graph, [id]) {
  const { class_type, inputs } = graph[id]
  const { image1, image2, image, batch_index, length, batch_size, color } = inputs
  switch (class_type) {
    case 'ImageBatch': return [...sequence(graph, image1), ...sequence(graph, image2)]
    case 'ImageFromBatch': return sequence(graph, image).slice(batch_index, batch_index + length)
    case 'ImageScale': return sequence(graph, image)
    case 'LoadImage': return [image]
    case 'EmptyImage': return Array(batch_size).fill(color)
    case 'VAEDecode': return Array(graph['109'].inputs.length).fill('render')
    case 'VAEDecodeTiled': {
      const sampler = graph[inputs.samples[0]]
      const source = graph[sampler.inputs.latent_image[0]]
      return Array(source.inputs.length).fill('render')
    }
    default: throw Error('Unexpected source: ' + class_type)
  }
}

for (const variant of ['standard', 'compact']) {
  test(variant + ' uses the requested movement and sampling controls, plus an audible output route', () => {
    const graph = composeWan({ ...input, audio: 'test', steps: 16, guidance: 4.5, avoid: 'rain',
      motion: 'The bird lifts its wings.' }, undefined, 'darwin', variant, files)
    for (const node of Object.values(graph)) {
      for (const edge of Object.values(node.inputs)) if (Array.isArray(edge)) assert(graph[edge[0]])
      if (node.class_type === 'KSampler') {
        assert.equal(node.inputs.steps, 16)
        assert.equal(node.inputs.cfg, 4.5)
      }
    }
    assert.equal(graph['105'].inputs.text, 'A bird.\nThe bird lifts its wings.')
    assert.equal(graph['107'].inputs.text, 'rain')
    assert.equal(graph[graph['68'].inputs.audio[0]].inputs.audio, files.audio)
    const generated = sequence(graph, graph['68'].inputs.images)
    assert.equal(generated.length, 49)
    assert.deepEqual(generated.filter((item) => item !== 'render'), files.frames)
    for (const [i, { time }] of keyframes.entries()) assert.equal(generated[time * 16], files.frames[i])
    if (variant === 'standard') {
      const { control_masks, control_video } = graph['109'].inputs
      const mask = sequence(graph, graph[control_masks[0]].inputs.image)
      assert.deepEqual(mask, generated.map((item) => item === 'render' ? 0xffffff : 0))
      assert.deepEqual(sequence(graph, control_video), generated.map((item) => item === 'render' ? 0x808080 : item))
    } else {
      const sources = Object.values(graph).filter((node) => node.class_type === 'CosmosPredict2ImageToVideoLatent')
      assert.deepEqual(sources.map((node) => node.inputs.length), [21, 29])
      assert.deepEqual(sources[0].inputs.end_image, sources[1].inputs.start_image)
      assert(!Object.values(graph).some((node) => node.class_type === 'WanVaceToVideo'))
    }
  })
  test(variant + ' accepts a single lock anywhere and two endpoints without changing frame counts', () => {
    for (const times of [[0], [0.25], [3], [0, 3], [0, 2.75, 3]]) {
      const keyframes = times.map((time) => ({ time, image }))
      const graph = composeWan({ ...input, keyframes }, undefined, 'linux', variant, {
        frames: files.frames.slice(0, times.length),
      })
      const generated = sequence(graph, graph['68'].inputs.images)
      assert.equal(generated.length, 49)
      for (const [i, time] of times.entries()) assert.equal(generated[time * 16], files.frames[i])
      assert.equal(graph['68'].inputs.audio, undefined)
    }
  })
}

test('reject incompatible or malformed controls before inspecting the computer or uploading files', async () => {
  let seen = false
  const run = createWan({ call: async () => { seen = true } })
  for (const bad of [
    { images: [image] }, { motion: 3 }, { avoid: [] }, { steps: 2 }, { guidance: 100 },
    { keyframes: [] }, { keyframes: [null] }, { keyframes: [{ time: 1.2, image }] },
    { keyframes: [keyframes[1], keyframes[0]] }, { keyframes: [keyframes[1], keyframes[1]] },
    { keyframes: [keyframes[1], { time: 2, image }] }, { keyframes: [{ time: 6, image }] },
    { audio: 'data:audio/wav;base64,YQ==' }, { audio: 'file:///private' },
  ]) await assert.rejects(run({ ...input, ...bad }, { status() { seen = true } }))
  assert.equal(seen, false)
})

test('capabilities require actual timed picture nodes and the optional audio input', async () => {
  const files = wan.files.map(({ name }) => name)
  const required = {
    clip_name: [files], unet_name: [files], vae_name: [files], type: [['wan']],
    ...Object.fromEntries('image1 image2 image batch_index length width height crop upscale_method batch_size color channel audio'.split(' ').map((field) => [field, []])),
  }
  const inspect = (skip) => inspectWan({ comfy: true, unified: true, memoryGB: 24 }, async (url) => {
    const name = url.split('/').at(-1)
    if (name === skip) return {}
    return { [name]: { input: { required, optional: { control_video: [], control_masks: [] } } } }
  })
  assert.equal((await inspect('LoadAudio')).supportsAudio, false)
  assert.equal((await inspect('ImageBatch')).supportsKeyframes, false)
  const report = await inspect()
  assert(report.supportsKeyframes && report.supportsAudio && report.ready)
})

test('stereo sound matches every generated frame, with uploads gated before queueing', async () => {
  const length = 147000
  const wave = wav({ numberOfChannels: 2, sampleRate: 48000, length,
    getChannelData: () => new Float32Array(length).fill(0.25) }, 0, 4, 1, false)
  const audio = 'data:audio/wav;base64,' + Buffer.from(await wave.arrayBuffer()).toString('base64')
  assert.throws(() => soundBlob(audio, 4))
  let prompt
  const calls = []
  const report = { ready: true }
  const run = createWan({ inspect: async () => report, call: async (url, options) => {
    if (url.endsWith('/queue')) return { queue_pending: [], queue_running: [] }
    if (url.endsWith('/upload/image')) {
      const file = options.body.get('image')
      calls.push(file.type)
      return { name: file.name }
    }
    if (url.endsWith('/prompt')) {
      prompt = JSON.parse(options.body).prompt
      return { prompt_id: 'accepted' }
    }
    throw Error('Unexpected request')
  } })
  const context = { status: async () => ({ result: {} }) }
  await assert.rejects(run({ ...input, audio }, context), /timed pictures/)
  report.supportsKeyframes = true
  await assert.rejects(run({ ...input, audio }, context), /silent clip/)
  assert.deepEqual(calls, [])
  report.supportsAudio = true
  await run({ ...input, audio }, context)
  assert.deepEqual(calls, ['image/png', 'image/png', 'image/png', 'audio/wav'])
  assert.match(prompt['130'].inputs.audio, /\.wav$/)
  assert(!JSON.stringify(prompt).includes('base64'))
})

test('follow actual queue state and allow completion to race the history read', async () => {
  const queue = { queue_running: [], queue_pending: [] }
  const run = createWan({
    inspect: async () => ({ ready: true }),
    call: async (url) => {
      if (url.endsWith('/queue')) return queue
      if (url.endsWith('/prompt')) return { prompt_id: 'local' }
      if (url.endsWith('/history/local')) return {}
      throw Error('Unexpected request')
    },
  })
  const { id } = await run({ ...input, keyframes: undefined }, { status: async () => ({ result: {} }) })
  const poll = () => run({ model: input.model, action: 'status', id })
  queue.queue_pending = [[1, 'local']]
  assert.equal((await poll()).stage, 'queued')
  queue.queue_pending = []
  assert.equal((await poll()).stage, 'checking')
  queue.queue_running = [[1, 'local']]
  assert.equal((await poll()).stage, 'rendering')
  queue.queue_running = [[2, 'another']]
  for (let i = 0; i < 3; i++) assert.equal((await poll()).state, 'pending')
  assert.equal((await poll()).state, 'failed')
})
