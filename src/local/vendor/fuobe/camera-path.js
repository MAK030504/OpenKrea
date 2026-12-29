// Adapted from Fuobe src/lib/camera-path.ts (MIT, public/LICENSE-Fuobe.txt).
// Change the interpolated channels to world position, aim and focal length,
// and allow an easing curve on the segment leading to each destination.
import { Easing } from '@tweenjs/tween.js'

export const MAX_KEYS = 24
export const curves = {
  Linear: Easing.Linear.None,
  Smooth: Easing.Cubic.InOut,
  Accelerate: Easing.Quadratic.In,
  Decelerate: Easing.Quadratic.Out,
}
const fields = ['x', 'y', 'z', 'aimX', 'aimY', 'aimZ', 'lens']

export function keyAt(list, t) {
  if (t <= list[0].t) return { ...list[0], t }
  const last = list[list.length - 1]
  if (t >= last.t) return { ...last, t }
  let i = 0
  while (i < list.length - 2 && list[i + 1].t < t) i++
  const a = list[i]
  const b = list[i + 1]
  const f = b.t > a.t ? curves[b.ease]((t - a.t) / (b.t - a.t)) : 1
  const key = { t, ease: b.ease }
  for (const name of fields) key[name] = a[name] + (b[name] - a[name]) * f
  return key
}
