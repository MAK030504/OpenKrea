import FlowCalculator from './oflow/flowCalculator.js'
import { surface } from './references.js'

// Time belongs to the selected source interval. A duplicate or a cut may
// change the image we display, never the timing of later frames or sound.
export function timeline({ start, end, speed = 1, repeats = 1 }) {
  const length = end - start
  return {
    total: (length * repeats) / speed,
    position(time) {
      const cycle = time * speed
      const pass = Math.floor(cycle / length + 1e-9)
      return { pass, offset: Math.max(0, cycle - pass * length) }
    },
  }
}

// Compare RGB thumbnails before applying grain, exposure, titles or restoration.
// Require both a low average and very few moving pixels to identify repeats.
export function classify(a, b) {
  let difference = 0, moving = 0, changed = 0
  for (let i = 0; i < a.length; i += 4) {
    const delta = (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) +
      Math.abs(a[i + 2] - b[i + 2])) / 3
    difference += delta
    if (delta > 8) moving++
    if (delta > 32) changed++
  }
  const n = a.length / 4
  if (difference < n && moving < n * 0.001) return 'repeat'
  if (difference > n * 50 || changed > n * 0.64) return 'cut'
  return 'move'
}

// Stable areas only. A hand or a new subtitle moving into a pixel should
// immediately replace its history. The caller clears history on scene changes.
export function denoise(pixels, previous, strength) {
  for (let i = 0; i < pixels.length; i += 4) {
    const delta = Math.max(Math.abs(pixels[i] - previous[i]),
      Math.abs(pixels[i + 1] - previous[i + 1]), Math.abs(pixels[i + 2] - previous[i + 2]))
    if (delta >= 28) continue
    const weight = (1 - delta / 28) * strength
    for (let c = i; c < i + 3; c++) pixels[c] += weight * (previous[c] - pixels[c])
  }
  return pixels
}

// Keep only a pair of decoded frames. Bridge short sequences of repeated images
// without smoothing across edits or turning a deliberate freeze into motion.
export function framePair({ read, prepare, duration, cadence, bridge }) {
  let current, next, pass
  const last = Math.ceil(duration * cadence - 1e-9) - 1
  async function following() {
    const maxGap = bridge ? Math.max(2, Math.round(cadence * 0.18)) : 1
    for (let index = current.index + 1; index <= last; index++) {
      const frame = await read(index / cadence)
      const kind = classify(current.thumb, frame.thumb)
      if (kind === 'repeat') {
        if (index - current.index < maxGap && index < last) continue
        return { ...current, index, kind }
      }
      return { ...(await prepare(frame, kind === 'cut' ? null : current)), index, kind }
    }
    return null
  }
  return async ({ offset, pass: iteration }) => {
    const position = offset * cadence
    if (!current || iteration !== pass || position + 1e-9 < current.index) {
      pass = iteration
      current = { ...(await prepare(await read(0), null)), index: 0 }
      next = undefined
    }
    if (next === undefined) next = await following()
    while (next && next.index <= position + 1e-9) {
      current = next
      next = await following()
    }
    const mix = next?.kind === 'move' ? (position - current.index) / (next.index - current.index) : 0
    return { current, next, mix: Math.max(0, mix) }
  }
}

const smallW = 144, smallH = 90, radius = 4, step = 2 * radius + 1
const calculator = new FlowCalculator(radius)
function luminance(rgba) {
  const gray = new Uint8ClampedArray(rgba.length)
  for (let i = 0; i < rgba.length; i += 4)
    gray[i] = (rgba[i] * 54 + rgba[i + 1] * 183 + rgba[i + 2] * 19) / 256
  return gray
}

// oflow supplies per-zone motion in working-image coordinates. Store a
// direction field on the small grid and interpolate it across output pixels.
export function motion(a, b, width, height) {
  const cols = Math.ceil(smallW / step), rows = Math.ceil(smallH / step)
  const x = new Float32Array(cols * rows)
  const y = new Float32Array(cols * rows)
  const { zones } = calculator.calculate(luminance(a), luminance(b), smallW, smallH)
  for (const zone of zones) {
    const i = Math.floor(zone.y / step) * cols + Math.floor(zone.x / step)
    x[i] = (zone.u * 2 * width) / (radius * smallW)
    y[i] = (zone.v * 2 * height) / (radius * smallH)
  }
  return { x, y, cols, rows }
}

