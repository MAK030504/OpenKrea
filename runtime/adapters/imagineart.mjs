import { isDeepStrictEqual } from 'node:util'
import { setTimeout as wait } from 'node:timers/promises'
import { quote } from '../../rates/imagineart-rates.mjs'

// @imagineartofficial/sdk 0.1.0 (Apache-2.0)
// https://github.com/imagine-art/imagine-js/tree/6e81fd0c98708aa3feede66a8d7b15c78d26ef17
// https://platform.imagine.art/docs — model IDs, fields and prices come from the paired account.
const baseURL = 'https://api.imagine.art/v1'
const failed = 'Generation failed. ImagineArt refunded the credits. Check the settings before trying again.'
const validId = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value)
class UserError extends Error {}

function retired(model) {
  const replacement = model?.replaced_by
  return new UserError('This ImagineArt model is no longer available. ' +
    (typeof replacement === 'string' && /^[\w.-]{1,128}$/.test(replacement)
      ? 'Review ' + replacement + ' as a replacement.' : 'Refresh the list and choose another model.'))
}

async function withClient(env, signal, operation, modelId) {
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
    switch (error?.status) {
      case 400: throw Error('ImagineArt rejected these settings. Refresh the model list and check your inputs.')
      case 401: throw Error('This ImagineArt key is invalid or inactive. Check or replace it on your paired computer and reconnect.')
      case 402:
        if (error.code === 1101) throw Error('Insufficient ImagineArt credits. Add credits or choose a less expensive model.')
        if (error.code === 1210) throw Error('This key reached a spending limit. Ask your ImagineArt administrator to review the limit.')
        throw Error('Check your ImagineArt credit balance and the spending limit on this key.')
      case 403: throw Error('Your ImagineArt organization restricts this request. Check the key permissions, allowed networks and models.')
      case 404: throw Error('ImagineArt could not find this item. Check the ID and use a key from the same organization.')
      case 410: {
        // A model can retire between approval and submission. Never substitute a different paid model.
        const model = typeof modelId === 'string' && /^[\w-][\w.-]{0,127}$/.test(modelId)
          ? await client.request('GET', '/models/' + encodeURIComponent(modelId), { signal }).catch(() => null)
          : null
        signal?.throwIfAborted()
        throw retired(model)
      }
      case 422:
      case 451: throw Error('ImagineArt declined the content or settings. Change the prompt, files or model options. No charge was made.')
      case 429: {
        const seconds = Math.ceil(error.retryAfterMs / 1000)
        throw Error('Too many ImagineArt requests. ' + (Number.isFinite(seconds)
          ? 'Wait ' + seconds + (seconds === 1 ? ' second' : ' seconds') + ' before trying again.'
          : 'Wait for an active request to finish.'))
      }
      case 500: throw Error('ImagineArt had a server error. Wait a moment and check your request history before trying again.')
      default: throw Error('Could not reach ImagineArt. Check your connection and generation history before trying again.')
    }
  }
}

async function pages(read) {
  const items = []
  const seen = new Set()
  let cursor
  do {
    const page = await read({ limit: 100, cursor })
    items.push(...page.data)
    if (!page.pagination?.has_more && !page.pagination?.next_cursor) break
    cursor = page.pagination.next_cursor
    if (!cursor || seen.has(cursor)) throw new UserError('The ImagineArt list was incomplete. Refresh it.')
    seen.add(cursor)
  } while (cursor)
  return items
}

async function savedElements(client, signal) {
  // The SDK's generic paged request is needed for /elements. Keep file URLs and account IDs on the runner.
  try {
    const items = await pages(params => client.requestPage('/elements', params, { signal }))
    return { elements: items.map(({ id, type, name, handle, voice_url }) =>
      ({ id, type, name, handle, hasVoice: Boolean(voice_url) })) }
  } catch (error) {
    if (error.status === 403) throw new UserError('Use a live ImagineArt key with access to Elements. Test keys cannot list them.')
    throw error
  }
}

