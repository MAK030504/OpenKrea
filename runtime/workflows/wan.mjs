import { cancelLocalJob, postCommand } from './queue.mjs'
// Derived from workingprototype/Fuobe at bad7364 (MIT). See LICENSE-Fuobe.txt.
// ComfyUI runs out of process. Jobs and cancellations belong to one launcher instance.
import { randomUUID } from 'node:crypto'
import { comfyOrigin as base, json, request } from '../transport.mjs'
import manifest from './wan.files.json' with { type: 'json' }
import compact from './wan-compact.files.json' with { type: 'json' }
import graph from './wan.json' with { type: 'json' }
import { frameBlob, readVideo, soundBlob } from './video-io.mjs'
import { capabilities, checkControls, firstFrame, fps, timedPictures } from './wan-frames.mjs'

export const wan = {
  ...manifest,
  id: 'wan-t2v',
  name: 'Wan 2.1 VACE 1.3B',
  size: manifest.files.reduce((sum, file) => sum + file.size, 0),
}
// Both packs share the output format, local queue and lock. A stock ComfyUI
// installation stays on the native loaders. Never install custom nodes remotely.
export const compactWan = {
  ...compact,
  id: wan.id,
  name: 'Wan 2.1 VACE 1.3B · Compact',
  size: compact.files.reduce((sum, file) => sum + file.size, 0),
}
const sizes = { '16:9': [512, 288], '9:16': [288, 512], '1:1': [384, 384] }
const message = 'Enter a short prompt, choose a shape and use a clip length of 3 to 5 seconds.'
function check(input) {
  if (
    typeof input.prompt !== 'string' ||
    !input.prompt.trim() ||
    input.prompt.length > 2000 ||
    !Object.hasOwn(sizes, input.ratio) ||
    ![3, 4, 5].includes(input.seconds) ||
    !Number.isInteger(input.seed) ||
    input.seed < 0 ||
    input.seed > 2147483647
  )
    throw Error(message)
  if (input.images !== undefined && (!Array.isArray(input.images) || input.images.length > 1))
    throw Error('Add at most one starting picture.')
  checkControls(input)
}
// This GGUF has a 16-channel Wan 2.1 input and no VACE patch weight.
// Keep text-only jobs off the reference encoder entirely. For a still, use
// the Wan-compatible first-frame mask exposed by the separate ComfyUI server.
const blankVideo = 'EmptyHunyuanLatentVideo'
const noPicture = 'Update ComfyUI to use a starting picture, or remove the picture and try again.'
function compactGraph(prompt, uploaded) {
  const { width, height, length, batch_size, vae, positive, negative } = prompt['109'].inputs
  const shape = { width, height, length, batch_size }
  prompt['109'] = uploaded
    ? { class_type: firstFrame, inputs: { ...shape, vae, start_image: ['73', 0] } }
    : { class_type: blankVideo, inputs: shape }
  Object.assign(prompt['108'].inputs, { positive, negative, latent_image: ['109', 0] })
  delete prompt['118']
  prompt['119'] = {
    class_type: 'VAEDecodeTiled',
    inputs: { samples: ['108', 0], vae, tile_size: 512, overlap: 64, temporal_size: 16, temporal_overlap: 4 },
  }
}

