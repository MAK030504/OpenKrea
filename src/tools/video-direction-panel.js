import { getMany, update } from 'idb-keyval'
import { photos } from '../photos.js'
import { drawSequence, shot } from './shot-render.js'
import { loadImage } from './references.js'
import { cues, searchCues, tagsFor, withCue } from './video-cues.js'

const feedKey = 'video-cue-sheets-v1'
let project = ''
export const snapshot = (text) => ({ tags: tagsFor(text), project, at: Date.now() })

export function button(label, click, style = '') {
  const el = document.createElement('button')
  el.type = 'button'
  el.textContent = label
  el.onclick = click
  el.className = style
  return el
}

function label(value, tag = 'small') {
  const el = document.createElement(tag)
  el.textContent = value
  return el
}

// Use the sequence editor's actual camera paths. Only one card plays at a
// time and it stops after one pass, even if the pointer stays over the card.
function previews(source, note) {
  let image, loop
  const stop = () => cancelAnimationFrame(loop)
  function add(tile, move) {
    const canvas = document.createElement('canvas')
    canvas.width = 288
    canvas.height = 162
    canvas.setAttribute('aria-hidden', 'true')
    const scene = [shot('preview', move)]
    let images
    const paint = (t) => drawSequence(canvas, scene, images, t * scene[0].seconds)
    image ??= loadImage(source || photos[1]).catch(() => {
      note('Could not open the preview picture. Choose a different image.')
    })
    image.then((picture) => {
      if (!picture) return canvas.remove()
      images = new Map([['preview', picture]])
      paint(0)
    })
    function play() {
      stop()
      const start = performance.now()
      function tick(now) {
        if (!tile.isConnected) return
        const elapsed = Math.max(0, now - start) / 1800
        if (images) paint(Math.min(1, elapsed))
        if (elapsed < 1) loop = requestAnimationFrame(tick)
      }
      loop = requestAnimationFrame(tick)
    }
    if (move !== 'Still') {
      tile.onmouseenter = tile.querySelector('.cueTile').onfocus = () => {
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) play()
      }
      tile.append(button('▶ Preview', play, 'cuePlay'))
    }
    tile.prepend(canvas)
  }
  return { add, stop }
}

