import { dimensions, surface } from './references.js'

// Preserve uncropped edges even for panoramas below a checkpoint's minimum side.
export async function detailLayer(runner, img, prompt, strength, signal) {
  const { width, height } = dimensions(img.width + ':' + img.height, runner.localSize())
  const frame = surface(width, height)
  const ctx = frame.getContext('2d')
  ctx.fillStyle = '#777'
  ctx.fillRect(0, 0, width, height)
  const scale = Math.min(width / img.width, height / img.height)
  const w = img.width * scale,
    h = img.height * scale,
    x = (width - w) / 2,
    y = (height - h) / 2
  ctx.drawImage(img, x, y, w, h)
  const result = await runner.local({ prompt, image: frame.toDataURL(), width, height, strength })
  signal.throwIfAborted()
  const layer = surface(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))
  const u = result.width / width,
    v = result.height / height
  layer
    .getContext('2d')
    .drawImage(result, x * u, y * v, w * u, h * v, 0, 0, layer.width, layer.height)
  return layer
}

// Maintain generated luminosity while taking hue and saturation from the source.
export function matchColors(layer, img) {
  const result = surface(layer.width, layer.height)
  const c = result.getContext('2d')
  c.drawImage(layer, 0, 0)
  c.globalCompositeOperation = 'color'
  c.drawImage(img, 0, 0, layer.width, layer.height)
  return result
}
