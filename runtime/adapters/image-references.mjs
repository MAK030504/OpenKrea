// fal-js handles nested Blob uploads and the job queue. See NOTICE-image-references.txt.
// Only select hosted model files here. A document cannot supply a URL or weights path.
import { imageSize } from 'image-size'
import { graphRate } from './graph-fal.mjs'
import { validateBoxes } from './region-layout.mjs'

const models = {
  references: 'fal-ai/lora',
  layout: 'blackforestlabs/flux-3/klein/edit-image/lora',
}
const sizes = ['square', 'square_hd', 'landscape_4_3', 'portrait_4_3', 'landscape_16_9', 'portrait_16_9']
// Both Plus variants use ViT-H, not the original SDXL adapter's bigG encoder.
const encoder = {
  image_encoder_path: 'h94/IP-Adapter',
  image_encoder_subfolder: 'models/image_encoder',
  image_encoder_weight_name: 'model.safetensors',
}

function picture(src) {
  const match = typeof src === 'string' &&
    /^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/]+={0,2})$/.exec(src)
  const invalid = 'Choose a PNG, JPEG or WebP picture.'
  if (!match) throw Error(invalid)
  const bytes = Buffer.from(match[2], 'base64')
  let dims
  try {
    dims = imageSize(bytes)
  } catch {
    throw Error(invalid)
  }
  if (!dims.width || !dims.height || (dims.type === 'jpg' ? 'jpeg' : dims.type) !== match[1])
    throw Error(invalid)
  return { file: new Blob([bytes], { type: 'image/' + match[1] }), ...dims }
}

function references(request, format) {
  if (!sizes.includes(request.shape)) throw Error('Choose a supported image shape.')
  const adapters = []
  for (const key of ['appearance', 'identity']) {
    if (!request[key]) continue
    const scale = request[key + 'Weight']
    if (!Number.isFinite(scale) || scale < 0.05 || scale > 1)
      throw Error('Choose a reference weight from 5% to 100%.')
    adapters.push({
      ...encoder,
      path: 'h94/IP-Adapter',
      subfolder: 'sdxl_models',
      weight_name: key === 'identity'
        ? 'ip-adapter-plus-face_sdxl_vit-h.safetensors'
        : 'ip-adapter-plus_sdxl_vit-h.safetensors',
      image_url: picture(request[key]).file,
      scale,
    })
  }
  if (!adapters.length) throw Error('Add a style picture or a portrait first.')
  return {
    ...encoder,
    model_name: 'stabilityai/stable-diffusion-xl-base-1.0',
    image_size: request.shape,
    image_format: format,
    ip_adapter: adapters,
  }
}

function layout({ source, boxes }, format) {
  const { file, width, height } = picture(source)
  const bounding_boxes = validateBoxes(boxes, width, height)
  if (!bounding_boxes?.length) throw Error('Add a region first.')
  return {
    image_urls: [file],
    bounding_boxes,
    output_format: format,
    enable_prompt_expansion: false,
  }
}

export async function runReferences(request, client, env) {
  const { action, kind, requestId, prompt, seed, format = 'png' } = request
  if (typeof kind !== 'string' || !Object.hasOwn(models, kind))
    throw Error('Choose a reference or layout tool.')
  const endpoint = models[kind]
  if (action === 'rate') return graphRate(endpoint, env.FAL_KEY)
  if (action === 'submit') {
    if (request.confirmed !== true || request.rights !== true)
      throw Error('Confirm permission and provider charges before sending.')
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000)
      throw Error('Enter an instruction of up to 2,000 characters.')
    if (seed !== undefined && (!Number.isSafeInteger(seed) || seed < 0 || seed > 2147483647))
      throw Error('Choose a seed between 0 and 2147483647.')
    if (!['jpeg', 'png'].includes(format)) throw Error('Choose PNG or JPEG.')
    const input = {
      prompt: prompt.trim(),
      ...(seed !== undefined && { seed }),
      enable_safety_checker: true,
      ...(kind === 'layout' ? layout(request, format) : references(request, format)),
    }
    const { request_id } = await client.queue.submit(endpoint, { input })
    if (!request_id) throw Error('Check your fal queue before submitting again.')
    return { requestId: request_id }
  }
  if (typeof requestId !== 'string' || !/^[\w-]{1,128}$/.test(requestId))
    throw Error('Invalid reference job.')
  if (action === 'cancel') {
    await client.queue.cancel(endpoint, { requestId })
    return { status: 'Cancellation requested' }
  }
  if (action !== 'status') throw Error('Unknown reference action.')
  const { status } = await client.queue.status(endpoint, { requestId })
  if (status !== 'COMPLETED') return { status }
  const { data } = await client.queue.result(endpoint, { requestId })
  const url = data?.images?.[0]?.url
  if (data?.has_nsfw_concepts?.[0] || typeof url !== 'string' || !/^https:\/\/(?:[\w-]+\.)*fal\.media\//i.test(url))
    throw Error('No usable image returned. Check your fal queue.')
  return { status, url }
}
