import { caption, denoise, decode } from './sample.js'
import { fetchVerified, withModel } from './model-runtime.js'

const base = 'https://huggingface.co/AnticPan/mini-pixel-art/resolve/bd954d7888f863e37a6af8846bb523bf6aec214f/'
const file = (path, size, sha256) => ({
  url: base + path, size, sha256,
  localPath: '/__models/mini-pixel-art/' + path.split('/').pop(),
})
const weights = file('l-p1/model.onnx', 35359894, '27e1bd35f260863f0f7130bebf989f017109ad2d2d279a4fb909351644deec46')
const dictionary = file('vocab.json', 192974, 'a4568a00cc140e9b321f26a31bbed91dd15e9a664fa3f65b90e269d228456178')
const palette = file('palette.bin', 12291, 'c847f2c7a43df1354a77813c5dc68a2cefbcac211b0ac4159d7d91480a990650')
const model = { name:'Mini Pixel Art', files:{ wasm:weights, webgpu:weights } }
const update = (percent, label) => self.postMessage({ percent:Math.round(percent), label })

self.onmessage = async ({data:{prompt, seed}}) => {
  try {
    const vocab = await fetchVerified(dictionary, 'word list', (_, label) => update(1, label))
    const tokens = caption(prompt, JSON.parse(new TextDecoder().decode(vocab)))
    const colors = await fetchVerified(palette, 'colors', (_, label) => update(2, label))
    const state = await withModel(model, async ({ort,session}) => {
      const cap_ids = new ort.Tensor('int64', tokens, [2,12])
      return denoise(seed, async (z, time, step) => {
        update(60 + step * 2.4, 'Drawing · ' + (step+1) + ' of 16')
        const pair = new Float32Array(2048)
        pair.set(z); pair.set(z, 1024)
        const output = await session.run({
          z: new ort.Tensor('float32', pair, [2,4,16,16]),
          t: new ort.Tensor('float32', Float32Array.of(time, time), [2]),
          cap_ids,
        })
        return output[session.outputNames[0]].data
      })
    }, (fraction,label) => update(3 + 56 * fraction, label))
    const canvas = new OffscreenCanvas(16, 16)
    canvas.getContext('2d').putImageData(new ImageData(decode(state, new Uint8Array(colors)), 16, 16), 0, 0)
    const blob = await canvas.convertToBlob({ type:'image/png' })
    update(100, 'Complete')
    self.postMessage({ blob })
  } catch (error) {
    const message = String(error?.message || '')
    self.postMessage({error: /^(The picture|Could not|Try a short)/.test(message) ? message : 'The drawing failed. Close other tabs or try a recent browser.'})
  }
}
