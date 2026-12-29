// SPDX-License-Identifier: Apache-2.0
// Adapted from the OpenHeyGen local writer for OpenKrea.
import { env, pipeline, RawImage, TextStreamer } from '@huggingface/transformers'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url'
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?url'
import { inputModels } from './inputs.js'
import { modelId, revision, modelFetch } from './model.js'

env.allowLocalModels = false
env.useBrowserCache = false
env.useWasmCache = false
const backend = env.backends.onnx.wasm
backend.numThreads = 1
backend.wasmPaths = {
  wasm: new URL(wasm, self.location.href).href,
  mjs: new URL(mjs, self.location.href).href,
}

let writer
const status = (percent, label) => self.postMessage({ percent, label })
self.onmessage = async ({ data: { prompt, system, maxTokens, localFiles, task, input } }) => {
  try {
    if (task) {
      const pack = inputModels[task]
      env.fetch = modelFetch(false, status, pack)
      const run = await pipeline(pack.task, pack.modelId, {
        revision: pack.revision,
        dtype: pack.dtype,
        device: 'wasm',
      })
      status(100, task === 'picture' ? 'Looking at picture' : 'Transcribing')
      const text = task === 'picture'
        ? (await run(await RawImage.fromBlob(input), { top_k: 3 }))
            .map(({ label }) => label.split(',')[0]).join(', ')
        : (await run(input, { max_new_tokens: 160 })).text.trim()
      self.postMessage({ text })
      return
    }
    env.fetch = modelFetch(localFiles, status)
    if (!writer) {
      status(0, 'Preparing writer')
      writer = await pipeline('text-generation', modelId, { revision, device: 'wasm', dtype: 'q8' })
    }
    status(100, 'Writing')
    let words = 0
    const streamer = new TextStreamer(writer.tokenizer, {
      skip_prompt: true,
      skip_special_tokens: true,
      callback_function: (part) => {
        words += part.trim().split(/\s+/).filter(Boolean).length
        if (words) status(100, 'Writing · ' + words + ' words')
      },
    })
    const result = await writer(
      [
        { role: 'system', content: system },
        { role: 'user', content: prompt },
      ],
      {
        max_new_tokens: maxTokens,
        do_sample: false,
        repetition_penalty: 1.12,
        no_repeat_ngram_size: 4,
        streamer,
      },
    )
    const last = result?.[0]?.generated_text?.at(-1)
    const text = last?.role === 'assistant' && last.content?.trim()
    if (!text) throw Error('No text came back. Try a clearer prompt.')
    self.postMessage({ text })
  } catch (error) {
    const detail = error?.message ?? ''
    const message = /^(Could not verify|Could not get this tool|No text came back)/.test(detail)
      ? detail
      : /memory|alloc|RangeError|Aborted/i.test(detail)
        ? 'Not enough memory. Close other tabs and shorten the prompt.'
        : 'The writer could not start. Check your connection or try a recent version of Chrome.'
    self.postMessage({ error: task ? message.replace('writer', 'input tool') : message })
  }
}
