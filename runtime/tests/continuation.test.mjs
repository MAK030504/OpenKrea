import test from 'node:test'
import assert from 'node:assert/strict'
import { runMedia } from '../adapters/media.mjs'
import { canFinish, draftLifetime, planShots } from '../adapters/shot-plan.mjs'

const shots = [{ text: 'Glide over the bay.', seconds: 5 }, { text: 'A gull takes off.', seconds: 3 }]
const plan = {
  kind: 'shot-plan', action: 'submit', shots, sound: true, ratio: '16:9',
  resolution: 'draft', confirmed: true,
}
const mp4 = 'data:video/mp4;base64,' + Buffer.from('\x00\x00\x00\x18ftypmp42').toString('base64')
const extend = { ...plan, kind: 'shot-extend', video: mp4, rights: true }

function queue() {
  const calls = []
  return {
    calls,
    queue: {
      async submit(endpoint, { input }) {
        calls.push({ endpoint, input })
        return { request_id: 'shot_1' }
      },
      async status(endpoint, { requestId }) {
        calls.push({ endpoint, requestId })
        return { status: 'COMPLETED' }
      },
      async result(endpoint, { requestId }) {
        calls.push({ endpoint, requestId })
        return { data: { draft_id: 'provider-id', seed: 42, video: { url: 'https://fal.media/test.mp4' } } }
      },
      async cancel(endpoint, { requestId }) { calls.push({ endpoint, requestId }) },
    },
  }
}

test('multi-shot is one timed request and promotion uses only the actual provider draft', async () => {
  const sdk = queue()
  const job = await runMedia(plan, sdk)
  assert.equal(job.requestId, 'shot_1')
  const { input, endpoint } = sdk.calls[0]
  assert.equal(endpoint, 'bytedance/seedance-2.5/us/text-to-video')
  assert.equal(input.prompt, '[0s–5s] Glide over the bay.\nCut to [5s–8s] A gull takes off.')
  assert.equal(input.duration, '8')
  assert.equal(input.draft, true)
  assert.equal(input.resolution, '480p')
  assert.equal(input.generate_audio, true)
  const result = await runMedia({ ...job, kind: plan.kind, action: 'status' }, sdk)
  assert.equal(result.draftId, 'provider-id')
  assert.equal(result.url, 'https://fal.media/test.mp4')
  assert.equal(result.seed, 42)
  const finish = { ...plan, ...job, ...result, kind: 'shot-finish', resolution: '4k' }
  await runMedia(finish, sdk)
  assert.equal(sdk.calls.at(-1).endpoint, 'bytedance/seedance-2.5/us/draft/complete')
  assert.deepEqual(sdk.calls.at(-1).input, {
    resolution: '4k', draft_id: 'provider-id', codec: 'H264', output_format: 'mp4',
  })
  assert.ok(canFinish(finish, job.startedAt + draftLifetime - 1))
  assert.equal(canFinish(finish, job.startedAt + draftLifetime), false)
  await assert.rejects(runMedia({ ...finish, startedAt: Date.now() - draftLifetime }, sdk), /expired/)
  await assert.rejects(runMedia({ ...finish, resolution: '720p' }, sdk), /1080p/)
  await assert.rejects(runMedia({ ...finish, draftId: '' }, sdk), /missing/)
  assert.equal(sdk.calls.length, 4)
})

test('extension supplies a clip to the native extension task, without forwarding arbitrary fields', async () => {
  const sdk = queue()
  const job = await runMedia({ ...extend, sound: false, resolution: '720p', url: 'ignore' }, sdk)
  const { input, endpoint } = sdk.calls[0]
  assert.equal(endpoint, 'bytedance/seedance-2.5/us/reference-to-video')
  assert.equal(input.task, 'extension')
  assert.equal(input.aspect_ratio, 'auto')
  assert.equal(input.video_urls[0].type, 'video/mp4')
  assert.match(input.prompt, /@Video1/)
  assert.equal(input.url, undefined)
  assert.equal(input.generate_audio, false)
  assert.equal(input.draft, false)
  await runMedia({ ...job, kind: extend.kind, action: 'cancel' }, sdk)
  assert.deepEqual(sdk.calls[1], { endpoint, requestId: 'shot_1' })
})

test('no provider call for invalid timing, missing permission, arbitrary URLs or missing confirmation', async () => {
  const sdk = queue()
  for (const patch of [
    { confirmed: false }, { rights: false }, { video: 'https://example.org/file.mp4' },
    { video: 'data:video/mp4;base64,YQ==' }, { shots: [] }, { resolution: '360p' },
    { shots: [{ seconds: 2, text: 'too short' }] }, { shots: [{ seconds: 4, text: '  ' }] },
  ]) await assert.rejects(runMedia({ ...extend, ...patch }, sdk))
  assert.throws(() => planShots([{ text: 'a', seconds: 30 }, ...shots]), /4–30/)
  assert.throws(() => planShots([{ text: '@start', seconds: 4 }]), /keyframes/)
  assert.throws(() => planShots([{ text: 'a', seconds: 4.5 }]), /whole/)
  assert.equal(sdk.calls.length, 0)
})
