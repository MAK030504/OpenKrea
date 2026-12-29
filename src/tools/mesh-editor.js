import { get, set } from 'idb-keyval'
import { buildRelief, exportMesh } from './relief.js'
import { buildHull } from './mesh-hull.js'
import { loadImage, surface } from './references.js'
import { sceneHistory } from './scene-history.js'

const projectKey = 'mesh-project-v1'
const linked = (id) => 'mesh-layer-v1-' + id
const origin = { eye: [0.75, -1.8, 5.65], target: [0, 0, 0] }
const settings = ['depth', 'material', 'meshTint', 'meshMatte', 'meshMetal', 'meshAngle',
  'meshCells', 'meshCutoff', 'meshCompare', 'toMesh']
const rebuild = ['front', 'right', 'top', 'solid', 'meshCells', 'meshCutoff']

export const shapeControls = `
  <div><button id="meshUndo">Undo</button><button id="meshRedo">Redo</button>
    <button id="meshSave">Save project</button><button id="meshOpen" hidden>Reopen saved project</button></div>
  <label>Face limit<select id="meshCells"><option value="32">2,048</option><option value="64">8,192</option>
    <option value="128" selected>32,768</option><option value="192">73,728</option></select></label>
  <div><button id="meshFlat">Photo relief</button><button id="meshSolid">Solid outline</button>
    <button id="meshLetters">Extrude lettering</button></div>
  <details id="meshViews"><summary>Build from multiple views</summary>
    <p>Use the main picture as the front. Add a matching right side and optionally the top. Center your subject at the same scale against white or transparency. The outlines shape the volume and the front supplies its texture.</p>
    ${['right', 'top'].map((view) => '<div data-view="' + view + '"><img hidden alt="' + view + ' view"><button>Upload ' + view + '</button><button>Choose ' + view + '</button><button>Remove ' + view + '</button></div>').join('')}
  </details>
  <label>Ignore near-white<input type="range" min="0" max="160" value="20" id="meshCutoff"></label>
`
export const surfaceControls = `
  <label>Base color<input type="color" value="#ffffff" id="meshTint"></label>
  <label>Roughness<input type="range" min="0" max="100" value="73" id="meshMatte"></label>
  <label>Metallic<input type="range" min="0" max="100" value="0" id="meshMetal"></label>
  <label>Rotate model<input type="range" min="-180" max="180" value="0" id="meshAngle"></label>
`