function interpolate(field, i, j, u, v) {
  const top = field[i] + (field[i + 1] - field[i]) * u
  const bottom = field[j] + (field[j + 1] - field[j]) * u
  return top + (bottom - top) * v
}

export function warp(out, a, b, width, height, flow, mix) {
  const { cols, rows } = flow
  const center = radius + 1
  const bound = (value, max) => Math.max(0, Math.min(max - 1, Math.round(value)))
  for (let y = 0; y < height; y++) {
    const gy = Math.max(0, Math.min(rows - 1, ((y * smallH) / height - center) / step))
    const iy = Math.min(rows - 2, Math.floor(gy))
    for (let x = 0; x < width; x++) {
      const gx = Math.max(0, Math.min(cols - 1, ((x * smallW) / width - center) / step))
      const ix = Math.min(cols - 2, Math.floor(gx))
      const i = iy * cols + ix
      const dx = interpolate(flow.x, i, i + cols, gx - ix, gy - iy)
      const dy = interpolate(flow.y, i, i + cols, gx - ix, gy - iy)
      const left = 4 * (bound(y - dy * mix, height) * width + bound(x - dx * mix, width))
      const right = 4 * (bound(y + dy * (1 - mix), height) * width + bound(x + dx * (1 - mix), width))
      const to = 4 * (y * width + x)
      for (let c = 0; c < 3; c++)
        out[to + c] = a[left + c] * (1 - mix) + b[right + c] * mix
      out[to + 3] = 255
    }
  }
  return out
}

export function restoreFrames(reader, settings, signal, report) {
  const { width, height, start, end, restoration, cadence, smoothing, bridge } = settings
  const { videoWidth: w, videoHeight: h } = reader.video
  const cropW = Math.min(w, (h * width) / height)
  const cropH = (cropW * height) / width
  const ai = restoration === 'ai'
  const ratio = Math.min(1, 2048 / Math.max(cropW, cropH))
  const work = surface(ai ? Math.max(1, Math.round(cropW * ratio)) : width,
    ai ? Math.max(1, Math.round(cropH * ratio)) : height)
  const ctx = work.getContext('2d', { willReadFrequently: true })
  ctx.imageSmoothingQuality = 'high'
  const tiny = surface(smallW, smallH).getContext('2d', { willReadFrequently: true })
  const output = surface(width, height)
  const target = output.getContext('2d', { willReadFrequently: true })
  const mixed = target.createImageData(width, height)
  const pair = framePair({
    cadence, bridge, duration: end - start,
    async read(time) {
      const video = await reader.seek(start + time)
      ctx.drawImage(video, (w - cropW) / 2, (h - cropH) / 2, cropW, cropH, 0, 0, work.width, work.height)
      tiny.drawImage(work, 0, 0, smallW, smallH)
      return { time, thumb: tiny.getImageData(0, 0, smallW, smallH).data }
    },
    async prepare({ thumb, time }, previous) {
      const raw = ctx.getImageData(0, 0, work.width, work.height)
      if (previous && restoration !== 'none') {
        denoise(raw.data, previous.history, restoration === 'strong' ? 0.72 : 0.45)
        ctx.putImageData(raw, 0, 0)
      }
      let pixels = raw
      if (ai) {
        const { upscale } = await import('./upscale.js')
        const enhanced = await upscale(work, signal, (percent) => report(time, percent))
        target.imageSmoothingQuality = 'high'
        target.drawImage(enhanced, 0, 0, width, height)
        pixels = target.getImageData(0, 0, width, height)
      }
      return { thumb, pixels, history: raw.data }
    },
  })
  let destination, flow
  return async (position) => {
    const { current, next, mix } = await pair(position)
    signal.throwIfAborted()
    if (!mix || smoothing === 'hold') target.putImageData(current.pixels, 0, 0)
    else {
      if (next !== destination) {
        destination = next
        flow = motion(current.thumb, next.thumb, width, height)
      }
      warp(mixed.data, current.pixels.data, next.pixels.data, width, height, flow, mix)
      target.putImageData(mixed, 0, 0)
    }
    return output
  }
}
