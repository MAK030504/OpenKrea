import { get, update } from 'idb-keyval'
import { runProgress } from './run-progress.js'
import {
  renderGraph,
  modules,
  promptControls,
  readPrompt,
  isGenerator,
  needsComfy,
  portableGraph,
  projectsKey,
  releaseKey,
} from './pipeline.js'
import iconPreview from '../../docs/runs/workflow/output.png?url'
import { photos } from '../photos.js'
import { render } from '../art.js'

const templates = [
  ['Cool blue print', 'print', 'Cyanotype', 12],
  ['Vintage grain', 'print', 'Riso', 5],
  ['Soft focus', 'blur', '9', 7],
  ['Sunlit color', 'saturation', '146', 14],
  ['Studio negative', 'invert', undefined, 1],
].map(([name, type, value, photo]) => ({
  name,
  photo,
  entries: [
    { id: 1, type: 'input', x: 35, y: 150, parents: [] },
    { id: 2, type, value, x: 310, y: 150, parents: [[1]] },
    { id: 3, type: 'output', x: 585, y: 150, parents: [[2]] },
  ],
}))

templates.unshift(
  {
    name: 'Local prompt study',
    photo: 2,
    entries: [
      {
        id: 1,
        type: 'generate',
        x: 35,
        y: 45,
        parents: [],
        value: 'Studio still life of a cobalt glass vase with wildflowers, soft evening light',
        seed: 31,
      },
      { id: 2, type: 'print', x: 310, y: 100, parents: [[1]], value: 'Cyanotype' },
      { id: 3, type: 'output', x: 585, y: 100, parents: [[2]] },
    ],
  },
  {
    name: 'Sketch variations',
    photo: 4,
    entries: [
      { id: 1, type: 'input', x: 35, y: 100, parents: [] },
      {
        id: 2,
        type: 'redraw',
        x: 310,
        y: 45,
        parents: [[1]],
        value: 'A soft watercolor sketch with fine ink linework on paper',
        seed: 12,
        strength: 55,
      },
      { id: 3, type: 'output', x: 585, y: 100, parents: [[2]] },
    ],
  },
)

templates.push(
  {
    name: 'Pocket icons',
    preview: iconPreview,
    entries: [
      {
        id: 1,
        type: 'sprite',
        x: 35,
        y: 45,
        parents: [],
        seed: 7,
        value: 'A red apple with a green leaf',
      },
      { id: 2, type: 'saturation', x: 310, y: 100, parents: [[1]], value: '135' },
      { id: 3, type: 'output', x: 585, y: 100, parents: [[2]] },
    ],
  },
  {
    name: 'Botanical variations',
    photo: 9,
    entries: [
      {
        id: 1,
        type: 'generate',
        x: 35,
        y: 45,
        parents: [],
        seed: 72,
        value: 'A tiny blue wildflower in a terracotta pot on a sunlit studio table',
      },
      { id: 2, type: 'tone', x: 310, y: 100, parents: [[1]], value: '112' },
      {
        id: 3,
        type: 'redraw',
        x: 585,
        y: 45,
        parents: [[2]],
        seed: 82,
        strength: 62,
        value: 'An ink and watercolor botanical illustration on off-white textured paper',
      },
      { id: 4, type: 'output', x: 860, y: 100, parents: [[3]] },
    ],
  },
  {
    name: 'Hosted print',
    photo: 12,
    entries: [
      {
        id: 1,
        type: 'hosted',
        provider: 'fal',
        value: 'Sunlit lemon branches in a ceramic vase on a linen tablecloth',
        x: 35,
        y: 50,
        parents: [],
      },
      { id: 2, type: 'print', value: 'Riso', x: 310, y: 100, parents: [[1]] },
      { id: 3, type: 'output', x: 585, y: 100, parents: [[2]] },
    ],
  },
  {
    name: 'Provider comparison',
    photo: 7,
    entries: ['replicate', 'imagineart'].flatMap((provider, i) => [
      {
        id: 1 + i * 2,
        type: 'hosted',
        provider,
        value: 'A mountain observatory under a dark sky full of stars',
        x: 45,
        y: 35 + i * 485,
        parents: [],
      },
      { id: 2 + i * 2, type: 'output', x: 365, y: 100 + i * 485, parents: [[1 + i * 2]] },
    ]),
  },
)
// Examples open the actual pictured source, independent of the user's canvas.
async function loadExample(row, preview, signal) {
  const photo = new Image()
  photo.src = photos[row.photo]
  await photo.decode()
  if (signal.aborted || !preview.isConnected) return
  const side = Math.min(photo.naturalWidth, photo.naturalHeight)
  const crop = document.createElement('canvas')
  crop.width = crop.height = 1024
  crop
    .getContext('2d')
    .drawImage(
      photo,
      (photo.naturalWidth - side) / 2,
      (photo.naturalHeight - side) / 2,
      side,
      side,
      0,
      0,
      1024,
      1024,
    )
  const output = document.createElement('canvas')
  output.width = output.height = 240
  render(crop, output, row.entries[1].value, 0.82)
  preview.src = output.toDataURL()
  return {
    ...row,
    entries: row.entries.map((entry) =>
      entry.type === 'input' ? { ...entry, image: crop.toDataURL() } : entry,
    ),
  }
}

