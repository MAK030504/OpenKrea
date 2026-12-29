// Fixed fal-ai/clarity-upscaler request. @fal-ai/client ClarityUpscalerInput
// https://fal.ai/models/fal-ai/clarity-upscaler/api
import { readImage } from '../transport.mjs'

const endpoint = 'fal-ai/clarity-upscaler'
const validId = (id) => typeof id === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(id)
const unit = (value) => Number.isFinite(value) && value >= 0 && value <= 1

export async function clarity(job, client) {
  if (job.action === 'submit') {
    if (job.confirmed !== true) throw Error('Review the image and charges before sending.')
    const { prompt, source, factor, strength, likeness } = job
    if (typeof source !== 'string' || !source.startsWith('data:image/png;base64,') || source.length > 15_000_000)
      throw Error('Use a smaller PNG image.')
    const bytes = Buffer.from(source.slice(22), 'base64')
    if (bytes.length < 24 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a')
      throw Error('Select a PNG image.')
    if (!unit(strength) || !unit(likeness) || ![1, 2, 4].includes(factor) ||
      typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000)
      throw Error('Review the scale and creative settings.')
    const w = bytes.readUInt32BE(16) * factor, h = bytes.readUInt32BE(20) * factor
    if (!w || !h || w > 8192 || h > 8192 || w * h > 4096 ** 2)
      throw Error('Choose a smaller picture or scale.')
    const { request_id } = await client.queue.submit(endpoint, {
      input: {
        image_url: new Blob([bytes], { type: 'image/png' }),
        prompt,
        upscale_factor: factor,
        creativity: strength,
        resemblance: likeness,
        enable_safety_checker: true,
      },
    })
    if (!validId(request_id)) throw Error('Check your fal history before trying again.')
    return { requestId: request_id }
  }
  if (!validId(job.requestId)) throw Error('Invalid enhancement job.')
  const params = { requestId: job.requestId }
  if (job.action === 'cancel') {
    await client.queue.cancel(endpoint, params)
    return { status: 'Cancellation requested' }
  }
  if (job.action !== 'status') throw Error('Choose a valid enhancement action.')
  const { status } = await client.queue.status(endpoint, params)
  if (status !== 'COMPLETED') return { status }
  const { data } = await client.queue.result(endpoint, params)
  const url = new URL(data.image.url)
  if (url.protocol !== 'https:' || !/(^|\.)fal\.media$/i.test(url.hostname))
    throw Error('Check the image in your fal history.')
  return { status, image: await readImage(url) }
}
