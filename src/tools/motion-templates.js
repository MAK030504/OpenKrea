import { get, update } from 'idb-keyval'
import { photos } from '../photos.js'
import { openMotion } from './motion-canvas.js'
import {
  createMotion,
  curves,
  motionFormat,
  parseMotion,
  properties,
  recipes,
} from './motion-engine.js'
import { loadImage } from './references.js'
import './motion-templates.css'

const key = 'motion-templates-v1'
export const templateFormat = 'openkrea-motion-template/1'
export const libraryFormat = 'openkrea-motion-library/1'
const limit = 40
function portable(project) {
  const clean = parseMotion(project)
  delete clean.audio
  delete clean.extraAudio
  for (const item of clean.layers) {
    delete item.src
    if (item.type !== 'Text') item.text = ''
  }
  return { format: templateFormat, project: clean }
}

export function parseTemplate(entry, source) {
  const p = entry?.project
  if (
    entry?.format !== templateFormat ||
    p?.format !== motionFormat ||
    !Array.isArray(p.layers) ||
    p.layers.length > 8 ||
    p.audio !== undefined ||
    p.extraAudio !== undefined ||
    p.layers.some((layer) => layer?.src !== undefined)
  )
    throw Error('Use an OpenKrea template without photos or audio.')
  const pictures = source?.layers.filter((l) => l.type === 'Photo') || []
  let i = 0
  const layers = p.layers.map((l) =>
    l?.type !== 'Photo' ? l : { ...l, src: pictures[i++]?.src || photos[5] },
  )
  return parseMotion({ ...p, layers })
}

function instructions(data, request) {
  return {
    ...portable(data),
    request: request.trim(),
    guide: {
      result:
        'Return just an editable template as JSON, preserving format and project. Replace only the requested text and animation settings. Do not include files, URLs or code.',
      canvas:
        'Choose 16:9, 9:16 or 1:1. Use 1 to 12 whole seconds, an edge of 360, 720 or 1080 and six-digit hex colors including #.',
      layers:
        'Use one to eight layers. Photo layers are placeholders. Text is up to 80 characters. Other shapes are Circle and Bar.',
      timeline:
        'One to 24 keys per layer. Sort by t, unique integers from 0 to 1000 representing a fraction of the total time.',
      properties,
      easing: Object.keys(curves),
    },
  }
}

async function list(db) {
  return (await get(key, db)) || []
}

function file(save, object, name) {
  const safe =
    name
      .replace(/[^\w -]/g, '')
      .trim()
      .slice(0, 54) || 'Motion'
  save(new Blob([JSON.stringify(object, null, 2)], { type: 'application/json' }), safe + '.json')
}

