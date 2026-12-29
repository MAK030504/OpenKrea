// Adapt the rembg U2netpSession pipeline to ONNX Runtime Web. See licenses/rembg.txt.
// One session per worker. Input is a flattened RGBA preview, never uploaded.
import { withModel } from './pixel/model-runtime.js'

const weights = {
  url: 'https://huggingface.co/nfa04/u2netp-onnx/resolve/8e72726f035efc3d1918c96b020d536f2b69ba0c/u2netp.onnx',
  size: 4574861,
  sha256: '309c8469258dda742793dce0ebea8e6dd393174f89934733ecc8b14c76f4ddd8',
  localPath: '/__models/u2net/u2netp.onnx',
}
const model = { name: 'Subject finder', files: { wasm: weights } }
function progress(value, stage) {
  self.postMessage({ value, stage })
}
self.onmessage = async ({ data }) => {
  try {
    const alpha = await withModel(
      model,
      async ({ ort, session }) => {
        progress(1, 'Separating the subject…')
        const area = 320 * 320
        const input = new Float32Array(area * 3)
        let max = 1
        for (let i = 0; i < area; i++)
          max = Math.max(max, data[i * 4], data[i * 4 + 1], data[i * 4 + 2])
        for (let i = 0; i < area; i++) {
          input[i] = (data[4 * i] / max - 0.485) / 0.229
          input[area + i] = (data[4 * i + 1] / max - 0.456) / 0.224
          input[2 * area + i] = (data[4 * i + 2] / max - 0.406) / 0.225
        }
        const [name] = session.outputNames
        const output = await session.run(
          { [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, 320, 320]) },
          [name],
        )
        const pixels = output[name].data
        let lo = Infinity,
          hi = -Infinity
        for (const v of pixels) {
          lo = Math.min(v, lo)
          hi = Math.max(v, hi)
        }
        if (!Number.isFinite(hi - lo) || !(hi - lo > 0.00001) || pixels.length !== area)
          throw Error('Try a photo with a distinct foreground.')
        return Uint8ClampedArray.from(pixels, (v) => ((v - lo) * 255) / (hi - lo))
      },
      progress,
    )
    self.postMessage({ alpha }, [alpha.buffer])
  } catch (error) {
    const message =
      error.message.startsWith('Could not ') || error.message.startsWith('Try a photo')
        ? error.message
        : 'The subject finder could not start. Try again or use the color wand.'
    self.postMessage({ error: message })
  }
}
