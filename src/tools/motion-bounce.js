// Bake a Matter.js simulation into portable, editable keys. Fixed units make
// the trajectory the same at every export resolution.
import Matter from 'matter-js'
const { Bodies, Body, Composite, Engine, Events } = Matter

export function bounceKeys(layer, ratio, seconds, { push, lift, bounce, gravity }) {
  if (layer.type !== 'Circle' && layer.type !== 'Bar') throw Error('Select a circle or bar first.')
  if (layer.parent !== undefined || layer.pivotX || layer.pivotY)
    throw Error('Detach this shape and center its pivot before simulating a fall.')
  const start = layer.keys[0]
  const [a, b] = ratio.split(':').map(Number)
  const w = 720 * a / Math.min(a, b), h = 720 * b / Math.min(a, b)
  const options = {
    restitution: bounce / 100,
    frictionAir: 0.003,
    friction: 0.16,
    angle: start.angle * Math.PI / 180,
  }
  const x = start.x * w / 100, y = start.y * h / 100, s = start.scale / 100
  const body = layer.type === 'Circle'
    ? Bodies.circle(x, y, 720 * 0.12 * s, options)
    : Bodies.rectangle(x, y, w * 0.58 * s, h * 0.106 * s, options)
  const { min, max } = body.bounds
  if (min.x < 0 || max.x > w || min.y < 0 || max.y > h)
    throw Error('Move the first key fully inside the canvas or reduce its scale.')
  const engine = Engine.create({ enableSleeping: true })
  engine.gravity.y = gravity / 100
  const wall = { isStatic: true, friction: 0.16 }
  Composite.add(engine.world, [
    body,
    Bodies.rectangle(w / 2, h + 40, w, 80, wall),
    Bodies.rectangle(w / 2, -40, w, 80, wall),
    Bodies.rectangle(-40, h / 2, 80, h, wall),
    Bodies.rectangle(w + 40, h / 2, 80, h, wall),
  ])
  // Translation only. Keep the shape's initial angle through bounces.
  Body.setInertia(body, Infinity)
  Body.setVelocity(body, { x: push * w / 6000, y: -lift * h / 6000 })
  const count = 60 * seconds
  const frames = [{ ...start, t: 0, ease: 'Linear' }]
  const times = new Set([0, count])
  Events.on(engine, 'collisionStart', () => {
    if (times.size < 16 && body.speed > 1) times.add(frames.length)
  })
  for (let i = 1; i <= count; i++) {
    Engine.update(engine, 1000 / 60)
    frames.push({
      ...start, t: Math.round(1000 * i / count), ease: 'Linear',
      x: 100 * body.position.x / w, y: 100 * body.position.y / h,
    })
  }
  Engine.clear(engine)
  // Retain impacts, then fit between them using the same 24-key editor budget.
  while (times.size < 24) {
    const points = [...times].sort((a, b) => a - b)
    let best, error = 0.02
    for (let n = 1; n < points.length; n++) {
      const left = points[n - 1], right = points[n]
      for (let i = left + 1; i < right; i++) {
        const t = (i - left) / (right - left)
        const delta = (axis) => frames[i][axis] -
          (frames[left][axis] * (1 - t) + frames[right][axis] * t)
        const distance = Math.hypot(delta('x'), delta('y'))
        if (distance > error) {
          best = i
          error = distance
        }
      }
    }
    if (!best) break
    times.add(best)
  }
  return [...times].sort((a, b) => a - b).map((i) => frames[i])
}
