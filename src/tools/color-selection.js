// Color-contiguous selection, independent of model availability. Use source pixels
// from the current revision, never the visible pink overlay or another canvas.
import MagicWand from 'magic-wand-tool'
import { surface } from './references.js'

export function colorSelection() {
  let source, image, mask
  return (canvas, [x, y], tolerance) => {
    const { width, height } = canvas
    if (source !== canvas) {
      const pixels = canvas.getContext('2d').getImageData(0, 0, width, height)
      image = { data: pixels.data, width, height, bytes: 4 }
      source = canvas
      mask = surface(width, height)
    }
    const at = (v, max) => Math.max(0, Math.min(max - 1, Math.floor(v)))
    const region = MagicWand.floodFill(image, at(x, width), at(y, height), tolerance)
    const ctx = mask.getContext('2d')
    const overlay = ctx.createImageData(width, height)
    for (let n = 0; n < region.data.length; n++) {
      if (!region.data[n]) continue
      const i = n * 4
      overlay.data[i] = 255
      overlay.data[i + 1] = 48
      overlay.data[i + 2] = 136
      overlay.data[i + 3] = 255
    }
    ctx.putImageData(overlay, 0, 0)
    return mask
  }
}