export function templateLibrary({ screen, db, save, signal, current, install, stop, task, note }) {
  const modal = document.createElement('dialog')
  modal.className = 'templateLibrary'
  modal.setAttribute('aria-label', 'Motion template library')
  modal.innerHTML = `<div class="row"><h2>Template library</h2><span class="space"></span><button data-dismiss aria-label="Close library">×</button></div>
  <p>A template includes layer text, timing, colors and movement. Photo slots use examples. Photos and audio stay out of the template file.</p>
  <div class="row"><button data-add-template class="primary">Save as template</button>
  <button data-share>Export library</button><button data-read-template>Import templates</button></div>
  <input type="file" data-template-file accept=".json" hidden>
  <input class="motionQuery" aria-label="Search templates" type="search" placeholder="Search saved templates">
  <div data-local-templates></div>
  <details><summary>Edit with another assistant</summary>
   <p>Describe a change and download the handoff. Give that file to your chosen assistant. Review its reply and import the returned JSON here. Your request and visible titles are included. No automatic connection is made.</p>
   <textarea aria-label="Animation changes" maxlength="1000" rows="3" placeholder="Give the headline a gentle bounce."></textarea>
   <div class="row"><button data-save-request>Download handoff</button><button data-return>Review edited file</button></div>
   <input type="file" data-return-file accept=".json" hidden>
  </details>
  <section data-review-template hidden><p></p><div class="row"><button data-use-template>Apply edits</button><button data-discard>Discard</button></div></section>
  <small aria-live="polite"></small>`
  screen.querySelector('.motionStudio').append(modal)
  const $ = (s) => modal.querySelector(s)
  const tell = (text) => ($('small').textContent = text)
  const review = $('[data-review-template]')
  function action(fn) {
    return async () => {
      try {
        await fn()
      } catch (e) {
        tell(e instanceof SyntaxError ? 'Choose a valid JSON file.' : e.message)
      }
    }
  }
  async function draw() {
    const library = await list(db)
    if (signal.aborted) return
    const results = $('[data-local-templates]')
    results.replaceChildren()
    for (const { id, template } of library) {
      const { name, seconds, ratio } = template.project
      if (!name.toLowerCase().includes($('.motionQuery').value.toLowerCase().trim())) continue
      const row = document.createElement('div')
      row.className = 'row'
      const load = document.createElement('button')
      load.textContent = name + ' · ' + seconds + 's · ' + ratio
      load.onclick = action(async () => {
        const cleaned = parseTemplate(template)
        modal.close()
        await task(() => install(cleaned))
      })
      const share = document.createElement('button')
      share.textContent = 'Download'
      share.onclick = () => file(save, template, name)
      const remove = document.createElement('button')
      remove.textContent = 'Remove'
      remove.onclick = action(async () => {
        if (!confirm('Remove this saved template?')) return
        await update(key, (items) => items.filter((item) => item.id !== id), db)
        await draw()
      })
      row.append(load, share, remove)
      results.append(row)
    }
    if (!results.children.length)
      results.textContent = library.length
        ? 'No matching templates.'
        : 'No templates saved in this browser.'
  }
  async function add(entries) {
    if (!Array.isArray(entries) || !entries.length || entries.length > limit)
      throw Error('Import one to 40 templates at a time.')
    const additions = entries.map((entry) => ({
      id: crypto.randomUUID(),
      template: portable(parseTemplate(entry)),
    }))
    await update(
      key,
      (items = []) => {
        if (items.length + entries.length > limit)
          throw Error('Make space in your library first. It holds up to 40 templates.')
        return [...additions, ...items]
      },
      db,
    )
    $('.motionQuery').value = ''
    await draw()
    tell('Saved ' + entries.length + ' in this browser.')
  }
  screen.querySelector('[data-library]').onclick = action(async () => {
    stop()
    tell('')
    review.hidden = true
    modal.showModal()
    await draw()
  })
  $('[data-dismiss]').onclick = () => modal.close()
  $('.motionQuery').oninput = action(draw)
  $('[data-add-template]').onclick = action(() => add([portable(current())]))
  $('[data-share]').onclick = action(async () => {
    const entries = (await list(db)).map((row) => row.template)
    if (!entries.length) throw Error('Save a template first.')
    file(save, { format: libraryFormat, entries }, 'Motion templates')
  })
  $('[data-save-request]').onclick = () =>
    file(save, instructions(current(), $('textarea').value), 'Animation request')
  $('[data-discard]').onclick = () => {
    review.hidden = true
  }
  async function read(input) {
    const file = input.files[0]
    input.value = ''
    if (!file) return
    if (file.size > 4000000) throw Error('Choose a template file under 4 MB.')
    const result = JSON.parse(await file.text())
    signal.throwIfAborted()
    return result
  }
  const incoming = $('[data-template-file]'),
    returned = $('[data-return-file]')
  $('[data-read-template]').onclick = () => incoming.click()
  incoming.onchange = action(async () => {
    const entry = await read(incoming)
    if (entry) await add(entry.format === libraryFormat ? entry.entries : [entry])
  })
  $('[data-return]').onclick = () => returned.click()
  returned.onchange = action(async () => {
    review.hidden = true
    const content = await read(returned)
    if (!content) return
    const project = parseTemplate(content, current())
    if (current().audio) {
      if (project.seconds !== current().seconds)
        throw Error('Keep the current duration when you have audio, or remove the recording first.')
      project.audio = current().audio
      if (current().extraAudio) project.extraAudio = current().extraAudio
    }
    const texts = project.layers.filter((layer) => layer.type === 'Text').map((layer) => layer.text)
    review.querySelector('p').textContent = [
      project.name,
      project.ratio,
      project.seconds + ' s',
      project.layers.length + ' layers',
      ...texts,
    ].join(' · ')
    review.hidden = false
    tell(
      'Review the edited copy. Applying it keeps matching photos in their original order. Undo remains available.',
    )
    $('[data-use-template]').onclick = () => {
      modal.close()
      task(async () => {
        await install(project)
        note('Template changes applied.')
      })
    }
  })
}

