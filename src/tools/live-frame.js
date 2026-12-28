import { cover, surface } from './references.js'
import { render } from '../art.js'

export function fitFrame(width, height, edge) {
  const scale = edge / Math.max(width, height)
  return { width: Math.round(width * scale), height: Math.round(height * scale) }
}

export function liveFrame(source, { width, height }) {
  if (source.width === width && source.height === height) return source
  const result = surface(width, height)
  cover(result.getContext('2d'), source, 0, 0, width, height)
  return result
}

// The print renderer uses square coordinates. Crop its finished plate to
// keep the square document intact at every output aspect ratio.
export function printFrame(source, destination, aspect, edge, look, mix) {
  const [w, h] = aspect.split(':').map(Number)
  const { width, height } = fitFrame(w, h, edge)
  if (destination.width !== width) destination.width = width
  if (destination.height !== height) destination.height = height
  const plate = width === height ? destination : surface(edge, edge)
  render(source, plate, look, mix)
  if (plate !== destination) cover(destination.getContext('2d'), plate, 0, 0, width, height)
}
