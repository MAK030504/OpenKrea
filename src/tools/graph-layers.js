import { surface } from './references.js'

export function overlay([base, layer], placement) {
  const { width, height } = base
  const output = surface(width, height)
  const g = output.getContext('2d')
  g.drawImage(base, 0, 0)
  const ratio = placement === 'Fit' ? 1 : placement === 'Center' ? 0.5 : 0.3
  const scale = Math.min(width / layer.width, height / layer.height) * ratio
  const w = layer.width * scale,
    h = layer.height * scale
  const inset = Math.min(width, height) * 0.04
  const x = placement.endsWith('left')
    ? inset
    : placement.endsWith('right')
      ? width - inset - w
      : (width - w) / 2
  const y = placement.startsWith('Top')
    ? inset
    : placement.startsWith('Bottom')
      ? height - inset - h
      : (height - h) / 2
  g.drawImage(layer, x, y, w, h)
  return output
}

export function applyMask([base, selection], mode) {
  const { width, height } = base
  const output = surface(width, height)
  const g = output.getContext('2d', { willReadFrequently: true })
  g.drawImage(selection, 0, 0, width, height)
  if (!mode.startsWith('Alpha')) {
    const alpha = g.getImageData(0, 0, width, height)
    const data = alpha.data
    for (let i = 0; i < data.length; i += 4) {
      const light = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) / 255
      data[i + 3] *= mode === 'White keeps' ? light : 1 - light
    }
    g.putImageData(alpha, 0, 0)
  }
  g.globalCompositeOperation = mode === 'Alpha removes' ? 'source-out' : 'source-in'
  g.drawImage(base, 0, 0)
  g.globalCompositeOperation = 'source-over'
  return output
}
