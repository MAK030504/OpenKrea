// Extend Fuobe's Wan graph (MIT, see LICENSE-Fuobe.txt) with native ComfyUI
// inputs. ComfyUI stays a separately installed service. No node code is bundled.
export const fps = 16
export const firstFrame = 'CosmosPredict2ImageToVideoLatent'

export function checkControls(input) {
  const { keyframes, seconds, steps = 22, guidance = 5, avoid = '', motion = '' } = input
  if (!Number.isInteger(steps) || steps < 8 || steps > 40 || !Number.isFinite(guidance) ||
    guidance < 1 || guidance > 10 || typeof avoid !== 'string' || avoid.length > 500 ||
    typeof motion !== 'string' || motion.length > 240)
    throw Error('Use 8–40 steps, prompt guidance between 1 and 10 and a short description.')
  if (keyframes === undefined) return
  if (input.images?.length || !Array.isArray(keyframes) || keyframes.length < 1 || keyframes.length > 3)
    throw Error('Use one reference or up to three timed pictures.')
  let previous = -1
  let interior = 0
  for (const frame of keyframes) {
    const time = frame?.time
    if (!Number.isFinite(time) || !Number.isInteger(time * 4) || time < 0 || time > seconds ||
      time <= previous || typeof frame.image !== 'string' ||
      (time > 0 && time < seconds && ++interior > 1))
      throw Error('Use a start, one picture between the ends and a finish, in that order. Choose quarter seconds.')
    previous = time
  }
}

export function capabilities(nodes, compact) {
  const has = (name, ...inputs) => {
    const schema = nodes[name]
    return inputs.every((field) => schema?.required?.[field] || schema?.optional?.[field])
  }
  return {
    supportsAudio: has('LoadAudio', 'audio') && has('CreateVideo', 'audio'),
    supportsKeyframes: has('ImageBatch', 'image1', 'image2') &&
      has('ImageFromBatch', 'image', 'batch_index', 'length') &&
      has('ImageScale', 'image', 'width', 'height', 'crop', 'upscale_method') &&
      (compact
        ? has(firstFrame, 'start_image', 'end_image')
        : has('WanVaceToVideo', 'control_video', 'control_masks') &&
          has('EmptyImage', 'width', 'height', 'batch_size', 'color') &&
          has('ImageToMask', 'image', 'channel')),
  }
}

export function timedPictures(graph, keyframes, files, compact) {
  if (!Array.isArray(files) || keyframes.length !== files.length || files.some((name) => !name))
    throw Error('Choose the timed pictures again.')
  let next = 200
  function add(class_type, inputs) {
    const id = String(next++)
    graph[id] = { class_type, inputs }
    return [id, 0]
  }
  const { width, height, length } = graph['109'].inputs
  const frames = new Map(keyframes.map(({ time }, i) => {
    const image = add('LoadImage', { image: files[i] })
    return [time * fps, add('ImageScale', { image, width, height, crop: 'center', upscale_method: 'bilinear' })]
  }))
  const join = (images) => images.reduce((image1, image2) => add('ImageBatch', { image1, image2 }))
  const slice = (image, batch_index, count) => add('ImageFromBatch', { image, batch_index, length: count })

  // Partition the output into runs of generated frames and single locked
  // frames. Put the actual scaled originals back after the lossy VAE pass.
  function timeline(fill, pin) {
    const parts = []
    let at = 0
    for (const [index, frame] of frames) {
      if (index > at) parts.push(fill(at, index - at))
      parts.push(pin(frame))
      at = index + 1
    }
    if (at < length) parts.push(fill(at, length - at))
    return join(parts)
  }

  let decoded = ['119', 0]
  if (!compact) {
    // VACE accepts an IMAGE batch plus a matching MASK batch. Zero protects
    // known pictures, white requests synthesis at all other times.
    const empty = (batch_size, color) => add('EmptyImage', { width, height, batch_size, color })
    const control_video = timeline((_, count) => empty(count, 0x808080), (frame) => frame)
    const matte = timeline((_, count) => empty(count, 0xffffff), () => empty(1, 0))
    const control_masks = add('ImageToMask', { image: matte, channel: 'red' })
    Object.assign(graph['109'].inputs, { control_video, control_masks })
  } else {
    // The compact model has no VACE patch. Its Wan 2.1 latent has four
    // frames per temporal step. Each interval uses an opening and/or closing
    // noise mask. Share the middle picture, never duplicate it in the output.
    const boundaries = [0, ...[...frames.keys()].filter((i) => i > 0 && i < length - 1), length - 1]
    const sampler = graph['108'].inputs
    const decoder = graph['119'].inputs
    const parts = []
    for (let i = 1; i < boundaries.length; i++) {
      const left = boundaries[i - 1], right = boundaries[i]
      const count = right - left + 1
      const latent_image = add(firstFrame, {
        width, height, length: count, batch_size: 1, vae: decoder.vae,
        ...(frames.has(left) && { start_image: frames.get(left) }),
        ...(frames.has(right) && { end_image: frames.get(right) }),
      })
      const samples = add('KSampler', { ...sampler, latent_image, seed: (sampler.seed + i - 1) % 2147483648 })
      const images = add('VAEDecodeTiled', { ...decoder, samples })
      parts.push(i === 1 ? images : slice(images, 1, count - 1))
    }
    decoded = join(parts)
    for (const id of ['108', '109', '119']) delete graph[id]
  }
  graph['68'].inputs.images = timeline((at, count) => slice(decoded, at, count), (frame) => frame)
}
