import Drawflow from 'drawflow'
import { get, set, update } from 'idb-keyval'
import { decoratePorts, portIssue, outputType } from './graph-ports.js'
import { portableForm } from './app-schema.js'
import { showText } from './graph-text.js'
import { mediaNodes } from './graph-media.js'
import { resultPlayers, attachMedia, mediaReady } from './graph-files.js'
import './graph-media.css'
import { graphLayout } from './graph-layout.js'
import { runProgress } from './run-progress.js'
import {
  starterGraph,
  modules,
  promptControls,
  readPrompt,
  renderGraph,
  draftGraph,
  portableGraph,
  processNode,
  releaseKey,
  projectsKey,
} from './pipeline.js'
export { order } from './pipeline.js'
import './graph.css'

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
  sendPrompt,
  save: download,
  openTool,
  openVideo,
  storeFiles,
  allFiles,
  params,
}) {
  // Drawflow checks the first class name when choosing between pan and node drag.
  screen.innerHTML = `<div class="graphDesk"><div class="parent-drawflow graphCanvas"></div>
   <div class="graphTools"><b>Add node</b></div>
   <div class="graphActions"><button>−</button><button>Fit</button><button>+</button>
   <input aria-label="Project name" maxlength="65" value="Untitled workflow"><button>Save graph</button><button>Restore</button><button data-prompts hidden>Prompts</button><button>Run graph</button><button>Save as app</button></div>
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
  const players = resultPlayers({
    db,
    save: download,
    openTool,
    openVideo,
    storeFiles,
    allFiles,
    signal,
    toast,
  })
  flow.start()
  flow.zoom_min = 0.28
  const [minus, fit, plus, save, load, prompts, run, release] =
    screen.querySelectorAll('.graphActions button')
  const snapshot = () =>
    nodes().map((n) => ({
      id: +n.id,
      x: n.pos_x,
      y: n.pos_y,
      type: n.name,
      ...(modules[n.name].local || modules[n.name].hosted
        ? readPrompt(node(n.id))
        : { value: node(n.id).querySelector('select,input,textarea')?.value }),
      ...(n.name === 'print' ? { mix: Number(node(n.id).querySelector('[name=mix]').value) } : {}),
      ...(n.name === 'trim'
        ? {
            from: node(n.id).querySelector('[name=from]').valueAsNumber,
            to: node(n.id).querySelector('[name=to]').valueAsNumber,
          }
        : {}),
      ...(n.name === 'wan' ? { seed: node(n.id).querySelector('[name=seed]').valueAsNumber } : {}),
      parents: Object.values(n.inputs).map((p) => p.connections.map((c) => +c.node)),
    }))
  const progress = runProgress($('.graphDesk'), signal, () => execute(true), node)
  let running = false
  async function execute(allowGeneration = false) {
    if (running || signal.aborted) return false
    const controls = [mount, $('.graphTools'), $('.graphActions')]
    let job = signal
    let failed = false
    try {
      const entries = snapshot()
      if (allowGeneration) {
        running = true
        for (const element of controls) element.inert = true
        job = progress.begin(entries)
      } else progress.clear()
      mediaReady(mount)
      const rendered = await renderGraph({
        entries,
        sources,
        cache,
        runner,
        signal: job,
        onStep: allowGeneration ? progress.step : undefined,
        allowGeneration,
        note,
        onUpdate: (id, canvas) => {
          const el = node(id)
          if (typeof canvas === 'string') {
            const output = el.classList.contains('graph-textOut')
            showText(
              el.querySelector('.textSlot'),
              canvas,
              output ? download : undefined,
              sendPrompt,
            )
            flow.updateConnectionNodes('node-' + id)
          } else if (canvas instanceof Blob) {
            const actions =
              el.classList.contains('graph-videoOut') ||
              el.classList.contains('graph-audioOut') ||
              el.classList.contains('graph-relief')
            players.show(id, el.querySelector('.mediaSlot'), canvas, actions)
            flow.updateConnectionNodes('node-' + id)
          } else {
            canvas.style.aspectRatio = canvas.width + '/' + canvas.height
            el.querySelector('canvas').replaceWith(canvas)
            flow.updateConnectionNodes('node-' + id)
          }
          const fresh = el.querySelector('[data-fresh]')
          if (fresh) fresh.disabled = false
        },
      })
      const format =
        typeof rendered[0] === 'string'
          ? rendered[0].length + ' characters'
          : rendered[0] instanceof Blob
            ? rendered[0].type
            : rendered[0].width + ' × ' + rendered[0].height
      note('Rendered ' + entries.length + ' nodes · ' + format)
      layout.draw()
      return true
    } catch (e) {
      failed = true
      note(job.aborted ? 'Stopped. A submitted request may finish on the service.' : e.message)
      return false
    } finally {
      if (allowGeneration) {
        for (const element of controls) element.inert = false
        progress.finish(failed)
        if (!signal.aborted) fit.click()
        running = false
      }
    }
  }
  run.onclick = () => execute(true)
  prompts.onclick = () => {
    const panel = document.createElement('dialog')
    panel.className = 'graphPrompts'
    panel.innerHTML =
      '<h2>Edit prompts</h2><p>Review each model and prompt before running. Applying edits stays in this browser.</p><div></div><div class="row"><button>Cancel</button><button class="primary">Apply edits</button></div>'
    const [cancel, apply] = panel.querySelectorAll('button')
    const changes = []
    for (const entry of snapshot()) {
      const spec = modules[entry.type]
      if (!spec.local && !spec.hosted) continue
      const group = document.createElement('section')
      group.className = 'localPrompt'
      group.innerHTML =
        '<b>#' +
        entry.id +
        ' · ' +
        spec.label +
        (spec.hosted
          ? ' · Paid'
          : entry.type === 'sprite'
            ? ' · Free in browser · 16 × 16 · 36 MB'
            : ' · ComfyUI') +
        '</b>' +
        spec.fields
      promptControls(group, entry)
      panel.querySelector('div').append(group)
      changes.push(() => {
        const el = node(entry.id)
        for (const input of group.querySelectorAll('input,textarea,select')) {
          el.querySelector(input.name ? '[name=' + input.name + ']' : 'textarea').value =
            input.value
        }
      })
    }
    cancel.onclick = () => panel.close()
    apply.onclick = () => {
      changes.forEach((change) => change())
      panel.close()
      execute()
    }
    panel.addEventListener('close', () => panel.remove(), { once: true })
    screen.append(panel)
    panel.showModal()
  }
  function add(entry) {
    const { type, x, y, value } = entry
    const spec = modules[type]
    const id = flow.addNode(
      type,
      spec.inputs,
      outputType(spec) ? 1 : 0,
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
    decoratePorts({ node: el, modules, type, source: +id, nodes, create, wire, screen, note })
    if (spec.local || spec.hosted) {
      prompts.hidden = false
      promptControls(el, { ...entry, id }, cache, () => execute())
    } else if (value != null) el.querySelector('input,select,textarea').value = value
    if (
      ['audio', 'video'].includes(outputType(spec)) ||
      type === 'audioOut' ||
      type === 'videoOut' ||
      type === 'relief'
    ) {
      const slot = document.createElement('div')
      slot.className = 'mediaSlot'
      slot.textContent =
        type === 'relief'
          ? 'Run to export a model'
          : (spec.ports?.[0] === 'audio' && type === 'audioOut') || spec.output === 'audio'
            ? 'Audio preview'
            : 'Video preview'
      for (const event of ['mousedown', 'touchstart'])
        slot.addEventListener(event, (e) => e.stopPropagation(), { signal })
      el.querySelector('canvas').replaceWith(slot)
    }
    if ((outputType(spec) === 'text' && type !== 'text') || type === 'textOut') {
      const slot = document.createElement('div')
      slot.className = 'textSlot'
      slot.textContent = 'Text preview'
      for (const event of ['mousedown', 'touchstart'])
        slot.addEventListener(event, (e) => e.stopPropagation(), { signal })
      el.querySelector('canvas').replaceWith(slot)
    }
    if (type === 'trim') {
      el.querySelector('[name=from]').value = entry.from ?? 0
      el.querySelector('[name=to]').value = entry.to ?? 50
    }
    if (type === 'wan') el.querySelector('[name=seed]').value = entry.seed ?? 1
    if (type === 'print') el.querySelector('[name=mix]').value = entry.mix ?? 82
    for (const field of el.querySelectorAll('textarea,input,select'))
      field.onchange = () => execute()
    if (type === 'recording' || type === 'clip') {
      attachMedia(
        el.querySelector('input'),
        signal,
        (blob) => {
          sources.set(id, blob)
          players.show(id, el.querySelector('.mediaSlot'), blob, false)
          execute()
        },
        note,
      )
    }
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
  let loading = false,
    appForm
  function open(entries, savedLayout, savedForm) {
    progress.clear(true)
    loading = true
    players.clear()
    flow.clear()
    // Drawflow's clear removes cards but keeps both selection and the ID
    // counter. Start from the same field IDs on every restore of this graph.
    flow.node_selected = flow.connection_selected = null
    flow.nodeId = 1
    prompts.hidden = true
    sources.clear()
    cache.clear()
    const ids = new Map(entries.map((n) => [n.id, add(n)]))
    for (const n of entries)
      n.parents.forEach(([pid], i) => {
        // A saved draft can have an input without a wire.
        if (ids.has(pid))
          flow.addConnection(ids.get(pid), ids.get(n.id), 'output_1', 'input_' + (i + 1))
      })
    loading = false
    for (const entry of entries) {
      const local =
        entry.type === 'recording' ? entry.sound : entry.type === 'clip' ? entry.video : undefined
      if (local instanceof Blob) {
        const id = ids.get(entry.id)
        sources.set(id, local)
        players.show(id, node(id).querySelector('.mediaSlot'), local, false)
      }
    }
    layout.restore(savedLayout, ids)
    try {
      appForm = portableForm(snapshot(), savedForm, { ids })
    } catch {
      // The form of a draft waits for its missing output.
      appForm = savedForm
        .filter((field) => ids.has(field.id))
        .map((field) => ({ ...field, id: ids.get(field.id) }))
    }
    fit.click()
    execute()
  }
  function wire(source, target, index) {
    flow.addConnection(source, target, 'output_1', 'input_' + (index + 1))
  }
  function create(type) {
    if (nodes().length >= 24) return note('Up to 24 nodes per graph.')
    const items = nodes()
    const x = 35 + (items.length % 3) * 275
    const y = Math.max(
      40,
      ...items
        .filter((n) => Math.abs(n.pos_x - x) < 252)
        .map((n) => n.pos_y + node(n.id).offsetHeight + 45),
    )
    const id = add({ type, x, y })
    fit.click()
    note('Drag between matching ports or use the arrow on a card to connect a step.')
    return id
  }
  const mediaPicker = document.createElement('dialog')
  mediaPicker.className = 'graphMediaPicker'
  mediaPicker.setAttribute('aria-label', 'Media nodes')
  mediaPicker.innerHTML =
    '<div class="row"><b>Media steps</b><button>Close</button></div><p>Connect matching ports. First use may download 124 MB for Speech or 4.6 MB for Find subject. Set up Wan in Video. Choose Run graph to start.</p><section></section>'
  mediaPicker.querySelector('button').onclick = () => mediaPicker.close()
  screen.append(mediaPicker)
  const mediaButton = document.createElement('button')
  mediaButton.textContent = '+ Media'
  mediaButton.onclick = () => mediaPicker.showModal()
  for (const [type, spec] of Object.entries(modules)) {
    const button = document.createElement('button')
    button.textContent = '+ ' + spec.label
    button.onclick = () => {
      if (mediaPicker.open) mediaPicker.close()
      create(type)
    }
    const container = Object.hasOwn(mediaNodes, type)
      ? mediaPicker.querySelector('section')
      : $('.graphTools')
    container.append(button)
  }
  $('.graphTools').append(mediaButton)
  const layout = graphLayout({ flow, mount, node, tools: $('.graphTools'), fit, note, signal })
  flow.on('nodeRemoved', (id) => {
    players.forget(+id)
    sources.delete(+id)
    cache.delete(+id)
    prompts.hidden = !mount.querySelector(
      '.graph-generate,.graph-redraw,.graph-hosted,.graph-sprite',
    )
  })
  flow.on('connectionCreated', ({ output_id, input_id, output_class, input_class }) => {
    if (loading) return
    const src = flow.getNodeFromId(output_id)
    const dest = flow.getNodeFromId(input_id)
    const issue = portIssue(
      modules,
      src.name,
      dest.name,
      Number(input_class.slice(6)) - 1,
      src.outputs[output_class].connections.length,
    )
    if (issue || dest.inputs[input_class].connections.length > 1) {
      flow.removeSingleConnection(output_id, input_id, output_class, input_class)
      note(issue || 'Each input accepts one wire. Remove the current wire first.')
      return
    }
    execute()
  })
  flow.on('connectionRemoved', () => note('Graph changed · Run to validate'))
  const title = $('[aria-label="Project name"]')
  let projectId = routeData?.id ?? crypto.randomUUID()
  const configure = document.createElement('button')
  configure.textContent = 'App form'
  release.before(configure)
  configure.onclick = async () => {
    try {
      const entries = portableGraph(snapshot())
      const { formBuilder } = await import('./app-builder.js')
      if (signal.aborted) return
      formBuilder({
        screen,
        signal,
        entries,
        form: appForm,
        apply: (form) => {
          appForm = form
          note('Form applied. Save the project or create an app version.')
        },
      })
    } catch (error) {
      note(error.message)
    }
  }
  release.onclick = async () => {
    release.disabled = true
    try {
      const name = title.value.trim() || 'Untitled workflow'
      const entries = portableGraph(snapshot())
      const app = {
        id: crypto.randomUUID(),
        projectId,
        at: Date.now(),
        name,
        entries,
        form: portableForm(entries, appForm),
      }
      const existing = (await get(releaseKey, db)) || []
      const last = existing
        .filter((a) => a.projectId === app.projectId)
        .reduce((v, a) => Math.max(v, a.version), 0)
      // Keep version numbers monotonic after removal, including across tabs.
      await update(
        'workflow-revision-' + app.projectId,
        (version) => {
          app.version = Math.max(last, version || 0) + 1
          return app.version
        },
        db,
      )
      await update(releaseKey, (apps = []) => [app, ...apps], db)
      toast('Saved a local app without the input images.')
      if (!signal.aborted) go('apps')
    } catch (e) {
      note(e.message)
    } finally {
      release.disabled = false
    }
  }
  save.onclick = async () => {
    try {
      mediaReady(mount)
      const graph = snapshot()
      let entries,
        form,
        issue = ''
      try {
        entries = portableGraph(graph)
        form = portableForm(entries, appForm)
      } catch (error) {
        issue = error.message
        entries = draftGraph(graph)
        form = appForm
      }
      for (const n of entries)
        if (n.type === 'input') n.image = processNode(n, [], sources.get(n.id)).toDataURL()
        else if (n.type === 'recording' && sources.get(n.id)) n.sound = sources.get(n.id)
        else if (n.type === 'clip' && sources.get(n.id)) n.video = sources.get(n.id)
      const name = title.value.trim() || 'Untitled workflow'
      const project = {
        name,
        id: projectId,
        entries,
        form,
        draft: issue ? true : undefined,
        layout: layout.save(),
        at: Date.now(),
      }
      await update(
        projectsKey,
        (rows = []) => [project, ...rows.filter((p) => p.id !== projectId)],
        db,
      )
      await set('graph-v1', project, db)
      toast(issue ? 'Draft saved. To run it: ' + issue : 'Graph saved in this browser.')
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
      open(entries, record.layout, record.form)
      const inputs = entries.filter((n) => n.type === 'input')
      for (const [i, id] of [...sources.keys()]
        .filter((id) => node(id).classList.contains('graph-input'))
        .entries()) {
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
    layout.draw()
    const labels = [...mount.querySelectorAll('.graphFrame')]
    const x = Math.min(
      0,
      ...labels.map((el) => el.offsetLeft - 10),
      ...items.map((n) => n.pos_x - 28),
    )
    const y = Math.min(
      0,
      ...labels.map((el) => el.offsetTop - 10),
      ...items.map((n) => n.pos_y - 28),
    )
    const w =
      Math.max(
        300,
        ...labels.map((el) => el.offsetLeft + el.offsetWidth + 10),
        ...items.map((n) => n.pos_x + 244),
      ) - x
    const h =
      Math.max(
        300,
        ...labels.map((el) => el.offsetTop + el.offsetHeight + 10),
        ...items.map((n) => n.pos_y + node(n.id).offsetHeight + 15),
      ) - y
    const top = $('.graphTools').offsetHeight + 28
    const modes = $('.graphModes')
    const side =
      getComputedStyle(modes).position === 'absolute'
        ? modes.getBoundingClientRect().right - mount.getBoundingClientRect().left + 8
        : 0
    const bottom = $('.graphActions').offsetHeight + 70 + ($('.runProgress').hidden ? 0 : 55)
    flow.zoom = flow.zoom_last_value = Math.max(
      0.28,
      Math.min(1, (mount.clientWidth - side) / w, (mount.clientHeight - top - bottom) / h),
    )
    flow.canvas_x = (mount.clientWidth + side - w * flow.zoom) / 2 - x * flow.zoom
    flow.canvas_y = top - y * flow.zoom
    flow.precanvas.style.transform =
      'translate(' + flow.canvas_x + 'px,' + flow.canvas_y + 'px) scale(' + flow.zoom + ')'
    for (const n of items) flow.updateConnectionNodes('node-' + n.id)
  }
  load.onclick = () => restore()
  if (routeData) await restore(routeData)
  else if (params.get('blank') === '1')
    note('Start with an image input or a generator. Connect steps by dragging between ports.')
  else open(starterGraph)
  if (signal.aborted) return
  const observer = new ResizeObserver(() => {
    $('.runProgress').style.bottom = $('.graphActions').offsetHeight + 70 + 'px'
    fit.click()
  })
  observer.observe(mount)
  observer.observe($('.graphActions'))
  signal.addEventListener('abort', () => observer.disconnect(), { once: true })
}