export async function motionStart({ screen, openTool, openAsset, db, assets, upload, signal, go }) {
  screen.innerHTML = `<div class="motionStart">
    <header><h1>Motion</h1><button class="primary" data-studio>Open Motion Studio</button></header>
    <section class="motionQuick"><div><h2>Animate a title card</h2><p>Begin with one still. Add copy, adjust the timing and choose a camera move.</p>
    <div class="row"><button id="uploadPhoto">Upload photo</button><button id="savedAsset">Select asset</button></div></div>
    <canvas aria-label="Title card example"></canvas></section>
    <h2>Start from a template</h2><div class="motionChoices"></div>
    <div class="motionRecent" hidden><h2>Saved templates</h2><div class="row"></div></div>
    <div class="row"><button data-animate>Animate a photo</button><button data-editor>Video Editor</button></div>
  </div>`
  const $ = (s) => screen.querySelector(s)
  const choose = (url) => openAsset('motion', url)
  $('#uploadPhoto').onclick = () => upload(choose)
  $('#savedAsset').onclick = () => assets(choose)
  $('[data-studio]').onclick = () => go('motion-studio')
  $('[data-editor]').onclick = () => go('video-editor')
  $('[data-animate]').onclick = () => go('animate')
  const demo = $('canvas')
  await document.fonts.load('800 40px "Inter Variable"')
  if (signal.aborted) return
  async function card(name, index) {
    const project = createMotion(name)
    const button = document.createElement('button')
    const canvas = document.createElement('canvas')
    const title = document.createElement('strong')
    title.textContent = name
    button.append(canvas, title)
    $('.motionChoices').append(button)
    button.onclick = () => openTool('motion-studio', { template: project })
    const images = new Map()
    for (const layer of project.layers)
      if (layer.src) images.set(layer.src, await loadImage(layer.src))
    if (signal.aborted) return
    const [w, h] = project.ratio.split(':').map(Number)
    canvas.width = 480
    canvas.height = (480 * h) / w
    const scene = openMotion(canvas, project, images)
    signal.addEventListener('abort', () => scene.close(), { once: true })
    scene.frame(500)
    if (index === 0) {
      demo.width = 640
      demo.height = 360
      const still = openMotion(demo, project, images)
      try {
        still.frame(0)
      } finally {
        still.close()
      }
    }
    button.onpointermove = (e) => {
      const box = button.getBoundingClientRect()
      scene.frame(Math.max(0, Math.min(1000, (e.clientX - box.left) * 1000 / box.width)))
    }
    button.onpointerleave = () => scene.frame(500)
  }
  await Promise.all(recipes.map(card))
  const records = await list(db).catch(() => [])
  if (signal.aborted) return
  for (const entry of records) {
    const button = document.createElement('button')
    button.textContent = entry.template.project.name
    button.onclick = () => openTool('motion-studio', { template: parseTemplate(entry.template) })
    $('.motionRecent .row').append(button)
  }
  $('.motionRecent').hidden = !records.length
}
