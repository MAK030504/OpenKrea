import { surface } from './references.js'
import { tilePlan, fadeEdge } from '../local/vendor/enhancer/tiles.js'

// Preserve uncropped edges even for panoramas below a checkpoint's minimum side.
export async function detailLayer(runner, img, prompt, strength, signal, seed) {
  signal.throwIfAborted()
  const { width, height } = runner.localDimensions(img.width + ':' + img.height)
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
  const result = await runner.local({
    prompt, image: frame.toDataURL(), width, height, strength, signal, seed,
  })
  signal.throwIfAborted()
  const layer = surface(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)))
  const u = result.width / width,
    v = result.height / height
  layer
    .getContext('2d')
    .drawImage(result, x * u, y * v, w * u, h * v, 0, 0, layer.width, layer.height)
  return layer
}

// Requests run sequentially. Only a complete, uncancelled set replaces the old layer.
export async function tiledDetails(runner, source, size, settings, signal, report) {
  const { width, height } = size
  const model = runner.checkpoint()
  const { tiles, xs, ys } = tilePlan(width, height, runner.localSize())
  const layer = surface(width, height)
  const row = surface(width, 1)
  const output = layer.getContext('2d')
  const strip = row.getContext('2d')
  const crop = surface(1, 1)
  const ctx = crop.getContext('2d')
  for (const [i, t] of tiles.entries()) {
    signal.throwIfAborted()
    if (model !== runner.checkpoint()) throw Error('The model changed. Restart the enhancement.')
    report(i + 1, tiles.length)
    crop.width = t.width
    crop.height = t.height
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(source, -t.x, -t.y, width, height)
    const part = await detailLayer(runner, crop, settings.prompt, settings.strength, signal, settings.seed)
    signal.throwIfAborted()
    ctx.clearRect(0, 0, t.width, t.height)
    ctx.drawImage(part, 0, 0, t.width, t.height)
    fadeEdge(ctx, t.left, 0)
    if (!t.x) row.height = t.height
    strip.drawImage(crop, t.x, 0)
    if (t.x + t.width === width) {
      fadeEdge(strip, 0, t.top)
      output.drawImage(row, 0, t.y)
    }
  }
  return { layer, grid: { xs, ys } }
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
