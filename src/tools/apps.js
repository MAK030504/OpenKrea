import { get, update } from 'idb-keyval'
import {
  renderGraph,
  modules,
  localFields,
  readLocal,
  portableGraph,
  projectsKey,
  releaseKey,
} from './pipeline.js'
import { photos } from '../photos.js'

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

export async function projectTabs(ctx, host) {
  const { db, signal, openTool, go, toast } = ctx
  const [projects = [], apps = []] = await Promise.all([get(projectsKey, db), get(releaseKey, db)])
  if (signal.aborted || !host.isConnected) return
  host.innerHTML =
    '<div class="nodeTabs"><button>Projects</button><button>Apps</button><button>Examples</button><button>Templates</button></div><div class="nodeTiles"></div>'
  const tabs = host.querySelectorAll('button'),
    grid = host.lastElementChild
  function display(i) {
    tabs.forEach((b, k) => b.setAttribute('aria-pressed', k === i))
    grid.replaceChildren()
    const rows = [projects, apps, templates.slice(2, 4), templates][i]
    if (!rows.length)
      grid.textContent = i
        ? 'Save a graph as an app to reuse it with new inputs.'
        : 'Your saved freeform graphs will appear here.'
    for (const row of rows) {
      const el = document.createElement('button')
      el.innerHTML = '<img alt=""><b></b><small></small>'
      el.querySelector('img').src =
        row.entries.find((e) => e.image)?.image || photos[row.photo ?? 5]
      el.querySelector('b').textContent = row.name
      el.querySelector('small').textContent =
        row.entries.length +
        ' nodes' +
        (row.version ? ' · v' + row.version : '') +
        (row.entries.some((n) => modules[n.type].local) ? ' · ComfyUI' : '')
      el.onclick = () => (i === 1 ? openTool('apps', row) : openTool('graph', row))
      grid.append(el)
    }
    if (i === 0 || i === 1) {
      const add = document.createElement('button')
      add.textContent = i ? 'Open app library →' : '+ New graph'
      add.onclick = () => go(i ? 'apps' : 'graph')
      grid.append(add)
    }
  }
  tabs.forEach((b, i) => (b.onclick = () => display(i)))
  display(0)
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
    const inputs = new Map(),
      button = $('[data-run]'),
      result = $('.appOutput')
    for (const [index, n] of row.entries.filter((n) => n.type === 'input').entries()) {
      const group = document.createElement('div')
      group.innerHTML =
        '<b>Image ' +
        (index + 1) +
        '</b><img hidden alt="Selected image"><div class="row"><button>Select asset</button><button>Upload</button></div>'
      const img = group.querySelector('img')
      const select = async (src) => {
        img.src = src
        await img.decode()
        img.hidden = false
        inputs.set(n.id, img)
      }
      const [pick, add] = group.querySelectorAll('button')
      pick.onclick = () => assets(select)
      add.onclick = () => upload(select)
      button.before(group)
    }
    const fields = new Map()
    for (const n of row.entries.filter((n) => modules[n.type].local)) {
      const group = document.createElement('div')
      group.className = 'localPrompt'
      group.innerHTML =
        '<b>' + modules[n.type].label + ' · local ComfyUI</b>' + modules[n.type].fields
      localFields(group, n)
      button.before(group)
      fields.set(n.id, group)
    }
    if (fields.size)
      result.textContent =
        'Run app sends the displayed prompts and connected images to local ComfyUI. Edits apply to this run only.'
    button.onclick = async () => {
      const note = (message) => (result.textContent = message)
      const library = panel.closest('.appLibrary')
      library.inert = true
      try {
        const entries = row.entries.map((n) =>
          fields.has(n.id) ? { ...n, ...readLocal(fields.get(n.id)) } : n,
        )
        const canvases = await renderGraph({
          entries,
          sources: inputs,
          runner,
          signal,
          allowGPU: true,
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
        note(e.message)
      } finally {
        library.inert = false
      }
    }
  }
  await populate(routeData?.id)
}
