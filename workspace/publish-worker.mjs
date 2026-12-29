// Keep the canvas adapter and input bytes inside one short-lived form run.
import { once } from 'node:events'
import { localEdge } from '../src/tools/model-choice.js'
import { parentPort, workerData } from 'node:worker_threads'
import { readFile } from 'node:fs/promises'
import { photos } from '../src/photos.js'
import { renderGraph } from '../src/tools/pipeline.js'

const { entries, images, outputs, checkpoint } = workerData
const sources = new Map()
if (images.length || checkpoint) {
  const { createCanvas, loadImage } = await import('@napi-rs/canvas')
  const { imageSize } = await import('image-size')
  globalThis.HTMLCanvasElement = createCanvas(1, 1).constructor
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') throw Error('Unsupported element')
      return createCanvas(1, 1)
    }
  }
  let totalPixels = 0
  for (const { id, value, sample } of images) {
    const bytes = value
      ? Buffer.from(value.split(',')[1], 'base64')
      : await readFile(new URL('../public/' + photos[Number(sample)], import.meta.url))
    const { width, height, type } = imageSize(bytes)
    totalPixels += width * height
    if (!['png', 'jpg', 'webp'].includes(type) || !width || !height ||
        Math.max(width, height) > 8192 || totalPixels > 24000000)
      throw Error('Invalid picture')
    sources.set(id, await loadImage(bytes))
  }
} else {
  globalThis.HTMLCanvasElement = class {}
}
const cache = new Map()
await renderGraph({
  entries, sources, cache, signal: new AbortController().signal,
  allowGeneration: true, note() {},
  runner: {
    checkpoint: () => checkpoint, mode: () => 'comfyui', localSize: () => localEdge(checkpoint),
    async local({ signal, ...request }) {
      signal.throwIfAborted()
      const pending = once(parentPort, 'message')
      parentPort.postMessage({ local: request })
      const [result] = await pending
      const { loadImage } = await import('@napi-rs/canvas')
      return loadImage(Buffer.from(result.split(',')[1], 'base64'))
    },
  },
})
parentPort.postMessage(outputs.map(({ id, key, label }) => {
  const value = cache.get(id).value
  return typeof value === 'string'
    ? { key, label, kind: 'text', value }
    : { key, label, kind: 'image', value: value.toDataURL('image/png') }
}))
