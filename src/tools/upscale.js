import * as tf from '@tensorflow/tfjs'
import manifest from '../../node_modules/@upscalerjs/default-model/models/model.json'
import weights from '../../node_modules/@upscalerjs/default-model/models/group1-shard1of1.bin?url'

let model
async function load() {
  await tf.ready()
  const response = await fetch(weights)
  if (!response.ok) throw Error('Unable to load bundled model weights.')
  return tf.loadLayersModel(
    tf.io.fromMemory({
      modelTopology: manifest.modelTopology,
      weightSpecs: manifest.weightsManifest[0].weights,
      weightData: await response.arrayBuffer(),
    }),
  )
}

// The bundled RDN expects RGB values in the range 0–255. Discard tile borders.
export async function upscale(image, signal, progress) {
  if (image.width > 2048 || image.height > 2048)
    throw Error('Use a source up to 2048 px per side for 2× AI.')
  model ||= load().catch((e) => {
    model = undefined
    throw e
  })
  const network = await model
  const result = document.createElement('canvas')
  result.width = image.width * 2
  result.height = image.height * 2
  const ctx = result.getContext('2d')
  const tile = document.createElement('canvas')
  const tileSize = 96,
    border = 10
  const count = Math.ceil(image.width / tileSize) * Math.ceil(image.height / tileSize)
  let processed = 0
  for (let y = 0; y < image.height; y += tileSize)
    for (let x = 0; x < image.width; x += tileSize) {
      signal.throwIfAborted()
      const w = Math.min(tileSize, image.width - x),
        h = Math.min(tileSize, image.height - y)
      const left = Math.min(x, border),
        top = Math.min(y, border)
      tile.width = Math.min(image.width - x, w + border) + left
      tile.height = Math.min(image.height - y, h + border) + top
      tile.getContext('2d').drawImage(image, left - x, top - y)
      const output = tf.tidy(() =>
        network
          .predict(tf.browser.fromPixels(tile).toFloat().expandDims())
          .squeeze([0])
          .slice([top * 2, left * 2, 0], [h * 2, w * 2, 3])
          .clipByValue(0, 255)
          .round()
          .toInt(),
      )
      try {
        const pixels = await tf.browser.toPixels(output)
        ctx.putImageData(new ImageData(pixels, w * 2, h * 2), x * 2, y * 2)
      } finally {
        output.dispose()
      }
      progress(Math.round((100 * ++processed) / count))
      await tf.nextFrame()
    }
  return result
}
