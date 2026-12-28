import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { STLExporter } from 'three/addons/exporters/STLExporter.js'

export function geometry({
  screen,
  $,
  src,
  assets,
  upload,
  flatten,
  keep,
  signal,
  save,
  toast,
  go,
}) {
  if (signal.aborted) return
  screen.innerHTML = `<div class="editDesk"><div class="meshWindow"></div>
    <div class="properties"><h2>3D relief</h2><p>Raise bright areas of a picture into a textured surface. Drag to orbit or scroll to zoom.</p>
    <div class="row"><button id="meshUpload">Upload</button><button id="meshPick">Select asset</button></div>
    <label>Depth<input id="depth" type="range" min="-100" max="100" value="45"></label>
    <label>Material<select id="material"><option>Textured</option><option>Clay</option><option>Wireframe</option></select></label>
    <button id="resetView">Reset view</button><button class="primary" id="glb">Download GLB</button><button id="stl">Download STL</button>
    <button id="meshStill">Save view to Files</button><button id="trellis">AI mesh · TRELLIS ↗</button>
    <p id="meshInfo" role="status"></p></div></div>`
  const holder = screen.querySelector('.meshWindow')
  const scene = new THREE.Scene(),
    camera = new THREE.PerspectiveCamera(38, 1, 0.01, 100)
  scene.background = new THREE.Color(0x16171c)
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9cafa, 1.8))
  const key = new THREE.DirectionalLight(0xfffaf5, 2.1)
  key.position.set(-1, 3, 2)
  scene.add(key)
  let renderer, controls
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    holder.append(renderer.domElement)
    controls = new OrbitControls(camera, renderer.domElement)
    controls.addEventListener('change', redraw)
  } catch {
    holder.textContent =
      'WebGL is unavailable. The source image is shown below. Mesh export is available.'
    $('meshStill').disabled = $('resetView').disabled = true
  }
  const geometry = new THREE.PlaneGeometry(3, 3, 128, 128)
  const material = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.73 })
  const mesh = new THREE.Mesh(geometry, material)
  scene.add(mesh)
  let texture, heights
  function redraw() {
    renderer?.render(scene, camera)
  }
  function update() {
    if (!heights) return
    const attr = geometry.getAttribute('position')
    for (let i = 0; i < attr.count; i++) attr.setZ(i, (heights[i] * +$('depth').value) / 100)
    attr.needsUpdate = true
    geometry.computeVertexNormals()
    material.map = $('material').value === 'Textured' ? texture : null
    material.wireframe = $('material').value === 'Wireframe'
    material.needsUpdate = true
    redraw()
  }
  let sequence = 0
  async function change(source) {
    const current = ++sequence
    const image = new Image()
    image.src = source
    await image.decode()
    if (signal.aborted || current !== sequence) return
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 129
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0, 129, 129)
    const data = ctx.getImageData(0, 0, 129, 129).data
    heights = Float32Array.from(
      { length: 129 * 129 },
      (_, i) =>
        (data[i * 4] * 0.2126 + data[i * 4 + 1] * 0.7152 + data[i * 4 + 2] * 0.0722) / 255 - 0.5,
    )
    const ratio = image.width / image.height
    mesh.scale.set(Math.min(1, ratio), Math.min(1, 1 / ratio), 1)
    texture?.dispose()
    texture = new THREE.Texture(image)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.needsUpdate = true
    if (!renderer) {
      holder.querySelector('img')?.remove()
      holder.append(image)
    }
    $('meshInfo').textContent =
      '32,768 triangles · ' + image.width + ' × ' + image.height + ' texture'
    update()
  }
  $('depth').oninput = $('material').onchange = update
  $('meshUpload').onclick = () => upload(change)
  $('meshPick').onclick = () => assets(change)
  $('trellis').onclick = () => go('mesh')
  $('resetView').onclick = () => {
    camera.position.set(0.75, -1.8, 4.9)
    controls?.target.set(0, 0, 0)
    controls?.update()
    redraw()
  }
  $('resetView').onclick()
  const observer = new ResizeObserver(() => {
    if (!renderer || !holder.clientHeight) return
    camera.aspect = holder.clientWidth / holder.clientHeight
    camera.updateProjectionMatrix()
    renderer.setSize(holder.clientWidth, holder.clientHeight, false)
    redraw()
  })
  observer.observe(holder)
  $('meshStill').onclick = () => {
    redraw()
    keep(renderer.domElement.toDataURL(), '3D relief')
    go('files')
  }
  $('glb').onclick = async () => {
    try {
      mesh.updateMatrixWorld()
      const file = await new GLTFExporter().parseAsync(mesh, { binary: true })
      save(new Blob([file], { type: 'model/gltf-binary' }), 'relief.glb')
    } catch (e) {
      toast(e.message)
    }
  }
  $('stl').onclick = () => {
    mesh.updateMatrixWorld()
    save(new Blob([new STLExporter().parse(mesh, { binary: true })]), 'relief.stl')
  }
  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect()
      geometry.dispose()
      texture?.dispose()
      material.dispose()
      controls?.dispose()
      renderer?.dispose()
    },
    { once: true },
  )
  return change(src || flatten().toDataURL())
}
