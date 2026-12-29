import { isDeepStrictEqual } from 'node:util'

// @imagineartofficial/sdk 0.1.0 (Apache-2.0)
// https://github.com/imagine-art/imagine-js/tree/6e81fd0c98708aa3feede66a8d7b15c78d26ef17
// https://platform.imagine.art/docs — model IDs, fields and prices come from the paired account.
const baseURL = 'https://api.imagine.art/v1'
const failed = 'ImagineArt could not finish this job. Check your generation history before trying again.'
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value)
class UserError extends Error {}

async function withClient(env, signal, operation) {
  const apiKey = env.IMAGINEART_API_KEY?.trim() || env.IMAGINE_API_KEY?.trim()
  if (!apiKey) throw Error('Set your ImagineArt API key on the paired computer and reconnect.')
  signal?.throwIfAborted()
  const { Imagine, GenerationFailedError, PollTimeoutError } = await import('@imagineartofficial/sdk')
  // No automatic retries of billable requests, including on rate limits.
  const client = new Imagine({ apiKey, baseURL, appName: 'OpenKrea', maxRetries: 0 })
  try {
    return await operation(client)
  } catch (error) {
    signal?.throwIfAborted()
    if (error instanceof UserError) throw error
    // The SDK error body can contain account details, signed links and inputs.
    if (error instanceof GenerationFailedError) throw Error(failed)
    if (error instanceof PollTimeoutError) throw Error('ImagineArt is still processing. Check your account before trying again.')
    if (error?.body?.status === 'error' && !error.status)
      throw Error('ImagineArt could not process an upload. Try a different file.')
    switch (error?.status) {
      case 400: throw Error('ImagineArt rejected these settings. Refresh the model list and check your inputs.')
      case 401: throw Error('ImagineArt rejected the key. Replace it on your paired computer and reconnect.')
      case 402: throw Error('Check your ImagineArt credit balance and the spending limit on this key.')
      case 403: throw Error('Check which models and connections your ImagineArt account allows.')
      case 404: throw Error('ImagineArt could not find this job or file. Check the account and job ID.')
      case 410: throw Error('This ImagineArt model is no longer available. Refresh and choose another model.')
      case 422:
      case 451: throw Error('ImagineArt declined this content. Change the prompt or media.')
      case 429: throw Error('ImagineArt is busy. Wait before checking again.')
      default: throw Error('Could not reach ImagineArt. Check your connection and generation history before trying again.')
    }
  }
}

async function catalog(client, signal) {
  const models = []
  const seen = new Set()
  let cursor
  do {
    const page = await client.models.list({ limit: 100, cursor }, { signal })
    models.push(...page.data.filter(model => ['image', 'video'].includes(model.type)))
    if (!page.pagination?.has_more) break
    cursor = page.pagination.next_cursor
    if (!cursor || seen.has(cursor)) throw new UserError('The ImagineArt model list was incomplete. Refresh it.')
    seen.add(cursor)
  } while (cursor)
  const costs = await client.models.cost({ signal })
  // The SDK exposes /cost but has no dedicated method for /cost/rate.
  const { usd_per_credit: usdPerCredit } = await client.request('GET', '/cost/rate', { signal })
  if (!models.length || !Number.isFinite(usdPerCredit) || usdPerCredit <= 0)
    throw new UserError('ImagineArt model prices are unavailable. Refresh the list.')
  return { models, costs, usdPerCredit }
}

function media(field, value) {
  const kind = field.name.match(/(?:^|_)(image|audio|video)_urls?$/)?.[1]
  if (typeof value !== 'string' || !kind) throw new UserError('Choose a compatible file.')
  if (value.startsWith('https://') && value.length <= (field.max_length ?? 2048) && URL.canParse(value)) {
    const link = new URL(value)
    if (!link.username && !link.password) return value
  }
  const header = /^data:(image\/(?:png|jpeg|webp|gif|avif|heic)|video\/(?:mp4|webm|quicktime|x-m4v)|audio\/(?:wav|x-wav|mpeg|mp4|aac|ogg|flac));base64,/.exec(value)
  if (!header || !header[1].startsWith(kind + '/'))
    throw new UserError('Choose a supported ' + kind + ' file or a public HTTPS link without credentials.')
  const encoded = value.slice(header[0].length)
  const bytes = Buffer.from(encoded, 'base64')
  if (!bytes.length || bytes.toString('base64') !== encoded) throw new UserError('Choose a readable ' + kind + ' file.')
  return { bytes, contentType: header[1].replace('audio/x-wav', 'audio/wav') }
}

function validatedInputs(model, { input, rights }) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(name => !model.inputs.some(field => field.name === name)))
    throw new UserError('These settings do not match the selected model. Refresh the model list.')
  const prepared = {}
  for (const field of model.inputs) {
    const { name, kind } = field
    const label = name.replaceAll('_', ' ')
    if (!Object.hasOwn(input, name)) {
      if (field.required) throw new UserError('Add the required ' + label + '.')
      continue
    }
    const value = input[name]
    if (kind === 'url' || kind === 'url_list') {
      if (rights !== true) throw new UserError('Confirm you have permission to use the media, faces and voices.')
      if (kind === 'url') prepared[name] = media(field, value)
      else {
        if (!Array.isArray(value) || value.length < (field.min_items ?? 1) || value.length > (field.max_items ?? Infinity))
          throw new UserError('Check the number of files for ' + label + '.')
        prepared[name] = value.map(item => media(field, item))
      }
      continue
    }
    const valid =
      (kind === 'string' && typeof value === 'string' && value.trim() &&
        value.length >= (field.min_length ?? 0) && value.length <= (field.max_length ?? Infinity)) ||
      (kind === 'enum' && field.values?.includes(value)) ||
      (kind === 'bool' && typeof value === 'boolean') ||
      (kind === 'int' && Number.isSafeInteger(value) && value >= (field.min ?? -Infinity) && value <= (field.max ?? Infinity)) ||
      (kind === 'draft' && validId(value))
    if (!valid) throw new UserError('Check the ' + label + ' for this model.')
    prepared[name] = value
  }
  return prepared
}