export function composeWan(input, uploaded, platform = process.platform, variant = 'standard', files = {}) {
  check(input)
  const prompt = structuredClone(graph)
  const [width, height] = sizes[input.ratio]
  Object.assign(prompt['109'].inputs, { width, height, length: input.seconds * fps + 1 })
  Object.assign(prompt['108'].inputs, { seed: input.seed, steps: input.steps ?? 22, cfg: input.guidance ?? 5 })
  prompt['105'].inputs.text = [input.prompt.trim(), input.motion?.trim()].filter(Boolean).join('\n')
  if (input.avoid?.trim()) prompt['107'].inputs.text = input.avoid.trim()
  if (uploaded) prompt['73'].inputs.image = uploaded
  else {
    delete prompt['73']
    delete prompt['109'].inputs.reference_image
  }
  if (variant === 'compact') {
    if (input.images?.length && !uploaded) throw Error('Choose the reference picture again.')
    compactGraph(prompt, uploaded)
    prompt['113'] = { class_type: 'UnetLoaderGGUF', inputs: { unet_name: compactWan.files[0].name } }
    prompt['127'] = {
      class_type: 'CLIPLoaderGGUF',
      inputs: { clip_name: compactWan.files[1].name, type: 'wan' },
    }
    prompt['114'].inputs.vae_name = compactWan.files[2].name
  } else if (platform === 'darwin') prompt['127'].inputs.device = 'cpu'
  if (input.keyframes) timedPictures(prompt, input.keyframes, files.frames, variant === 'compact')
  if (input.audio !== undefined) {
    if (!files.audio) throw Error('Choose the soundtrack again.')
    prompt['130'] = { class_type: 'LoadAudio', inputs: { audio: files.audio } }
    prompt['68'].inputs.audio = ['130', 0]
  }
  return prompt
}
const options = (spec) => (Array.isArray(spec?.[0]) ? spec[0] : spec?.[1]?.options || [])
async function compactLoaders(call, vaeNames, start) {
  const [model, text, empty, decoder] = await Promise.all(
    ['UnetLoaderGGUF', 'CLIPLoaderGGUF', blankVideo, 'VAEDecodeTiled'].map(
      async (name) => (await call(base + '/object_info/' + name, {}, 3500).catch(() => null))?.[name],
    ),
  )
  const unets = model?.input?.required?.unet_name
  const clips = text?.input?.required?.clip_name
  if (
    !model?.output?.includes('MODEL') ||
    !text?.output?.includes('CLIP') ||
    !empty?.input?.required ||
    !decoder?.input?.required ||
    !unets ||
    !clips ||
    !options(text.input.required.type).includes('wan')
  )
    return
  const supportsReference = Boolean(start?.input?.optional?.start_image)
  return {
    supportsReference,
    referenceMode: supportsReference ? 'first-frame' : 'none',
    installed: [unets, clips, vaeNames].every((spec, i) => options(spec).includes(compactWan.files[i].name)),
    variant: 'compact',
    name: compactWan.name,
    gb: Math.ceil(compactWan.size / 1e8) / 10,
  }
}
export async function inspectWan(hw, call = request) {
  const result = {
    model: wan.id,
    name: wan.name,
    license: wan.license,
    gb: Math.ceil(wan.size / 1e8) / 10,
    installed: false,
    canInstall: false,
    ready: false,
  }
  if (!hw.comfy) return { ...result, reason: 'Open ComfyUI and check again.' }
  const classes = [...new Set(Object.values(graph).map((node) => node.class_type))]
  const extra = [firstFrame, 'ImageFromBatch', 'ImageBatch', 'ImageScale', 'EmptyImage', 'ImageToMask', 'LoadAudio']
  const definitions = Object.fromEntries(
    await Promise.all(
      [...classes, ...extra].map(async (name) => {
        const data = await call(base + '/object_info/' + name, {}, 7000).catch(() => null)
        return [name, data?.[name]]
      }),
    ),
  )
  const nodes = Object.fromEntries(classes.map((name) => [name, definitions[name]?.input?.required]))
  const unsupported = { ...result, reason: 'Update ComfyUI to add support for this video model, then restart it.' }
  const standardOnly = ['WanVaceToVideo', 'TrimVideoLatent', 'VAEDecode', 'UNETLoader', 'CLIPLoader']
  if (classes.some((name) => !standardOnly.includes(name) && !nodes[name])) return unsupported
  const standard = standardOnly.every((name) => nodes[name]) && options(nodes.CLIPLoader.type).includes('wan')
  if (standard) {
    result.installed = [nodes.UNETLoader.unet_name, nodes.CLIPLoader.clip_name, nodes.VAELoader.vae_name].every(
      (spec, i) => options(spec).includes(wan.files[i].name),
    )
    result.supportsReference = true
    result.referenceMode = 'guide'
  }
  // Prefer installed standard weights. A compact setup needs no VACE-specific nodes.
  if (!result.installed) {
    const compact = await compactLoaders(call, nodes.VAELoader.vae_name, definitions[firstFrame])
    if (!compact && !standard) return unsupported
    if (compact) Object.assign(result, compact)
  }
  const schemas = Object.fromEntries(Object.entries(definitions).map(([name, node]) => [name, node?.input]))
  Object.assign(result, capabilities(schemas, result.variant === 'compact'), { supportsControls: true })
  const fits = hw.unified ? hw.memoryGB >= 24 : hw.memoryGB >= 16 && hw.vramGB >= 12
  const needed = Math.ceil(result.gb) + 1
  const room = Number.isFinite(hw.diskGB) && hw.diskGB >= needed
  result.ready = fits && result.installed
  result.canInstall = fits && !result.installed && room
  result.reason = !fits
    ? 'Try a browser clip. This video model needs more memory.'
    : result.installed
      ? 'Ready for a short clip.'
      : hw.diskGB == null
        ? 'Open ComfyUI Desktop and restart the studio.'
        : !room
          ? 'Free at least ' + needed + ' GB and check again.'
          : 'Download once to make videos on this computer.'
  return result
}

