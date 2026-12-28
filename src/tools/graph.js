import Drawflow from 'drawflow'
import { get, set, update } from 'idb-keyval'
import {
  modules,
  localFields,
  readLocal,
  renderGraph,
  portableGraph,
  processNode,
  releaseKey,
  projectsKey,
} from './pipeline.js'
export { order } from './pipeline.js'
import './graph.css'

const initial = [
  { type: 'input', id: 1, x: 35, y: 150, parents: [] },
  { type: 'print', id: 2, x: 310, y: 150, parents: [[1]], value: 'Cyanotype' },
  { type: 'output', id: 3, x: 585, y: 150, parents: [[2]] },
]
export async function graph({
  screen,
  runner,
  flatten,
  keep,
  assets,
  db,
  toast,
  signal,
  go,
  routeData,
}) {
  screen.innerHTML = `<div class="graphDesk"><div class="graphCanvas"></div>
   <div class="graphTools"><b>Add node</b></div>
   <div class="graphActions"><button>−</button><button>Fit</button><button>+</button>
   <input aria-label="Project name" maxlength="65" value="Untitled workflow"><button>Save graph</button><button>Restore</button><button>Run graph</button><button>Save as app</button></div>
   <div role="status"></div></div>`
  const $ = (s) => screen.querySelector(s),
    mount = $('.graphCanvas'),
    flow = new Drawflow(mount)
  const note = (message) => {
    if (!signal.aborted) $('[role=status]').textContent = message
  }
  const node = (id) => $('#node-' + id)
  const nodes = () => Object.values(flow.export().drawflow.Home.data)
  const sources = new Map(),
    cache = new Map()
  flow.start()
  flow.zoom_min = 0.28
  const [minus, fit, plus, save, load, run, release] =
    screen.querySelectorAll('.graphActions button')
  const snapshot = () =>
    nodes().map((n) => ({
      id: +n.id,
      x: n.pos_x,
      y: n.pos_y,
      type: n.name,
      ...(modules[n.name].local
        ? readLocal(node(n.id))
        : { value: node(n.id).querySelector('select,input')?.value }),
      parents: Object.values(n.inputs).map((p) => p.connections.map((c) => +c.node)),
    }))
  let running = false
  async function execute(allowGPU = false) {
    if (running || signal.aborted) return false
    const desk = $('.graphDesk')
    if (allowGPU) desk.inert = running = true
    try {
      const entries = snapshot()
      await renderGraph({
        entries,
        sources,
        cache,
        runner,
        signal,
        allowGPU,
        note,
        onUpdate: (id, canvas) => node(id).querySelector('canvas').replaceWith(canvas),
      })
      note('Rendered ' + entries.length + ' nodes · 1024 × 1024')
      return true
    } catch (e) {
      note(e.message)
      return false
    } finally {
      if (allowGPU) desk.inert = running = false
    }
  }
  run.onclick = () => execute(true)
  function add(entry) {
    const { type, x, y, value } = entry
    const spec = modules[type]
    const id = flow.addNode(
      type,
      spec.inputs,
      type === 'output' ? 0 : 1,
      x,
      y,
      'graph-' + type,
      {},
      '<div class="graphLabel">' +
        spec.label +
        '<button aria-label="Remove node">×</button></div><canvas></canvas>' +
        spec.fields,
    )
    const el = node(id)
    el.querySelector('.graphLabel button').onclick = () => flow.removeNodeId('node-' + id)
    if (spec.local) localFields(el, entry)
    else if (value != null) el.querySelector('input,select').value = value
    for (const field of el.querySelectorAll('textarea,input,select'))
      field.onchange = () => execute()
    if (type === 'input') {
      sources.set(id, flatten())
      el.querySelector('.graph-input .drawflow_content_node > button').onclick = () =>
        assets(async (src) => {
          const image = new Image()
          image.src = src
          await image.decode()
          if (signal.aborted || !el.isConnected) return
          sources.set(id, image)
          execute()
        })
    }
    if (type === 'output')
      el.querySelector('.drawflow_content_node > button').onclick = async () => {
        if (!(await execute()) || signal.aborted) return
        keep(cache.get(id).canvas.toDataURL(), 'Graph output')
        go('files')
      }
    return id
  }
  let loading = false
  function open(entries) {
    loading = true
    flow.clear()
    sources.clear()
    cache.clear()
    const ids = new Map(entries.map((n) => [n.id, add(n)]))
    for (const n of entries)
      n.parents.forEach(([pid], i) =>
        flow.addConnection(ids.get(pid), ids.get(n.id), 'output_1', 'input_' + (i + 1)),
      )
    loading = false
    fit.click()
    execute()
  }
  for (const [type, spec] of Object.entries(modules)) {
    const button = document.createElement('button')
    button.textContent = '+ ' + spec.label
    button.onclick = () => {
      if (nodes().length >= 24) return note('Up to 24 nodes per graph.')
      // Keep the new card clear of existing ports and bring the row into view.
      const items = nodes()
      const x = 35 + (items.length % 3) * 275
      const y = Math.max(
        40,
        ...items
          .filter((n) => Math.abs(n.pos_x - x) < 252)
          .map((n) => n.pos_y + node(n.id).offsetHeight + 45),
      )
      add({ type, x, y })
      fit.click()
      note(
        'Drag a wire from a right port to a left port. Select a wire and press Delete to remove it.',
      )
    }
    $('.graphTools').append(button)
  }
  flow.on('nodeRemoved', (id) => {
    sources.delete(+id)
    cache.delete(+id)
  })
  flow.on('connectionCreated', () => {
    if (!loading) execute()
  })
  flow.on('connectionRemoved', () => note('Graph changed · Run to validate'))
  const title = $('[aria-label="Project name"]')
  let projectId = routeData?.id ?? crypto.randomUUID()
  release.onclick = async () => {
    try {
      const name = title.value.trim() || 'Untitled workflow'
      const entries = portableGraph(snapshot())
      const app = { id: crypto.randomUUID(), projectId, at: Date.now(), name, entries }
      await update(
        releaseKey,
        (apps = []) => [
          {
            ...app,
            version:
              apps
                .filter((a) => a.projectId === projectId)
                .reduce((v, a) => Math.max(v, a.version), 0) + 1,
          },
          ...apps,
        ],
        db,
      )
      toast('Saved a local app without the input images.')
      if (!signal.aborted) go('apps')
    } catch (e) {
      note(e.message)
    }
  }
  save.onclick = async () => {
    try {
      const entries = portableGraph(snapshot())
      for (const n of entries)
        if (n.type === 'input') n.image = processNode(n, [], sources.get(n.id)).toDataURL()
      const name = title.value.trim() || 'Untitled workflow'
      const project = { name, id: projectId, entries, at: Date.now() }
      await update(
        projectsKey,
        (rows = []) => [project, ...rows.filter((p) => p.id !== projectId)],
        db,
      )
      await set('graph-v1', project, db)
      toast('Graph saved in this browser.')
    } catch (e) {
      note(e.message)
    }
  }
  async function restore(saved) {
    try {
      const record = saved || (await get('graph-v1', db))
      const entries = Array.isArray(record) ? record : record?.entries
      if (signal.aborted) return
      if (!entries) return note('Save a graph first.')
      projectId = record.id || crypto.randomUUID()
      title.value = record.name || 'Untitled workflow'
      open(entries)
      const inputs = entries.filter((n) => n.type === 'input')
      for (const [i, id] of [...sources.keys()].entries()) {
        if (!inputs[i].image) continue
        const image = new Image()
        image.src = inputs[i].image
        await image.decode()
        if (signal.aborted) return
        sources.set(id, image)
      }
      execute()
    } catch (e) {
      note(e.message)
    }
  }
  minus.onclick = () => flow.zoom_out()
  plus.onclick = () => flow.zoom_in()
  fit.onclick = () => {
    const items = nodes()
    const x = Math.min(0, ...items.map((n) => n.pos_x - 28))
    const y = Math.min(0, ...items.map((n) => n.pos_y - 28))
    const w = Math.max(300, ...items.map((n) => n.pos_x + 244)) - x
    const h = Math.max(300, ...items.map((n) => n.pos_y + node(n.id).offsetHeight + 15)) - y
    const top = $('.graphTools').offsetHeight + 28
    const bottom = $('.graphActions').offsetHeight + 70
    flow.zoom = flow.zoom_last_value = Math.max(
      0.28,
      Math.min(1, mount.clientWidth / w, (mount.clientHeight - top - bottom) / h),
    )
    flow.canvas_x = (mount.clientWidth - w * flow.zoom) / 2 - x * flow.zoom
    flow.canvas_y = top - y * flow.zoom
    flow.precanvas.style.transform =
      'translate(' + flow.canvas_x + 'px,' + flow.canvas_y + 'px) scale(' + flow.zoom + ')'
    for (const n of items) flow.updateConnectionNodes('node-' + n.id)
  }
  load.onclick = () => restore()
  if (routeData) await restore(routeData)
  else open(initial)
  if (signal.aborted) return
  const observer = new ResizeObserver(() => fit.click())
  observer.observe(mount)
  signal.addEventListener('abort', () => observer.disconnect(), { once: true })
}