async function catalog(client, signal) {
  const entries = await pages(params => client.models.list(params, { signal }))
  const models = entries.filter(model => ['image', 'video'].includes(model.type))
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

function validatedInputs(model, { input, rights, elements = [], measures = {} }) {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(name => !model.inputs.some(field => field.name === name)))
    throw new UserError('These settings do not match the selected model. Refresh the model list.')
  if (!Array.isArray(elements) || elements.length > 20 || !elements.every(validId) || new Set(elements).size !== elements.length)
    throw new UserError('Choose up to 20 different saved Elements.')
  if (elements.length) {
    if (!model.supports_elements) throw new UserError('Choose a model that supports saved Elements.')
    if (rights !== true) throw new UserError('Confirm permission to use the selected Elements, faces and voices.')
    if (typeof input.prompt !== 'string' || !input.prompt.includes('@'))
      throw new UserError('Mention the saved Elements by their handles in the prompt.')
  }
  const prepared = {}
  for (const field of model.inputs) {
    const { name, kind } = field
    const label = name.replaceAll('_', ' ')
    // Each saved Element consumes at least one photo slot, after the user's own references.
    const photos = ['image_urls', 'reference_image_urls'].includes(name) ? elements.length : 0
    if (photos > (field.max_items ?? Infinity)) throw new UserError('Choose fewer saved Elements for this model.')
    if (!Object.hasOwn(input, name)) {
      if (field.required && photos < (field.min_items ?? 1)) throw new UserError('Add the required ' + label + '.')
      continue
    }
    const value = input[name]
    if (field.measure) {
      const count = Array.isArray(value) ? value.length : 1
      const seconds = measures?.[name]
      if (!Number.isFinite(seconds) || seconds <= 0 ||
          seconds < (field.measure.min ?? 0) * count || seconds > (field.measure.max ?? Infinity) * count)
        throw new UserError('Check the duration in seconds for ' + label + '.')
    }
    if (kind === 'url' || kind === 'url_list') {
      if (rights !== true) throw new UserError('Confirm you have permission to use the media, faces and voices.')
      if (kind === 'url') prepared[name] = media(field, value)
      else {
        if (!Array.isArray(value) || value.length + photos < (field.min_items ?? 1) ||
            value.length + photos > (field.max_items ?? Infinity))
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

function reviewedModel(live, request, legacy = false) {
  const model = live.models.find(item => item.id === request.model)
  if (!model) throw new UserError('Choose a model available to this ImagineArt account.')
  if (model.deprecated_at && !(Date.parse(model.deprecated_at) > Date.now())) throw retired(model)
  const cost = live.costs[model.type + '/generate']?.[model.id]
  if (!cost || (!legacy && !isDeepStrictEqual(request.price, { cost, usdPerCredit: live.usdPerCredit })))
    throw new UserError('Refresh and review the current ImagineArt price before sending.')
  let total
  try {
    total = quote(live, model, request.input, request.measures)
  } catch {
    throw new UserError('Cannot calculate this price. Check the durations and refresh the model list.')
  }
  if (!isDeepStrictEqual(total, request.quote))
    throw new UserError('The total has changed. Review the price again before sending.')
  return model
}

async function upload(client, value, signal) {
  // SDK 0.1.0 stops waiting as soon as the upload leaves "pending".
  // The API can also return "processing" or HTTP 500 until the file is ready.
  const { id } = await client.files.upload(value.bytes, { contentType: value.contentType, wait: false, signal })
  const deadline = Date.now() + 60000
  while (Date.now() + 2000 <= deadline) {
    await wait(2000, undefined, { signal })
    let file
    try {
      file = await client.files.status(id, { signal })
    } catch (error) {
      if (error.status === 500) continue
      throw error
    }
    if (file.status === 'finished' && file.url) return file.url
    if (!['pending', 'processing'].includes(file.status))
      throw new UserError('ImagineArt could not process this file. Choose a different file.')
  }
  throw new UserError('File processing is taking longer than a minute. Check ImagineArt uploads. No generation was sent.')
}

async function submit(client, request, signal) {
  if (request.confirmed !== true) throw new UserError('Review and confirm ImagineArt charges before sending.')
  const model = reviewedModel(await catalog(client, signal), request)
  // Validate all settings before sending even one file. Never pass paths to files.upload.
  const input = validatedInputs(model, request)
  let uploaded = false
  for (const [name, value] of Object.entries(input)) {
    const items = Array.isArray(value) ? value : [value]
    for (const [i, item] of items.entries()) {
      if (!item?.bytes) continue
      items[i] = await upload(client, item, signal)
      uploaded = true
    }
    if (!Array.isArray(value)) input[name] = items[0]
  }
  // Multi-file processing can take minutes. Check the price again before committing credits.
  if (uploaded) reviewedModel(await catalog(client, signal), request)
  signal?.throwIfAborted()
  const params = { model: model.id, input }
  if (request.elements?.length) params.elements = request.elements
  const job = await client[model.type].generate(params, { wait: false, signal })
  if (!validId(job.id)) throw new UserError('No job ID returned. Check ImagineArt history before submitting again.')
  return { requestId: job.id }
}

async function generation(client, requestId, signal) {
  try {
    return await client.generations.get(requestId, { signal })
  } catch (error) {
    // Honor Retry-After for a status read. Never resubmit the generation.
    if (error.status !== 429 || !Number.isFinite(error.retryAfterMs) || error.retryAfterMs > 60000) throw error
    await wait(error.retryAfterMs, undefined, { signal })
    return client.generations.get(requestId, { signal })
  }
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
  id: 'imagineart', contract: 'imagineart/1', version: '2.1.0',
  // Existing prompt-only shortcuts review and run the fixed ImagineArt 1.5 model.
  generate({ prompt, quote }, env, pause, signal) {
    const params = { model: 'imagineart-1.5', input: { prompt } }
    return withClient(env, signal, async client => {
      if (quote !== undefined) reviewedModel(await catalog(client, signal), { ...params, quote }, true)
      const job = await client.image.generate(params, { pollIntervalMs: pause, signal })
      return result(job, 0, false, signal)
    }, params.model)
  },
  // SDK cancellation stops uploads, polling or downloads. It cannot revoke an accepted job.
  run(request, env, signal) {
    return withClient(env, signal, async client => {
      const { action, requestId, index = 0 } = request
      if (action === 'catalog') return catalog(client, signal)
      if (action === 'elements') return savedElements(client, signal)
      if (action === 'submit') return submit(client, request, signal)
      if (!['status', 'result'].includes(action) || !validId(requestId))
        throw new UserError('Choose an ImagineArt job to check or save.')
      const job = await generation(client, requestId, signal)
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
    }, request.model)
  },
}
