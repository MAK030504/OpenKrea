// Adapted from OpenFal's browser subject finder. The cutout editor stores the
// amount to remove, so invert U²-NetP's foreground mask before upsampling.
import { surface } from './references.js'

async function infer(bytes, signal, note) {
  signal.throwIfAborted()
  const worker = new Worker(new URL('../local/subject-worker.js', import.meta.url), {
    type: 'module',
  })
  const listen = new AbortController()
  try {
    return await new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), {
        once: true,
        signal: listen.signal,
      })
      worker.onerror = () =>
        reject(Error('The subject finder could not start. Try again or use the color wand.'))
      worker.onmessage = ({ data }) => {
        if (data.error) reject(Error(data.error))
        else if (data.alpha) resolve(data.alpha)
        else
          note(
            data.stage +
              (data.value > 0 && data.value < 1 ? ' · ' + Math.round(data.value * 100) + '%' : ''),
          )
      }
      worker.postMessage(bytes, [bytes.buffer])
    })
  } finally {
    listen.abort()
    worker.terminate()
  }
}
export async function subjectMask(source, signal, note, trim = 0) {
  const sample = surface(320, 320)
  const preview = sample.getContext('2d')
  preview.fillStyle = '#fff'
  preview.fillRect(0, 0, 320, 320)
  preview.imageSmoothingQuality = 'high'
  preview.drawImage(source, 0, 0, 320, 320)
  const alpha = await infer(preview.getImageData(0, 0, 320, 320).data, signal, note)
  signal.throwIfAborted()
  const mask = preview.createImageData(320, 320)
  for (let i = 0; i < alpha.length; i++) {
    const a = alpha[i] / 255
    mask.data[i * 4 + 3] = 255 * (1 - a + ((4 * trim) / 100) * a * (1 - a))
  }
  preview.putImageData(mask, 0, 0)
  const scaled = surface(source.width, source.height)
  const g = scaled.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(sample, 0, 0, scaled.width, scaled.height)
  return scaled
}
