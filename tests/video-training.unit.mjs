import test from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync, strFromU8 } from 'fflate'
import { runMedia } from '../runtime/adapters/media.mjs'
import { trainVideo, renderVideo, trainingTransfer } from '../runtime/adapters/training.mjs'
import { freshSet, datasetZip } from '../src/tools/training-data.js'
import { uploadClips } from '../src/tools/training-video.js'

const archive = () => datasetZip({
  ...freshSet('ltx'),
  items: [1, 2, 3].map((n) => ({
    file: new File([Uint8Array.of(n)], 'original.mov', { type: 'video/quicktime' }),
    caption: 'Motion ' + n,
  })),
})

const dataURL = async (file) => 'data:application/zip;base64,' + Buffer.from(await file.arrayBuffer()).toString('base64')
const approved = { kind: 'train-video', confirmed: true, rights: true }
const settings = {
  ...approved, action: 'submit', trigger: 'MARBLE', steps: 500, rank: 32, learningRate: 0.0002,
  ratio: '9:16', resolution: 'medium',
}
const style = {
  kind: 'style-video', action: 'submit', trainer: 'receipt', confirmed: true,
  ratio: '16:9', scale: 0.8, frames: 121, prompt: 'MARBLE, a paper bird',
}
const weights = { url: 'https://v3.fal.media/video.safetensors' }
const video = { url: 'https://v3.fal.media/style.mp4' }

test('transfer actual captioned clip archive to fal SDK, train and reuse only LTX weights', async () => {
  const sent = []
  const client = {
    storage: { async upload(blob, options) {
      assert.equal(blob.type, 'application/zip')
      const zip = unzipSync(new Uint8Array(await blob.arrayBuffer()))
      assert.equal(strFromU8(zip['0.txt']), 'Motion 1')
      assert.equal(zip['2.mov'][0], 3)
      assert.equal(Object.keys(zip).length, 6)
      options.onUploadProgress({ loaded: blob.size })
      return 'https://v3.fal.media/clips.zip'
    } },
    queue: {
      async submit(endpoint, { input }) {
        sent.push({ endpoint, input })
        return { request_id: endpoint === trainVideo ? 'receipt' : 'output' }
      },
      async status() { return { status: 'COMPLETED' } },
      async result(endpoint, { requestId }) {
        if (endpoint === trainVideo) {
          assert.equal(requestId, 'receipt')
          return { data: { lora_file: weights } }
        }
        assert.equal(endpoint, renderVideo)
        assert.equal(requestId, 'output')
        return { data: { video } }
      },
    },
  }
  const runner = { media: (job) => runMedia(job, client) }
  const upload = await uploadClips({ runner, dataURL }, (await archive()).blob, new AbortController().signal, () => {})
  assert.equal(sent.length, 0)
  await assert.rejects(runner.media({ ...settings, upload, ratio: 'invalid' }), /video settings/)
  const { requestId } = await runner.media({ ...settings, upload })
  await assert.rejects(runner.media({ ...settings, upload }), /already submitted/)
  assert.equal((await runner.media({ kind: settings.kind, requestId, action: 'status' })).url, weights.url)
  const clip = await runner.media({ ...style, path: 'https://fal.media/image.safetensors' })
  assert.equal((await runner.media({ ...clip, kind: style.kind, action: 'status' })).url, video.url)
  assert.deepEqual(sent, [
    {
      endpoint: 'fal-ai/ltx23-trainer-v2/t2v',
      input: {
        training_data_url: 'https://v3.fal.media/clips.zip',
        rank: 32, learning_rate: 0.0002, resolution: 'medium', number_of_steps: 500,
        aspect_ratio: '9:16', trigger_phrase: 'MARBLE', with_audio: false,
        auto_scale_input: true, frame_rate: 24, number_of_frames: 89,
      },
    },
    {
      endpoint: 'fal-ai/ltx-2.3-22b/text-to-video/lora',
      input: {
        prompt: style.prompt, fps: 24, num_frames: 121, generate_audio: false, enable_prompt_expansion: false,
        video_size: 'landscape_16_9', enable_safety_checker: true, loras: [{ path: weights.url, scale: 0.8 }],
      },
    },
  ])
})

test('rejects wrong adapters and missing approvals, respects upload offsets, forgets discarded clips', async () => {
  const runner = (job) => runMedia(job, {
    queue: { async result() { return { data: { diffusers_lora_file: weights } } } },
  })
  await assert.rejects(runner({ ...style, confirmed: false }), /charges/)
  await assert.rejects(runner(style), /No usable file/)
  await assert.rejects(runner({ ...settings, rights: false }), /permission/)
  await assert.rejects(runner({ ...style, trainer: '../../other' }), /finished LTX/)
  const first = { ...approved, action: 'stage', offset: 0, bytes: 10, part: 'UEsDBA==' }
  await assert.rejects(runner({ ...first, confirmed: false }), /permission/)
  const { upload } = await runner(first)
  await assert.rejects(runner({ ...first, upload }), /incomplete/)
  await assert.rejects(runner({ ...approved, action: 'upload', upload }), /all the video/)
  const transfer = trainingTransfer({ ...approved, action: 'upload', upload }, (_, init) => init.signal)
  const stopped = transfer('https://fal.media/test')
  assert.equal(stopped.aborted, false)
  await runner({ ...approved, action: 'discard', upload })
  assert.equal(stopped.aborted, true)
  await assert.rejects(runner({ ...first, offset: 4, upload }), /incomplete/)
  await assert.rejects(datasetZip({ ...freshSet('ltx'), items: Array(3).fill({
    file: new File(['a'], 'a.jpg', { type: 'image/jpeg' }), caption: '',
  }) }), /MP4 or MOV/)
})

test('cancelling a transfer suppresses submission and polling never queues another job', async () => {
  const controller = new AbortController()
  const operations = []
  const runner = {
    async media(job) {
      operations.push(job.action)
      if (job.action === 'stage') controller.abort()
      return runMedia(job, {})
    },
  }
  await assert.rejects(
    uploadClips({ runner, dataURL }, (await archive()).blob, controller.signal, () => {}), /Stopped/)
  assert.deepEqual(operations, ['stage', 'discard'])
  const client = { queue: {
    async status(endpoint) {
      assert.equal(endpoint, trainVideo)
      return { status: 'IN_QUEUE', queue_position: 4 }
    },
    async cancel(endpoint, { requestId }) {
      assert.equal(endpoint, trainVideo)
      assert.equal(requestId, 'receipt')
    },
  } }
  const job = { kind: settings.kind, requestId: 'receipt' }
  assert.deepEqual(await runMedia({ ...job, action: 'status' }, client), { status: 'IN_QUEUE', position: 4 })
  assert.deepEqual(await runMedia({ ...job, action: 'cancel' }, client), { status: 'Cancellation requested' })
})