async function submit(client, request, signal) {
  if (request.confirmed !== true) throw new UserError('Review and confirm ImagineArt charges before sending.')
  const { models, costs, usdPerCredit } = await catalog(client, signal)
  const model = models.find(item => item.id === request.model)
  if (!model) throw new UserError('Choose a model available to this ImagineArt account.')
  const cost = costs[model.type + '/generate']?.[model.id]
  if (!cost || !isDeepStrictEqual(request.price, { cost, usdPerCredit }))
    throw new UserError('Refresh and review the current ImagineArt price before sending.')
  // Validate all settings before sending even one file. Never pass paths to files.upload.
  const input = validatedInputs(model, request)
  async function upload(value) {
    if (!value?.bytes) return value
    const file = await client.files.upload(value.bytes, { contentType: value.contentType, signal })
    if (file.status !== 'finished' || !file.url) throw new UserError('ImagineArt could not process this file. Choose a different file.')
    return file.url
  }
  for (const [name, value] of Object.entries(input)) {
    if (Array.isArray(value)) {
      for (let i = 0; i < value.length; i++) value[i] = await upload(value[i])
    } else input[name] = await upload(value)
  }
  signal?.throwIfAborted()
  const job = await client[model.type].generate({ model: model.id, input }, { wait: false, signal })
  if (!validId(job.id)) throw new UserError('No job ID returned. Check ImagineArt history before submitting again.')
  return { requestId: job.id }
}

function outputs(job) {
  const files = job.images?.length ? job.images : job.videos
  if (!Array.isArray(files) || !files.length)
    throw new UserError('No output found. Check this job in your ImagineArt history.')
  return files
}

async function result(job, index, binary, signal) {
  const file = Number.isInteger(index) && outputs(job)[index]
  if (!file) throw new UserError('Choose an available output from this job.')
  const url = file?.url && URL.canParse(file.url) && new URL(file.url)
  if (!url || url.protocol !== 'https:' || url.username || url.password || url.port ||
      !/(^|\.)(imagine\.art|imagineart\.ai)$/.test(url.hostname))
    throw new UserError('Open the result in ImagineArt history to download it from this storage provider.')
  const timeout = AbortSignal.timeout(300000)
  const response = await fetch(url, { redirect: 'error', signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
  const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  const accepted = job.images?.length ? /^image\/(png|jpeg|webp|avif)$/ : /^video\/(mp4|webm|quicktime)$/
  const limit = (binary ? 512 : 32) * 1024 * 1024
  if (!response.ok || !response.body || !accepted.test(mime) || Number(response.headers.get('content-length')) > limit) {
    await response.body?.cancel()
    throw new UserError('Could not save this file. Download it from ImagineArt history.')
  }
  let size = 0
  const body = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      size += chunk.byteLength
      if (size > limit) throw new UserError('File too large. Download it from ImagineArt history.')
      controller.enqueue(chunk)
    },
    flush() {
      if (!size) throw new UserError('ImagineArt returned an empty file. Check your generation history.')
    },
  }))
  const media = new Response(body, { headers: { 'Content-Type': mime } })
  if (binary) return media
  return 'data:' + mime + ';base64,' + Buffer.from(await media.arrayBuffer()).toString('base64')
}

export default {
  id: 'imagineart', contract: 'imagineart/1', version: '2.0.0',
  // Existing prompt-only shortcuts review and run the fixed ImagineArt 1.5 model.
  generate({ prompt }, env, pause, signal) {
    return withClient(env, signal, async client => {
      const job = await client.image.generate({ model: 'imagineart-1.5', input: { prompt } },
        { pollIntervalMs: pause, signal })
      return result(job, 0, false, signal)
    })
  },
  // SDK cancellation stops uploads, polling or downloads. It cannot revoke an accepted job.
  run(request, env, signal) {
    return withClient(env, signal, async client => {
      const { action, requestId, index = 0 } = request
      if (action === 'catalog') return catalog(client, signal)
      if (action === 'submit') return submit(client, request, signal)
      if (!['status', 'result'].includes(action) || !validId(requestId))
        throw new UserError('Choose an ImagineArt job to check or save.')
      const job = await client.generations.get(requestId, { signal })
      if (job.status === 'failed') return { status: 'FAILED', error: failed }
      if (action === 'result') {
        if (job.status !== 'completed') throw new UserError('Wait for ImagineArt to finish before saving.')
        if (request.binary === true) return result(job, index, true, signal)
        return { url: await result(job, index, false, signal) }
      }
      if (job.status === 'pending') return { status: 'IN_QUEUE' }
      if (job.status === 'processing') return { status: 'IN_PROGRESS' }
      if (job.status === 'completed') return { status: 'COMPLETED', count: outputs(job).length }
      throw new UserError('ImagineArt returned an unknown status. Check your generation history.')
    })
  },
}
