// Model IDs are the only configurable part of the URL. A document can never
// override the host that receives a runner credential or supply an upload URL.
const menu = new Map([
  ['interpolate', ['fal-ai/rife/video']],
  ['transfer', ['fal-ai/kling-video/v3/standard/motion-control', 'fal-ai/kling-video/v3/pro/motion-control']],
  ['lipSync', ['fal-ai/sync-lipsync/v2']],
  ['reference', ['fal-ai/flux-pro/kontext', 'fal-ai/flux-kontext/dev']],
  ['schnell', ['fal-ai/flux/schnell']],
])
function file(data, mime) {
  const match = typeof data === 'string' && data.match(/^data:([\w/-]+);base64,([\w+/]+={0,2})$/)
  if (!match || !mime.includes(match[1])) throw Error('Check the connected media format.')
  return new Blob([Buffer.from(match[2], 'base64')], { type: match[1] })
}
export async function graphRate(endpoint, key) {
  const url = new URL('https://api.fal.ai/v1/models/pricing')
  url.searchParams.set('endpoint_id', endpoint)
  const reply = await fetch(url, {
    headers: { Authorization: 'Key ' + key }, redirect: 'error', signal: AbortSignal.timeout(10000)
  })
  if (!reply.ok) throw Error('Pricing unavailable. Check your fal account and try again.')
  const price = (await reply.json()).prices?.find(p => p.endpoint_id === endpoint)
  if (!price || !Number.isFinite(price.unit_price) || price.unit_price < 0 ||
      !price.unit || !price.currency) throw Error('No rate returned for this model.')
  return { endpoint, rate: price.unit_price, unit: price.unit, currency: price.currency }
}
export function graphQueue(client, price = graphRate) {
  return async (request, env) => {
    const { kind, endpoint, action, requestId } = request
    if (!menu.get(kind)?.includes(endpoint)) throw Error('Choose a supported fal endpoint.')
    if (action === 'rate') return price(endpoint, env.FAL_KEY)
    if (kind === 'schnell') throw Error('Use the image service.')
    if (action === 'submit') {
      if (request.confirmed !== true || request.rights !== true)
        throw Error('Confirm permission and provider charges before sending.')
      const image = () => file(request.image, ['image/png', 'image/jpeg', 'image/webp'])
      const video = () => file(request.video, ['video/mp4', 'video/webm'])
      let input
      if (kind === 'interpolate') {
        if (![1, 2, 3].includes(request.frames)) throw Error('Choose one to three intermediate frames.')
        input = {
          video_url: video(),
          num_frames: request.frames,
          fps: 24,
          use_calculated_fps: false,
          use_scene_detection: false,
          loop: false,
        }
      } else if (kind === 'reference') {
        if (typeof request.prompt !== 'string' || !request.prompt.trim() || request.prompt.length > 1200)
          throw Error('Enter an edit instruction up to 1200 characters.')
        input = { image_url: image(), prompt: request.prompt }
      } else if (kind === 'transfer') {
        input = { video_url: video(), image_url: image(), character_orientation: 'video' }
      } else input = { video_url: video(), audio_url: file(request.audio, ['audio/wav']) }
      const live = await price(endpoint, env.FAL_KEY)
      if (['unit', 'currency', 'rate'].some(k => live[k] !== request.price?.[k]))
        throw Error('The price changed. Review the new rate.')
      const result = await client.queue.submit(endpoint, { input })
      return { requestId: result.request_id }
    }
    if (!/^[\w-]{1,128}$/.test(requestId || '')) throw Error('Invalid job receipt.')
    if (action === 'cancel') {
      await client.queue.cancel(endpoint, { requestId })
      return { status: 'Cancellation requested' }
    }
    if (action !== 'status') throw Error('Unknown queue action.')
    const { status } = await client.queue.status(endpoint, { requestId })
    if (status !== 'COMPLETED') return { status }
    const { data } = await client.queue.result(endpoint, { requestId })
    const url = (kind === 'reference' ? data.images?.[0] : data.video)?.url
    if (!/^https:\/\/(?:[\w-]+\.)*fal\.media\//i.test(url)) throw Error('Invalid provider result.')
    return { status, url }
  }
}

// fal-js has its own retry policy for queue submissions. Keep automatic retries
// for reads and uploads, but never repeat a potentially accepted billable POST.
export function oneSubmission(send = fetch) {
  let started = false
  return (url, init) => {
    if (init?.method?.toUpperCase() === 'POST' && new URL(url).hostname.startsWith('queue.')) {
      if (started) throw Error('Check your fal queue before submitting again.')
      started = true
    }
    return send(url, { ...init, redirect: 'error' })
  }
}