export async function meshEditor({
  $, screen, db, params, src, signal, camera, controls, scene, renderer, redraw, orbit,
  compare, assets, upload, save, keep, go, place, toast, openAsset, sendPrompt,
}) {
  const host = screen.querySelector('.meshEntry')
  const info = $('meshInfo')
  const downloads = host.querySelectorAll('[data-export-mesh]')
  const fields = () => Object.fromEntries(settings.map((id) => [id, $(id).value]))
  const view = () => ({
    eye: camera.position.toArray(),
    target: controls?.target.toArray() || origin.target,
    orbiting: !!controls?.enabled,
  })
  let doc, model, history
  let images = new Map()
  let layerId = null
  function prompt() {
    $('meshSubmit').textContent = $('toMesh').value.trim()
      ? 'Open in Image'
      : doc?.paid && doc.picked ? 'Review TRELLIS · Paid' : 'Upload an image'
  }
  function appearance() {
    const mesh = model.mesh
    model.update(+$('depth').value, $('material').value)
    mesh.material.color.set($('meshTint').value)
    mesh.material.roughness = +$('meshMatte').value / 100
    mesh.material.metalness = +$('meshMetal').value / 100
    mesh.rotation.y = +$('meshAngle').value * Math.PI / 180
    mesh.updateMatrixWorld()
    redraw()
  }
  function sync() {
    $('depth').min = doc.solid ? 1 : -100
    for (const id of settings) $(id).value = doc[id]
    $('meshBefore').src = doc.front
    $('meshCutoff').disabled = !doc.solid
    $('meshSolid').setAttribute('aria-pressed', !!doc.solid && !doc.right)
    $('meshFlat').setAttribute('aria-pressed', !doc.solid)
    $('meshMode').textContent = doc.right ? 'Multi-view mesh' : doc.solid ? 'Solid outline' : '3D relief'
    for (const row of host.querySelectorAll('[data-view]')) {
      const key = row.dataset.view
      const [thumb, add, pick, remove] = row.children
      thumb.hidden = remove.hidden = !doc[key]
      if (doc[key]) thumb.src = doc[key]
      else thumb.removeAttribute('src')
      add.disabled = pick.disabled = key === 'top' && !doc.right
    }
    prompt()
    compare()
    camera.position.fromArray(doc.eye)
    controls?.target.fromArray(doc.target)
    controls?.update()
    orbit(!!doc.orbiting)
    appearance()
    const image = images.get(doc.front)
    const count = model.mesh.geometry.index.count / 3
    info.textContent = count.toLocaleString('en-US') + ' triangles · ' + image.width + ' × ' + image.height + ' texture'
    for (const button of downloads) button.disabled = false
  }
  async function show(next, remember = true) {
    host.inert = true
    try {
      if (!model || rebuild.some((key) => next[key] !== doc[key])) {
        const sources = new Set([next.front, next.right, next.top].filter(Boolean))
        const loaded = new Map()
        for (const source of sources) {
          loaded.set(source, images.get(source) || await loadImage(source))
          if (signal.aborted) return
        }
        const cells = +next.meshCells
        const front = loaded.get(next.front)
        const replacement = next.solid
          ? buildHull(front, loaded.get(next.right), loaded.get(next.top), 2 * cells * cells, +next.meshCutoff)
          : buildRelief(front, cells)
        if (model) {
          scene.remove(model.mesh)
          model.dispose()
        }
        images = loaded
        model = replacement
        scene.add(model.mesh)
      }
      doc = next
      sync()
      if (remember) history?.remember()
    } catch (e) {
      if (signal.aborted) return
      if (doc) sync()
      info.textContent = e.name === 'Error' ? e.message : 'Choose a readable image and try again.'
    } finally {
      host.inert = false
    }
  }
  const edit = (patch) => show({ ...doc, ...view(), ...fields(), ...patch })
  const front = (source) => edit({ front: source, picked: true, right: null, top: null, solid: false })
  const solid = (patch) => edit({
    solid: true, depth: Math.max(1, +$('depth').value) || 45, orbiting: true, ...patch,
  })
  const dispose = () => model?.dispose()
  signal.addEventListener('abort', dispose, { once: true })
  const defaults = { ...origin, ...fields(), ...src }
  host.inert = true
  let saved
  try {
    saved = await get(projectKey, db)
    const key = params.get('layer')
    if (key && /^[a-f0-9-]{36}$/.test(key)) {
      const linkedDoc = await get(linked(key), db)
      if (linkedDoc) {
        layerId = key
        Object.assign(defaults, linkedDoc, { paid: false })
      } else toast('This layer was created in a different browser. Open its source picture here.')
    }
  } catch {
    toast('Saved projects are unavailable. You can still download the model.')
  }
  if (signal.aborted) return
  await show(defaults, false)
  if (signal.aborted || !doc) return
  history = sceneHistory({
    signal, read: () => doc, restore: (value) => show(value, false),
    undo: $('meshUndo'), redo: $('meshRedo'),
  })
  $('meshOpen').hidden = !saved
  $('meshSave').onclick = async () => {
    const snapshot = { ...doc, ...view(), ...fields() }
    try {
      await set(projectKey, snapshot, db)
      saved = snapshot
      if (!signal.aborted) {
        $('meshOpen').hidden = false
        info.textContent = 'Project saved in this browser.'
      }
    } catch {
      toast('Storage is full. Download the mesh before closing.')
    }
  }
  $('meshOpen').onclick = () => show({ ...saved, paid: doc.paid })
  for (const id of settings) {
    if (id === 'toMesh') {
      $(id).oninput = prompt
      $(id).onchange = () => {
        doc = { ...doc, toMesh: $(id).value }
        history.remember()
      }
      continue
    }
    if (!rebuild.includes(id)) $(id).oninput = id === 'meshCompare' ? compare : appearance
    $(id).onchange = () => edit({})
  }
  $('meshUpload').onclick = () => upload(front)
  $('meshPick').onclick = () => assets(front)
  $('meshSubmit').onclick = () => {
    const text = $('toMesh').value.trim()
    if (text) sendPrompt(text)
    else if (doc.paid && doc.picked) $('trellis').click()
    else upload(front)
  }
  $('trellis').onclick = () => openAsset('mesh', doc.front)
  $('meshFlat').onclick = () => edit({ solid: false, right: null, top: null })
  $('meshSolid').onclick = () => solid({ right: null, top: null })
  $('meshLetters').onclick = () => {
    const text = $('toMesh').value.trim()
    if (!text || text.length > 16) return toast('Type 1–16 characters in the words field above.')
    const canvas = surface(1024, 400)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#3951a8'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '800 300px "Inter Variable", sans-serif'
    ctx.fillText(text, 512, 200, 950)
    solid({ front: canvas.toDataURL(), right: null, top: null, picked: true, meshCutoff: '20' })
  }
  for (const row of host.querySelectorAll('[data-view]')) {
    const key = row.dataset.view
    const [, add, pick, remove] = row.children
    const attach = (source) => solid({ [key]: source })
    add.onclick = () => upload(attach)
    pick.onclick = () => assets(attach)
    remove.onclick = () => solid({ [key]: null, top: null })
  }
  $('resetView').onclick = () => edit(origin)
  controls?.addEventListener('end', () => {
    const { eye, target } = view()
    if ([...eye, ...target].some((v, i) => Math.abs(v - [...doc.eye, ...doc.target][i]) > 1e-6))
      edit({})
  })
  $('meshStill').onclick = () => {
    redraw()
    keep(renderer.domElement.toDataURL(), '3D view')
    go('files')
  }
  if (layerId) $('meshLive').textContent = 'Update Realtime layer'
  $('meshLive').onclick = async () => {
    const key = crypto.randomUUID()
    const background = scene.background
    const snapshot = { ...doc, ...view(), ...fields() }
    host.inert = true
    try {
      scene.background = null
      redraw()
      const transparent = renderer.domElement.toDataURL()
      scene.background = background
      redraw()
      await set(linked(key), snapshot, db)
      if (signal.aborted) return
      await place(transparent, key, layerId)
      if (!signal.aborted) go('realtime')
    } catch {
      toast('Could not store this layer. Free some browser storage and retry.')
    } finally {
      host.inert = false
      scene.background = background
      if (!signal.aborted) redraw()
    }
  }
  for (const button of downloads)
    button.onclick = async () => {
      host.inert = true
      const mesh = model.mesh
      const wire = mesh.material.wireframe
      try {
        const format = button.dataset.exportMesh
        mesh.material.wireframe = false
        const file = await exportMesh(mesh, format)
        if (!signal.aborted) save(file, (doc.solid ? 'mesh.' : 'relief.') + format.toLowerCase())
      } catch (e) {
        if (!signal.aborted) toast(e.message)
      } finally {
        mesh.material.wireframe = wire
        host.inert = false
      }
    }
}
