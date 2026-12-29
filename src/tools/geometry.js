import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Upload } from 'lucide'
import { entryNav } from './asset-entry.js'
import { buildRelief, exportRelief } from './relief.js'
import { loadImage } from './references.js'
import './geometry.css'

export function geometry({
  screen,
  id,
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
  sendPrompt,
  openAsset,
  ico,
}) {
  if (signal.aborted) return
  const meshPage = id === 'mesh'
  let selected = !!src
  screen.innerHTML = `<div class="assetEntry meshEntry">
    <div class="reliefLayout">
      <section>
        <div class="entryTrail"><a href="#home">OpenKrea</a> / <a href="#apps">Apps</a> / ${meshPage ? 'Image to 3D' : '3D relief'}</div>
        <h1>Image to<br>${meshPage ? '3D mesh' : '3D relief'}</h1>
        <p>${meshPage ? 'Choose a picture for a paid TRELLIS reconstruction. Compare a local relief first, or export that surface on your device for free.' : 'Turn a picture into a textured surface by raising its brightest areas. Rotate the view, adjust its depth and export GLB, OBJ, FBX, PLY or STL.'}</p>
      </section>
      <div class="reliefTool">
        <div class="entryDemo">
          <div id="meshStage"></div>
          <img id="meshBefore" alt="Original" class="entryBefore">
          <span>Image</span><button id="meshHandle">3D relief ↻</button>
          <input type="range" min="0" max="100" value="50" aria-label="Compare 3D relief" id="meshCompare">
          <button id="meshUpload">${ico(Upload)} Upload a picture</button>
        </div>
        <div class="reliefPrompt">
          <label for="toMesh">Or start with words</label>
          <textarea id="toMesh" rows="2" maxlength="1100" placeholder="A cobalt enamel flower with a golden center"></textarea>
          <div><button id="meshPick">Choose from Files</button><button id="meshSubmit">Upload an image</button></div>
        </div>
        <p id="meshHint"></p>
        ${meshPage ? '<a class="meshJobs" href="#mesh?provider=fal">Review recent TRELLIS jobs ↗</a>' : ''}
      </div>
    </div>
    <section class="reliefControls">
      <div><h2>Shape the surface</h2>
        <label>Depth<input id="depth" type="range" min="-100" max="100" value="45"></label>
        <label>Material<select id="material"><option>Textured</option><option>Clay</option><option>Wireframe</option></select></label>
        <div><button id="meshRotate" aria-pressed="false">Rotate view</button><button id="resetView">Reset view</button><button id="meshStill">Save view to Files</button></div>
      </div>
      <div><h2>Export 3D relief</h2>
        <p>This mesh is an open surface. Choose GLB for a textured model or STL, PLY and OBJ for geometry. Wireframe affects the preview only.</p>
        <div>${['GLB', 'OBJ', 'FBX', 'PLY', 'STL'].map((f) => '<button disabled id="' + f.toLowerCase() + '" data-export-mesh="' + f + '">Download ' + f + '</button>').join('')}</div>
        <p id="meshInfo" role="status"></p>
        <button id="trellis">Create a full mesh with TRELLIS · Paid ↗</button>
      </div>
    </section>
  </div>`
  entryNav(screen.querySelector('.meshEntry'), ico)
  const holder = $('meshStage')
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 100)
  scene.background = new THREE.Color(0xeeeef1)
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9cafa, 1.8))
  const key = new THREE.DirectionalLight(0xfffaf5, 2.1)
  key.position.set(-1, 3, 2)
  scene.add(key)
  let renderer, controls, model, image
  const range = $('meshCompare')
  const original = $('meshBefore')
  const demo = holder.parentElement
  const downloads = screen.querySelectorAll('[data-export-mesh]')
  function redraw() {
    renderer?.render(scene, camera)
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    holder.append(renderer.domElement)
    controls = new OrbitControls(camera, renderer.domElement)
    controls.minDistance = 1
    controls.maxDistance = 12
    controls.addEventListener('change', redraw)
  } catch {
    renderer?.dispose()
    renderer = undefined
    $('meshStill').disabled =
      $('resetView').disabled =
      $('meshRotate').disabled =
      range.disabled =
        true
    $('meshHint').textContent =
      'This browser cannot show the 3D preview. You can still export the surface from the source image.'
    $('meshHandle').hidden = true
    demo.classList.add('flat')
  }
  function compare() {
    original.style.clipPath = 'inset(0 ' + (100 - range.value) + '% 0 0)'
    demo.style.setProperty('--divider', range.value + '%')
  }
  range.oninput = compare
  function orbit(enabled) {
    if (!controls) return
    demo.classList.toggle('rotating', enabled)
    controls.enabled = enabled
    $('meshRotate').setAttribute('aria-pressed', enabled)
    $('meshHandle').textContent = enabled ? 'Compare' : '3D relief ↻'
    $('meshRotate').textContent = enabled ? 'Compare original' : 'Rotate view'
    $('meshHint').textContent = enabled
      ? 'Drag the surface to rotate. Scroll or pinch to zoom.'
      : meshPage
        ? 'The preview is a local relief. Submitting a full mesh to fal requires confirmation.'
        : 'Use the slider to compare. A prompt opens Image. After generating, choose 3D in Files.'
  }
  $('meshHandle').onclick = () => orbit(!controls.enabled)
  $('meshRotate').onclick = () => {
    orbit(!controls.enabled)
    demo.scrollIntoView({ block: 'center' })
  }
  compare()
  orbit(false)
  function update() {
    if (!model) return
    model.update(+$('depth').value, $('material').value)
    redraw()
  }
  let sequence = 0
  async function change(source, picked = true) {
    const current = ++sequence
    try {
      const next = await loadImage(source)
      if (signal.aborted || current !== sequence) return
      const nextModel = buildRelief(next)
      if (model) {
        scene.remove(model.mesh)
        model.dispose()
      }
      image = next
      selected = picked
      $('toMesh').oninput()
      model = nextModel
      scene.add(model.mesh)
      original.src = source
      update()
      $('meshInfo').textContent =
        '32,768 triangles · ' + image.width + ' × ' + image.height + ' texture'
      for (const action of downloads) action.disabled = false
    } catch {
      if (!signal.aborted) toast('Could not read this picture. Choose another one.')
    }
  }
  $('depth').oninput = $('material').onchange = update
  $('meshUpload').onclick = () => upload(change)
  $('meshPick').onclick = () => assets(change)
  $('toMesh').oninput = () => {
    $('meshSubmit').textContent = $('toMesh').value.trim()
      ? 'Open in Image'
      : meshPage && selected
        ? 'Review TRELLIS · Paid'
        : 'Upload an image'
  }
  $('meshSubmit').onclick = () => {
    const prompt = $('toMesh').value.trim()
    if (prompt) sendPrompt(prompt)
    else if (meshPage && selected) $('trellis').click()
    else upload(change)
  }
  $('trellis').onclick = () => {
    if (image) openAsset('mesh', image.src)
  }
  $('resetView').onclick = () => {
    camera.position.set(0.75, -1.8, 5.65)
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
  for (const action of downloads)
    action.onclick = async () => {
      action.disabled = true
      try {
        const format = action.dataset.exportMesh
        const file = await exportRelief(
          image,
          format,
          +$('depth').value,
          $('material').value === 'Clay' ? 'Clay' : 'Textured',
        )
        if (!signal.aborted) save(file, 'relief.' + format.toLowerCase())
      } catch (e) {
        if (!signal.aborted) toast(e.message)
      } finally {
        action.disabled = false
      }
    }
  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect()
      model?.dispose()
      controls?.dispose()
      renderer?.dispose()
    },
    { once: true },
  )
  return change(src || flatten().toDataURL(), !!src)
}
