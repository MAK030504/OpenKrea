import * as THREE from 'three'
import { MarchingCubes } from 'three/addons/objects/MarchingCubes.js'
import { accumulate, silhouette } from '../local/vendor/visual-hull.js'
import { surface } from './references.js'

// MarchingCubes preallocates space. Copy only the indexed vertices it emitted,
// so GLB, OBJ, STL, PLY and FBX all receive the same complete geometry.
export function hullGeometry(raster, budget) {
  let n = Math.min(104, Math.floor(Math.sqrt(budget / 5)))
  const material = new THREE.MeshBasicMaterial()
  try {
    while (n >= 8) {
      const field = new MarchingCubes(n + 4, material, false, false, budget + 1)
      try {
        const masks = raster(n)
        field.isolation = accumulate(field.field, field.size, ...masks)
        field.update()
        const count = field.geometry.drawRange.count
        if (count > budget * 3) {
          n = Math.floor(n * 0.75)
          continue
        }
        if (!count) throw Error('Choose a clearer outline, or raise the face limit.')
        const indices = field.geometry.index.array.slice(0, count)
        let vertices = 0
        for (const i of indices) vertices = Math.max(i + 1, vertices)
        const positions = field.positionArray.slice(0, 3 * vertices)
        const uv = new Float32Array(vertices * 2)
        const span = (2 * n) / field.size
        for (let i = 0; i < vertices; i++) {
          uv[2 * i] = (positions[3 * i] + 1 / field.size) / span + 0.5
          uv[2 * i + 1] = (positions[3 * i + 1] + 1 / field.size) / span + 0.5
        }
        const geometry = new THREE.BufferGeometry()
        geometry.setIndex(new THREE.BufferAttribute(indices, 1))
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
        geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
        geometry.computeVertexNormals()
        geometry.center()
        return geometry
      } finally {
        field.geometry.dispose()
      }
    }
  } finally {
    material.dispose()
  }
  throw Error('Raise the face limit or use a simpler outline.')
}

export function buildHull(front, right, top, budget, cutoff) {
  const geometry = hullGeometry((n) => [front, right, top].map((image) => {
    if (!image) return null
    const ctx = surface(n, n).getContext('2d')
    ctx.drawImage(image, 0, 0, n, n)
    return silhouette(ctx.getImageData(0, 0, n, n).data, cutoff)
  }), budget)
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = right ? 'Multi-view hull' : 'Solid outline'
  const texture = new THREE.Texture(front)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.needsUpdate = true
  const aspect = front.width / front.height
  const scale = 3 / Math.max(geometry.boundingBox.max.x * 2 * aspect, geometry.boundingBox.max.y * 2, right ? geometry.boundingBox.max.z * 2 * right.width / right.height : 0.1)
  function update(depth, mode) {
    mesh.scale.set(scale * aspect, scale, scale * (right ? right.width / right.height : 0.25) * depth / 45)
    material.map = mode === 'Textured' ? texture : null
    material.wireframe = mode === 'Wireframe'
    material.needsUpdate = true
    mesh.updateMatrixWorld()
  }
  function dispose() {
    material.dispose()
    texture.dispose()
    geometry.dispose()
  }
  return { mesh, update, dispose }
}
