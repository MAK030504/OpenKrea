import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { Upload } from 'lucide'
import { entryNav } from './asset-entry.js'
import { meshEditor, shapeControls, surfaceControls } from './mesh-editor.js'
import './geometry.css'

export function geometry({
  screen,
  id,
  $,
  src,
  assets,
  db,
  params,
  place,
  upload,
  flatten,
  allFiles,
  filesReady,
  storeFiles,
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
          <button id="meshUpload">${ico(Upload)} Pick a photo</button>
        </div>
        <div class="reliefPrompt">
          <label for="toMesh">Or start with words</label>
          <textarea id="toMesh" rows="2" maxlength="1100" placeholder="A cobalt enamel flower with a golden center"></textarea>
          <div><button id="meshPick">Choose from Files</button><button id="meshSubmit">Choose a photo</button></div>
        </div>
        <p id="meshHint"></p>
        ${meshPage ? '<a class="meshJobs" href="#mesh?provider=fal">Review recent TRELLIS jobs ↗</a>' : ''}
      </div>
    </div>
    <section class="reliefControls">
      <div><h2>Shape the surface</h2>
        ${shapeControls}
        <label>Depth<input id="depth" type="range" min="-100" max="100" value="45"></label>
        <label>Material<select id="material"><option>Textured</option><option>Clay</option><option>Wireframe</option></select></label>
        ${surfaceControls}
        <div><button id="meshRotate" aria-pressed="false">Rotate view</button><button id="resetView">Reset view</button><button id="meshStill">Save view to Files</button><button id="meshPng">Download view as PNG</button><button id="meshLive">Send to Realtime</button></div>
      </div>
      <div><h2>Export <span id="meshMode">3D relief</span></h2>
        <p>GLB saves the material or wireframe. FBX saves a solid surface. Both include the camera. STL, PLY and OBJ save the shape only. Rotate model changes the shape’s orientation. Rotate view moves the camera.</p>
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
  camera.name = 'Relief view'
  scene.background = new THREE.Color(0xeeeef1)
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb9cafa, 1.8))
  const key = new THREE.DirectionalLight(0xfffaf5, 2.1)
  key.position.set(-1, 3, 2)
  scene.add(key)
  let renderer, controls
  const range = $('meshCompare')
  const original = $('meshBefore')
  const demo = holder.parentElement
  function redraw() {
    renderer?.render(scene, camera)
  }
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true })
    renderer.setPixelRatio(Math.min(2, devicePixelRatio))
    holder.append(renderer.domElement)
    controls = new OrbitControls(camera, renderer.domElement)
    controls.minDistance = 1
    controls.maxDistance = 12
    controls.addEventListener('change', redraw)
  } catch {
    controls?.dispose()
    controls = undefined
    renderer?.dispose()
    renderer = undefined
    holder.replaceChildren()
    $('meshLive').disabled =
      $('meshPng').disabled =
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
    $('meshHandle').textContent = enabled ? 'Compare' : $('meshMode').textContent + ' ↻'
    $('meshRotate').textContent = enabled ? 'Compare original' : 'Rotate view'
    $('meshHint').textContent = enabled
      ? 'Drag the surface to rotate. Scroll or pinch to zoom.'
      : meshPage
        ? 'This preview runs locally. TRELLIS uses only the front image and requires confirmation.'
        : 'Use the slider to compare. A prompt opens Image. After generating, choose 3D in Files.'
  }
  compare()
  orbit(false)
  const observer = new ResizeObserver(() => {
    if (!renderer || !holder.clientHeight) return
    camera.aspect = holder.clientWidth / holder.clientHeight
    camera.updateProjectionMatrix()
    renderer.setSize(holder.clientWidth, holder.clientHeight, false)
    redraw()
  })
  observer.observe(holder)
  signal.addEventListener(
    'abort',
    () => {
      observer.disconnect()
      controls?.dispose()
      renderer?.dispose()
    },
    { once: true },
  )
  return meshEditor({
    $, screen, db, params, signal, camera, controls, scene, renderer, redraw, orbit, compare,
    assets, upload, save, allFiles, filesReady, storeFiles, go, place, toast, openAsset, sendPrompt,
    src: { front: src || flatten().toDataURL(), picked: !!src, paid: meshPage },
  })
}
