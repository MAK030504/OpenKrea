// Adapted from Hugging Face Transformers.js, src/models/clip/modeling_clip.js.
// Apache-2.0, public/licenses/transformers.txt. Model notice in public/community.
import {
  AutoProcessor, AutoTokenizer, CLIPTextModelWithProjection, CLIPVisionModelWithProjection,
  RawImage, cos_sim, env,
} from '@huggingface/transformers'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url'

env.allowLocalModels = false
env.backends.onnx.wasm.numThreads = 1
env.backends.onnx.wasm.wasmPaths = {
  wasm: new URL(wasm, self.location.href).href,
  mjs: new URL(mjs, self.location.href).href,
}
const model = 'Xenova/clip-vit-base-patch32'
const options = {
  device: 'wasm', dtype: 'q8',
  progress_callback(event) {
    if (event.status === 'progress' && event.file.endsWith('.onnx') && event.total)
      self.postMessage({ message: 'Loading ' + (event.file.includes('text') ? 'text' : 'image') +
        ' search · ' + Math.round(100 * event.loaded / event.total) + '%' })
  },
}
let processor, vision, target
async function visual(url) {
  const input = await processor(await RawImage.read(url))
  return (await vision(input)).image_embeds.data
}
self.onmessage = async ({ data }) => {
  try {
    if (data.query || data.image) {
      processor = await AutoProcessor.from_pretrained(model)
      vision = await CLIPVisionModelWithProjection.from_pretrained(model, options)
      if (data.query) {
        const tokenizer = await AutoTokenizer.from_pretrained(model)
        const text = await CLIPTextModelWithProjection.from_pretrained(model, options)
        const tokens = tokenizer([data.query], { truncation: true, max_length: 77, padding: true })
        target = (await text(tokens)).text_embeds.data
        await text.dispose()
      } else target = await visual(data.image)
      self.postMessage({ ready: true })
    } else {
      const score = cos_sim(target, await visual(data.src))
      self.postMessage({ score })
    }
  } catch {
    self.postMessage({ failed: true })
  }
}
