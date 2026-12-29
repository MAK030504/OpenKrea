import { zipSync } from 'fflate'
import { drawMotion } from './motion-engine.js'
import { surface } from './references.js'
import { dimensions, encodeFrames } from './shot-render.js'

// Bind each pending render to its own immutable keys, already decoded assets
// and audio mix so edits while the queue runs only affect future exports.
export function captureRender({ data, images, format, audio, runner, frames }) {
  const cache = new Map()
  for (const layer of data.layers) if (layer.src) cache.set(layer.src, images.get(layer.src))
  const [width, height] = dimensions(data.ratio, data.edge)
  let interpolate
  return async (signal, progress) => {
    const canvas = surface(width, height)
    const drawAt = (t) => drawMotion(canvas, data, cache, t)
    if (format === 'zip') {
      const times = [...new Set(data.layers.flatMap((l) => l.keys.map((k) => k.t)))].sort((a, b) => a - b)
      if (times.length > 30) throw Error('Use up to 30 distinct key times for a ZIP.')
      const files = {}
      let total = 0
      for (const t of times) {
        signal.throwIfAborted()
        drawAt(t)
        const blob = await new Promise((resolve) => canvas.toBlob(resolve))
        if (!blob) throw Error('Unable to encode the frame. Try a smaller resolution.')
        total += blob.size
        if (total > 100000000) throw Error('Frames exceed 100 MB. Choose a smaller resolution.')
        const clock = ((t * data.seconds) / 1000).toFixed(2) + 's'
        files['frame-' + String(t).padStart(4, '0') + '-' + clock + '.png'] =
          new Uint8Array(await blob.arrayBuffer())
        progress(Object.keys(files).length + ' of ' + times.length + ' keyframes')
      }
      signal.throwIfAborted()
      return {
        blob: new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' }),
        message: 'Exported ' + times.length + ' keyframes.',
      }
    }
    if (frames && !interpolate) {
      const { interpolator } = await import('./motion-interpolate.js')
      signal.throwIfAborted()
      interpolate = interpolator(runner, frames)
    }
    const input = {
      canvas, total: data.seconds, audio, format, signal,
      draw: (seconds) => drawAt(seconds * 1000 / data.seconds),
    }
    const blob = interpolate
      ? await interpolate({ ...input, progress })
      : await encodeFrames({ ...input, progress: (n) => progress('Rendering ' + n + '%') })
    signal.throwIfAborted()
    return {
      id: crypto.randomUUID(), blob, clip: true,
      message: 'Ready · ' + format.toUpperCase() + ' · ' + (blob.size / 1e6).toFixed(2) + ' MB',
    }
  }
}