export async function projectTabs(ctx, host) {
  const { db, signal, openTool, go, params } = ctx
  const names = ['Projects', 'Apps', 'Examples', 'Templates']
  const selected = names.find((name) => name.toLowerCase() === params.get('tab')) || 'Projects'
  host.innerHTML = `<div class="nodeTabs" role="group" aria-label="Workflow library"></div>
    <div class="nodeSearch">
      <input type="search" aria-label="Search ${selected.toLowerCase()}" placeholder="Search ${selected.toLowerCase()}">
      <div role="status"></div>
    </div>
    <div class="nodeTiles"></div>`
  const tabs = host.querySelector('.nodeTabs')
  const search = host.querySelector('input')
  const status = host.querySelector('[role=status]')
  const grid = host.querySelector('.nodeTiles')
  for (const name of names) {
    const tab = document.createElement('button')
    tab.textContent = name
    tab.setAttribute('aria-pressed', name === selected)
    tab.onclick = () => go('nodes?tab=' + name.toLowerCase())
    tabs.append(tab)
  }
  const projects = selected === 'Projects'
  const apps = selected === 'Apps'
  const rows =
    projects || apps
      ? (await get(projects ? projectsKey : releaseKey, db)) || []
      : selected === 'Examples'
        ? templates.slice(2, 4)
        : templates
  if (signal.aborted || !host.isConnected) return
  function display() {
    const term = search.value.trim().toLowerCase()
    grid.replaceChildren()
    const filtered = rows.filter((row) => row.name.toLowerCase().includes(term))
    status.textContent =
      filtered.length === 0 && term
        ? 'No matches'
        : rows.length
          ? filtered.length + ' of ' + rows.length
          : projects
            ? 'No saved projects yet'
            : 'Save a graph as an app to reuse it'
    function action(label, route, id) {
      const tile = document.createElement('button')
      tile.className = 'newWorkflowTile'
      tile.textContent = label
      if (id) tile.id = id
      tile.onclick = () => go(route)
      grid.append(tile)
    }
    if (!term && projects) {
      action('+ New graph', 'graph', 'freeform')
      action('Quick filters', 'nodes?tab=filters', 'quickFilters')
    }
    if (apps) action('Open app library →', 'apps')
    for (const row of filtered) {
      const el = document.createElement('button')
      el.innerHTML = '<img alt=""><b></b><small></small>'
      el.querySelector('img').src =
        row.entries.find((e) => e.image)?.image || row.preview || photos[row.photo ?? 5]
      el.querySelector('b').textContent = row.name
      el.querySelector('small').textContent =
        row.entries.length +
        ' nodes' +
        (row.version ? ' · v' + row.version : '') +
        (row.entries.some(needsComfy) ? ' · ComfyUI' : '') +
        (row.entries.some((n) => n.type === 'sprite') ? ' · Free pixel art · 36 MB' : '') +
        (row.entries.some((n) => modules[n.type].hosted) ? ' · Paid images' : '')
      el.onclick = () => (apps ? openTool('apps', row) : openTool('graph', row))
      grid.append(el)
      if (selected === 'Examples') {
        el.disabled = true
        loadExample(row, el.querySelector('img'), signal)
          .then((example) => {
            if (!example) return
            el.onclick = () => openTool('graph', example)
            el.disabled = false
          })
          .catch(() => {
            el.querySelector('small').textContent = 'Example unavailable'
          })
      }
    }
  }
  search.oninput = display
  display()
  if (params.has('tab') && matchMedia('(max-width:800px)').matches)
    tabs.scrollIntoView({ block: 'start' })
}

