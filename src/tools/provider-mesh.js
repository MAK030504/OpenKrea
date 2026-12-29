// Three.js r188 loads the saved GLB itself. No provider link or external model
// resources are needed to reopen this preview.
import {
  Box3, Color, DirectionalLight, HemisphereLight, LoadingManager, PerspectiveCamera,
  Scene, Sphere, WebGLRenderer,
} from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export async function previewMesh(file, { screen, signal }) {
  if (signal.aborted) return
  const panel = document.createElement('dialog')
  panel.className = 'providerMesh'
  panel.setAttribute('aria-label', '3D model preview')
  panel.innerHTML = `<div class="row"><b>TRELLIS</b><span class="space"></span>
    <button type="button" autofocus>Close</button></div>
    <p role="status">Opening the saved model…</p>`
  screen.append(panel)
  const close = () => panel.close()
  panel.querySelector('button').onclick = close
  const closed = new Promise(resolve => panel.addEventListener('close', resolve, { once: true }))
  signal.addEventListener('abort', close, { once: true })
  let model, renderer, controls
  try {
    panel.showModal()
    const manager = new LoadingManager()
    manager.setURLModifier(url => {
      if (!/^(blob|data):/.test(url)) throw Error('The model refers to an external file.')
      return url
    })
    const gltf = await new GLTFLoader(manager).parseAsync(await file.arrayBuffer(), '')
    model = gltf.scene
    if (signal.aborted || !panel.open) return
    const { center, radius } = new Box3().setFromObject(model).getBoundingSphere(new Sphere())
    if (!Number.isFinite(radius) || radius <= 0) throw Error('No visible surfaces.')
    const scene = new Scene()
    scene.background = new Color(0xeeeef1)
    const key = new DirectionalLight(0xfffaf5, 2.1)
    key.position.set(-1, 3, 2)
    scene.add(model, key, new HemisphereLight(0xffffff, 0xb9cafa, 1.8))
    const camera = new PerspectiveCamera(40, 1, radius / 100, radius * 100)
    camera.position.set(0.65, 0.45, 3.2).multiplyScalar(radius).add(center)
    renderer = new WebGLRenderer({ antialias: true })
    renderer.setSize(900, 900, false)
    panel.append(renderer.domElement)
    controls = new OrbitControls(camera, renderer.domElement)
    controls.target.copy(center)
    controls.minDistance = radius * 1.05
    controls.maxDistance = radius * 12
    controls.update()
    const draw = () => renderer.render(scene, camera)
    controls.addEventListener('change', draw)
    draw()
    panel.querySelector('p').textContent = 'Drag to rotate. Scroll or pinch to zoom.'
    await closed
  } finally {
    signal.removeEventListener('abort', close)
    controls?.dispose()
    model?.traverse(object => {
      object.geometry?.dispose()
      for (const material of [object.material].flat()) {
        if (!material) continue
        for (const texture of Object.values(material)) {
          if (!texture?.isTexture) continue
          texture.image?.close?.()
          texture.dispose()
        }
        material.dispose()
      }
    })
    renderer?.dispose()
    if (panel.open) close()
    panel.remove()
  }
}
