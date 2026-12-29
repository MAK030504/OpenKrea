// Keep native model bytes for Files. Workflows separately render the result on the graph canvas.
import { makeSprite } from './pixel/client.js'
import { loadImage } from '../tools/references.js'

export async function drawSprite({ prompt, seed, signal, onProgress }) {
  const blob = await makeSprite({ prompt, seed, signal, onProgress })
  signal?.throwIfAborted()
  const url = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
  const image = await loadImage(url)
  if (image.naturalWidth !== 16 || image.naturalHeight !== 16)
    throw Error('Pixel image did not load. Try again.')
  return image
}