export function openDirections({ field, change, source, db, signal, category }) {
  const panel = document.createElement('dialog')
  panel.className = 'directionPanel'
  panel.setAttribute('aria-label', 'Direct your shot')
  panel.innerHTML = `<div class="cueTabs"></div>
    <input type="search" maxlength="80" aria-label="Search all directions" placeholder="Find a move, a mood or a color">
    <small class="cueHint"></small>
    <div class="cueResults"></div>
    <div class="cueMessage" aria-live="polite"></div>
    <div class="cueFooter"><div class="cueActive"></div></div>`
  const tabs = panel.querySelector('.cueTabs')
  const query = panel.querySelector('input')
  const hint = panel.querySelector('.cueHint')
  const items = panel.querySelector('.cueResults')
  const selected = panel.querySelector('.cueActive')
  const message = panel.querySelector('.cueMessage')
  const note = (text) => { message.textContent = text }
  const preview = previews(source, note)
  const urls = new Set()
  let version = 0
  function release() {
    version++
    preview.stop()
    urls.forEach((url) => URL.revokeObjectURL(url))
    urls.clear()
  }
  function close() {
    release()
    panel.remove()
    signal.removeEventListener('abort', close)
  }
  panel.onclose = close
  signal.addEventListener('abort', close, { once: true })
  for (const name of ['Camera', 'Scene', 'Color', 'Project feed']) {
    tabs.append(button(name, () => {
      category = name
      query.value = ''
      render()
    }))
  }
  selected.after(button('Done', () => panel.close(), 'primary'))
  function mark() {
    const active = tagsFor(field.value)
    for (const tile of items.querySelectorAll('[data-cue]'))
      tile.setAttribute('aria-pressed', active.includes(tile.dataset.cue))
    selected.replaceChildren()
    for (const name of active) {
      const cue = cues.find((entry) => entry.name === name)
      selected.append(button(name + ' ×', () => apply(cue, true)))
    }
    if (!active.length) selected.textContent = 'Pick a direction to add it to your description.'
  }
  function apply(cue, remove = false) {
    const text = withCue(field.value, cue, remove)
    if (text.length > field.maxLength) return note('Shorten the description before adding a direction.')
    change(text)
    note((remove ? 'Removed ' : 'Added ') + cue.name + '.')
    mark()
  }
  function cueButton(cue) {
    const tile = button(cue.name, () => apply(cue, tagsFor(field.value).includes(cue.name)), 'cueTile')
    tile.dataset.cue = cue.name
    tile.append(label(cue.text))
    if (cue.palette) {
      const swatches = document.createElement('span')
      swatches.style.background = 'linear-gradient(110deg,' + cue.palette.split(' ').join(',') + ')'
      tile.prepend(swatches)
    }
    return tile
  }
  function gallery() {
    const choices = searchCues(query.value, category)
    const groups = new Set(choices.map((cue) => cue.group))
    hint.textContent = groups.has('Movement')
      ? 'Preview the move on ' + (source ? 'your picture' : 'an example photo') + '. The model follows your description and may move differently.'
      : 'Choose one per group. You can edit each line in your description.'
    if (!choices.length) items.append(label('No directions found. Try “sunset” or “pan”.'))
    for (const group of groups) {
      items.append(label(group, 'b'))
      const grid = document.createElement('div')
      grid.className = 'cueGrid'
      for (const cue of choices.filter((item) => item.group === group)) {
        const card = document.createElement('div')
        card.append(cueButton(cue))
        if (cue.move) preview.add(card, cue.move)
        grid.append(card)
      }
      items.append(grid)
    }
  }

  async function feed(stamp) {
    hint.textContent = 'Save the words and tags in this browser. Attach pictures again when reusing a description.'
    const [drafts = [], clips = [], film = [], animate = []] =
      await getMany([feedKey, 'video-library-v1', 'jobs-film', 'jobs-animate'], db)
    if (stamp !== version) return
    const entries = [
      ...drafts,
      ...clips.filter((clip) => !clip.deletedAt && clip.direction?.tags?.length)
        .map(({ direction, name, blob }) => ({ ...direction, name, blob })),
      ...[...film, ...animate].filter((job) => job.direction?.tags?.length)
        .map(({ direction, blob }) => ({ ...direction, name: blob ? 'Paid video' : 'Paid request', blob })),
    ].sort((a, b) => b.at - a.at)
    const tools = document.createElement('div')
    tools.className = 'cueProjects'
    const name = document.createElement('input')
    name.maxLength = 64
    name.placeholder = 'Project name (optional)'
    name.setAttribute('aria-label', 'Project name')
    name.value = project
    const list = document.createElement('select')
    list.setAttribute('aria-label', 'Show project')
    list.add(new Option('All projects', ''))
    for (const option of new Set([project, ...entries.map((entry) => entry.project)].filter(Boolean)))
      list.add(new Option(option, option))
    list.value = project
    list.onchange = () => {
      project = list.value
      render()
    }
    const save = button('Save description', async () => {
      if (!field.value.trim()) return note('Describe the shot before saving it.')
      save.disabled = true
      project = name.value.trim()
      const entry = { id: crypto.randomUUID(), text: field.value, ...snapshot(field.value) }
      try {
        await update(feedKey, (rows = []) => [entry, ...rows], db)
        if (stamp === version) render('Description saved.')
      } catch {
        note('Could not save. Make space in this browser and try again.')
        save.disabled = false
      }
    })
    tools.append(list, name, save)
    items.append(tools)
    const shown = entries.filter((entry) => !project || entry.project === project)
    if (!shown.length) items.append(label('Your saved descriptions and tags from video jobs will appear here.'))
    for (const entry of shown) {
      const item = document.createElement('article')
      item.append(label([entry.project, entry.name || 'Description', new Date(entry.at).toLocaleString()].filter(Boolean).join(' · ')))
      if (entry.text) item.append(label(entry.text, 'p'))
      for (const tag of entry.tags) {
        const cue = cues.find((candidate) => candidate.name === tag)
        if (cue) item.append(button(tag, () => apply(cue)))
      }
      if (entry.blob instanceof Blob) {
        const view = button('View clip', () => {
          const video = document.createElement('video')
          video.controls = video.playsInline = true
          video.src = URL.createObjectURL(entry.blob)
          urls.add(video.src)
          view.replaceWith(video)
        })
        item.append(view)
      }
      if (entry.id) {
        item.append(button('Use description', () => {
          if (field.value.trim() && field.value !== entry.text && !confirm('Replace your current description?')) return
          change(entry.text)
          panel.close()
        }))
        item.append(button('Delete', async () => {
          if (!confirm('Delete this saved description?')) return
          try {
            await update(feedKey, (rows = []) => rows.filter((row) => row.id !== entry.id), db)
            if (stamp === version) render('Description deleted.')
          } catch {
            note('Could not delete the description. Try again.')
          }
        }))
      }
      items.append(item)
    }
  }

  function render(status = '') {
    release()
    note(status)
    items.replaceChildren()
    items.scrollTop = 0
    for (const tab of tabs.children)
      tab.setAttribute('aria-pressed', !query.value.trim() && tab.textContent === category)
    query.hidden = category === 'Project feed'
    if (query.hidden) feed(version).catch(() => note('Could not open the feed. Check browser storage and try again.'))
    else gallery()
    mark()
  }
  query.oninput = () => render()
  document.body.append(panel)
  render()
  panel.showModal()
}
