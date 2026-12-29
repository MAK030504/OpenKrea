// fal-js (MIT) queue and storage handle transport. See public/third-party-notices.txt.
// Schemas: https://fal.ai/models/bytedance/seedance-2.5/us/reference-to-video/api
// https://fal.ai/models/bytedance/seedance-2.5/us/text-to-video/api
// https://fal.ai/models/bytedance/seedance-2.5/us/draft/complete/api
import { canFinish, planShots, shotRatios } from './shot-plan.mjs'

const root = 'bytedance/seedance-2.5/us/'
export const continuationEndpoints = Object.freeze({
  'shot-plan': root + 'text-to-video',
  'shot-extend': root + 'reference-to-video',
  'shot-finish': root + 'draft/complete',
})
const validId = id => typeof id === 'string' && /^[\w-]{1,128}$/.test(id)

function clip(data) {
  const prefix = 'data:video/mp4;base64,'
  if (typeof data !== 'string' || !data.startsWith(prefix) || data.length > 14_700_000)
    throw Error('Use an MP4 under 11 MB for the ending.')
  const bytes = Buffer.from(data.slice(prefix.length), 'base64')
  if (bytes.length > 11_000_000 || bytes.toString('ascii', 4, 8) !== 'ftyp')
    throw Error('Use a shorter MP4 with a readable video track.')
  return new Blob([bytes], { type: 'video/mp4' })
}

function inputFor(request) {
  const { kind, resolution, shots, ratio, sound, rights, video, draftId } = request
  const format = { codec: 'H264', output_format: 'mp4' }
  if (kind === 'shot-finish') {
    if (!canFinish(request)) throw Error('The draft is missing or expired. Make a new preview.')
    if (!['1080p', '4k'].includes(resolution)) throw Error('Finish in 1080p or 4K.')
    return { ...format, draft_id: draftId, resolution }
  }
  const extend = kind === 'shot-extend'
  if (!['draft', '480p', '720p', '1080p', '4k'].includes(resolution) || typeof sound !== 'boolean')
    throw Error('Choose a video quality and sound setting.')
  if (extend && rights !== true) throw Error('Confirm permission to share the source clip.')
  if (!extend && !shotRatios.includes(ratio)) throw Error('Choose a video shape.')
  return {
    ...format,
    ...planShots(shots, extend),
    draft: resolution === 'draft',
    resolution: resolution === 'draft' ? '480p' : resolution,
    generate_audio: sound,
    aspect_ratio: extend ? 'auto' : ratio,
    ...(extend && { task: 'extension', video_urls: [clip(video)] }),
  }
}

export async function runContinuation(request, client) {
  const { action, kind, requestId } = request
  if (typeof kind !== 'string' || !Object.hasOwn(continuationEndpoints, kind))
    throw Error('Choose a supported video task.')
  const endpoint = continuationEndpoints[kind]
  if (action === 'submit') {
    if (request.confirmed !== true) throw Error('Confirm the fal charge before sending.')
    const input = inputFor(request)
    // Start the 14-day window conservatively at submission. Polling again
    // never refreshes the deadline. fal also enforces expiry and ownership.
    const startedAt = Date.now()
    const { request_id: id } = await client.queue.submit(endpoint, { input })
    if (!validId(id)) throw Error('Check your fal queue before trying again.')
    return { requestId: id, startedAt }
  }
  if (!validId(requestId)) throw Error('Select a saved video request.')
  if (action === 'cancel') {
    await client.queue.cancel(endpoint, { requestId })
    return { status: 'Cancellation requested' }
  }
  if (action !== 'status') throw Error('Choose a video request action.')
  const { status, error } = await client.queue.status(endpoint, { requestId })
  if (error || status === 'FAILED') return { status: 'FAILED' }
  if (status !== 'COMPLETED') return { status }
  const { data } = await client.queue.result(endpoint, { requestId })
  if (!/^https:\/\//.test(data?.video?.url)) throw Error('Check your video in the fal queue.')
  const result = { status, url: data.video.url, seed: data.seed }
  if (kind !== 'shot-finish' && typeof data.draft_id === 'string' && data.draft_id.length <= 8192)
    result.draftId = data.draft_id
  return result
}