export async function apps(ctx) {
  const {
    db,
    screen,
    openTool,
    runner,
    openAsset,
    routeData,
    save,
    assets,
    upload,
    keep,
    signal,
    toast,
  } = ctx
  screen.innerHTML = `<div class="library appLibrary"><h1>Apps</h1><p>Run a saved workflow with your own pictures. App versions keep their settings when you edit the graph.</p><div class="row"><select aria-label="App version"></select><button data-edit>Edit a copy</button><button data-export>Export app</button><button data-import>Import app</button><button data-delete>Delete</button><input hidden type="file" accept=".json"></div><div class="appRun"></div></div>`
  const $ = (s) => screen.querySelector(s),
    picker = $('select'),
    panel = $('.appRun')
  let current
  const populate = async (id) => {
    const rows = (await get(releaseKey, db)) || []
    if (signal.aborted) return
    picker.replaceChildren()
    for (const row of rows) picker.add(new Option(row.name + ' · v' + row.version, row.id))
    for (const btn of [$('[data-edit]'), $('[data-export]'), $('[data-delete]')])
      btn.disabled = !rows.length
    if (!rows.length) {
      panel.innerHTML =
        '<div><h2>Create your first app</h2><p>Build a graph and choose Save as app. Only the nodes and settings are packaged.</p><a href="#graph" class="primary">Open graph editor →</a></div>'
      return
    }
    if (id && rows.some((r) => r.id === id)) picker.value = id
    picker.onchange = () => {
      current = rows.find((r) => r.id === picker.value)
      run(current)
    }
    picker.onchange()
  }
  $('[data-edit]').onclick = () =>
    openTool('graph', { name: current.name + ' copy', entries: current.entries })
  $('[data-export]').onclick = () =>
    save(
      new Blob(
        [
          JSON.stringify({
            format: 'openkrea-app/1',
            name: current.name,
            entries: portableGraph(current.entries),
          }),
        ],
        { type: 'application/json' },
      ),
      'openkrea-app.json',
    )
  $('[data-delete]').onclick = async () => {
    if (!confirm('Delete this local app version?')) return
    const id = current.id
    await update(releaseKey, (rows) => rows.filter((r) => r.id !== id), db)
    populate()
  }
  $('[data-import]').onclick = () => $('[type=file]').click()
  $('[type=file]').onchange = async (e) => {
    const file = e.target.files[0]
    e.target.value = ''
    if (!file) return
    try {
      if (file.size > 64000) throw Error('App file too large.')
      const app = JSON.parse(await file.text())
      if (app.format !== 'openkrea-app/1' || typeof app.name !== 'string')
        throw Error('Use an OpenKrea app file.')
      const item = {
        id: crypto.randomUUID(),
        name: app.name.slice(0, 65),
        version: 1,
        entries: portableGraph(app.entries),
        at: Date.now(),
      }
      await update(releaseKey, (rows = []) => [item, ...rows], db)
      populate(item.id)
    } catch (e) {
      toast(e.message)
    }
  }
  function run(row) {
    panel.innerHTML =
      '<div class="appInputs"><h2>Inputs</h2><button class="primary" data-run>Run app</button></div><div class="appOutput"><p>Choose your inputs to render locally.</p></div>'
    const cache = new Map(),
      inputs = new Map(),
      button = $('[data-run]'),
      result = $('.appOutput')
    const progress = runProgress(panel, signal, () => button.click())
    panel.prepend(panel.querySelector('.runProgress'))
    for (const [index, n] of row.entries.filter((n) => n.type === 'input').entries()) {
      const group = document.createElement('div')
      group.innerHTML =
        '<b>Image ' +
        (index + 1) +
        '</b><img hidden alt="Selected image"><div class="row"><button>Select asset</button><button>Upload</button></div>'
      const img = group.querySelector('img')
      const select = async (src) => {
        const selected = new Image()
        selected.src = src
        await selected.decode()
        if (signal.aborted || !group.isConnected) return
        img.src = src
        img.hidden = false
        inputs.set(n.id, selected)
      }
      const [pick, add] = group.querySelectorAll('button')
      pick.onclick = () => assets(select)
      add.onclick = () => upload(select)
      button.before(group)
    }
    const fields = new Map()
    for (const n of row.entries.filter(isGenerator)) {
      const group = document.createElement('div')
      group.className = 'localPrompt'
      group.innerHTML =
        '<b>#' +
        n.id +
        ' · ' +
        modules[n.type].label +
        (modules[n.type].hosted
          ? ' · Paid'
          : n.type === 'sprite'
            ? ' · Browser · 16 × 16 · 36 MB'
            : ' · local ComfyUI') +
        '</b>' +
        modules[n.type].fields
      promptControls(
        group,
        n,
        cache,
        () => (result.textContent = 'Run app to review a new paid request.'),
      )
      button.before(group)
      fields.set(n.id, group)
    }
    const paid = row.entries.filter((n) => modules[n.type].hosted).length
    result.setAttribute('aria-live', 'polite')
    if (paid) {
      const warning = document.createElement('p')
      warning.className = 'providerWarning'
      warning.textContent =
        paid +
        ' hosted image ' +
        (paid === 1 ? 'node' : 'nodes') +
        '. Each new image needs paid confirmation. Only the displayed prompt goes to each provider. Unchanged requests reuse this session’s results.'
      button.before(warning)
      result.textContent =
        'Review your prompts, then run the app. Edits do not change the saved version.'
    } else if (row.entries.some((n) => n.type === 'sprite') && !row.entries.some(needsComfy)) {
      result.textContent =
        'Run app makes a small pixel image in this browser. The first run may download 36 MB. Use up to 12 English words.'
    } else if (fields.size)
      result.textContent =
        'Run app sends the displayed prompts and connected images to local ComfyUI. Edits apply to this run only.'
    button.onclick = async () => {
      const note = (message) => (result.textContent = message)
      const controls = [$('.appLibrary > .row'), $('.appInputs'), result]
      const job = progress.begin(row.entries)
      for (const element of controls) element.inert = true
      let failed = false
      try {
        const entries = row.entries.map((n) =>
          fields.has(n.id) ? { ...n, ...readPrompt(fields.get(n.id)) } : n,
        )
        const canvases = await renderGraph({
          entries,
          sources: inputs,
          cache,
          onUpdate: (id) => {
            const fresh = fields.get(id)?.querySelector('[data-fresh]')
            if (fresh) fresh.disabled = false
          },
          runner,
          signal: job,
          onStep: progress.step,
          allowGeneration: true,
          note,
        })
        if (signal.aborted) return
        result.replaceChildren()
        for (const canvas of canvases) {
          const actions = document.createElement('div')
          actions.className = 'row'
          actions.innerHTML =
            '<button>Save to Files</button><button>Enhance</button><button>Use in Image</button>'
          const [store, enhance, image] = actions.children
          store.onclick = () => {
            keep(canvas.toDataURL(), row.name + ' · v' + row.version)
            toast('Saved in Files.')
          }
          enhance.onclick = () => openAsset('enhancer', canvas.toDataURL())
          image.onclick = () => openAsset('image', canvas.toDataURL())
          result.append(canvas, actions)
        }
      } catch (e) {
        failed = true
        note(job.aborted ? 'Stopped. A submitted request may finish on the service.' : e.message)
      } finally {
        progress.finish(failed)
        for (const element of controls) element.inert = false
      }
    }
  }
  await populate(routeData?.id)
}
