// Three.js bones carry 2D layer transforms through a hierarchy. Store links
// by layer index and bind at the first frame, independent of stacking order.
import { Bone, Matrix4 } from 'three'

export function canAttach(layers, child, parent) {
  const seen = new Set([child])
  while (parent !== undefined) {
    if (!Number.isInteger(parent) || !layers[parent] || seen.has(parent)) return false
    seen.add(parent)
    parent = layers[parent].parent
  }
  return true
}

export function moveLayer(layers, index, step) {
  const links = layers.map((item) => [item, layers[item.parent]])
  const [item] = layers.splice(index, 1)
  if (step) layers.splice(index + step, 0, item)
  for (const [layer, parent] of links) {
    const i = layers.indexOf(parent)
    if (i >= 0) layer.parent = i
    else delete layer.parent
  }
  return step ? index + step : Math.max(0, index - 1)
}

function transform(key, layer, w, h) {
  const px = (layer.pivotX || 0) * w / 100
  const py = (layer.pivotY || 0) * h / 100
  const matrix = new Matrix4().makeTranslation(key.x * w / 100 + px, key.y * h / 100 + py, 0)
  matrix.multiply(new Matrix4().makeRotationZ(key.angle * Math.PI / 180))
  matrix.multiply(new Matrix4().makeScale(key.scale / 100, key.scale / 100, 1))
  return matrix.multiply(new Matrix4().makeTranslation(-px, -py, 0))
}

export function rigPose(layers, keys, w, h) {
  const rest = layers.map((layer) => transform(layer.keys[0], layer, w, h))
  const bones = layers.map((layer, i) => {
    const bone = new Bone()
    bone.matrixAutoUpdate = false
    bone.matrix.copy(transform(keys[i], layer, w, h))
    if (layer.parent !== undefined)
      bone.matrix.premultiply(rest[layer.parent].clone().invert())
    return bone
  })
  layers.forEach(({ parent }, i) => {
    if (parent !== undefined) bones[parent].add(bones[i])
  })
  for (const bone of bones) if (!bone.parent) bone.updateMatrixWorld(true)
  return bones.map((bone, i) => {
    const parent = layers[i].parent
    const [a, b, , , c, d, , , , , , , x, y] = bone.matrixWorld.elements
    let alpha = 1
    for (let node = i; node !== undefined; node = layers[node].parent) alpha *= keys[node].alpha / 100
    const inverse = parent === undefined ? new Matrix4()
      : rest[parent].clone().multiply(bones[parent].matrixWorld.clone().invert())
    const [u, v, , , p, q] = inverse.elements
    return {
      matrix: [a, b, c, d, x, y],
      alpha,
      // Pointer movement is a vector in the parent's coordinate system.
      drag: (dx, dy) => [(u * dx + p * dy * h / w), (v * dx * w / h + q * dy)],
    }
  })
}