// Keep the public ID independent of ComfyUI job numbers. Never issue an untargeted interrupt.
export function createWan({
  call = request,
  post = postCommand,
  read = readVideo,
  inspect = inspectWan,
} = {}) {
  const owned = new Map()
  return async (input, context) => {
    if (input.model !== wan.id) throw Error('Choose the local video model.')
    if (input.action === 'status' || input.action === 'cancel') {
      const record = owned.get(input.id)
      if (!record) throw Error('Reopen the clip from the same studio session.')
      const { key } = record
      if (input.action === 'cancel') {
        await cancelLocalJob(key, call, post)
        owned.delete(input.id)
        return { state: 'cancelled' }
      }
      const job = (await call(base + '/history/' + encodeURIComponent(key)))[key]
      if (!job) {
        const queue = await call(base + '/queue')
        const running = queue.queue_running?.some((entry) => entry[1] === key)
        const queued = queue.queue_pending?.some((entry) => entry[1] === key)
        // An item may move to history between these two requests. Give a
        // missing handle a few more reads before calling it a lost job.
        record.misses = running || queued ? 0 : record.misses + 1
        if (record.misses >= 4)
          return { state: 'failed', reason: 'This clip left the local queue. Check saved videos in ComfyUI before retrying.' }
        return { state: 'pending', stage: running ? 'rendering' : queued ? 'queued' : 'checking' }
      }
      if (job.status?.status_str === 'running') return { state: 'pending', stage: 'rendering' }
      if (job.status?.status_str === 'error')
        return { state: 'failed', reason: 'Close other apps and retry with a shorter clip.' }
      const out = job.outputs?.['69']
      const file = [out?.images, out?.videos, out?.gifs]
        .flat()
        .find((f) => f?.type === 'output' && f.filename?.endsWith('.mp4'))
      if (!file) return { state: 'failed', reason: 'No clip was returned. Check the local queue and retry.' }
      return { state: 'completed', video: await read(file), hasSoundtrack: record.hasSoundtrack }
    }
    if (!['inspect', 'submit', 'install'].includes(input.action)) throw Error('Choose a video action.')
    let picture, audio, frames
    if (input.action === 'submit') {
      check(input)
      if (input.images?.length) picture = frameBlob(input.images[0])
      if (input.keyframes) frames = input.keyframes.map((frame) => frameBlob(frame.image))
      if (input.audio !== undefined) audio = soundBlob(input.audio, input.seconds)
    }
    const { directory, result } = await context.status()
    const report = await inspect(result, call)
    if (input.action === 'inspect') return report
    if (input.action === 'install') {
      if (!report.canInstall || !directory) throw Error(report.reason)
      if (context.locked()) throw Error('Wait for the current job to finish.')
      const state = context.state
      Object.assign(state, { installing: true, progress: 0, error: undefined, installingModel: wan.id })
      void Promise.resolve()
        .then(() =>
          context.install(report.variant === 'compact' ? compactWan : wan, directory, (n) => {
            state.progress = n
          }),
        )
        .catch((err) => {
          state.error =
            err?.code === 'ENOSPC'
              ? 'Free space on the computer and try again.'
              : 'The download stopped. Choose Download again to retry.'
        })
        .finally(() => {
          state.installing = false
          delete state.installingModel
        })
      return { installing: true, progress: 0, model: wan.id }
    }
    if (!report.ready) throw Error(report.reason)
    if (picture && report.supportsReference === false) throw Error(noPicture)
    if (frames && !report.supportsKeyframes) throw Error('Update ComfyUI or remove the timed pictures.')
    if (audio && !report.supportsAudio) throw Error('Update ComfyUI or choose a silent clip.')
    const queue = await call(base + '/queue')
    if (
      !Array.isArray(queue.queue_running) ||
      !Array.isArray(queue.queue_pending) ||
      queue.queue_running.length ||
      queue.queue_pending.length
    )
      throw Error('Wait for the current job to finish before making a clip.')
    async function upload(body) {
      const { name } = await call(base + '/upload/image', { method: 'POST', body })
      if (typeof name !== 'string' || !/^[\w -]+\.(png|jpeg|webp|wav)$/.test(name))
        throw Error('Choose the file again and retry.')
      return name
    }
    const uploaded = picture && await upload(picture)
    const files = { frames: [] }
    for (const body of frames || []) files.frames.push(await upload(body))
    if (audio) files.audio = await upload(audio)
    const prompt = composeWan(input, uploaded, process.platform, report.variant, files)
    const answer = await call(base + '/prompt', json({ prompt }))
    if (typeof answer.prompt_id !== 'string' || !/^[\w-]{1,128}$/.test(answer.prompt_id))
      throw Error('The video service did not accept the clip. Update ComfyUI and try again.')
    if (owned.size >= 128) owned.delete(owned.keys().next().value)
    const id = randomUUID()
    owned.set(id, { key: answer.prompt_id, hasSoundtrack: Boolean(audio), misses: 0 })
    return { id }
  }
}
