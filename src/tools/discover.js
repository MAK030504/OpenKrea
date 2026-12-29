import { imagineModels, modelIndex } from './model-catalog.js'
import { ArrowLeft, ArrowRight, ArrowUpRight, Bot, Search } from 'lucide'
import { hostedImages } from './hosted-images.js'
import { photos } from '../photos.js'

// Every entry opens a configured studio route. Choosing a model never submits a job.
export const catalog = [
  ['Z-Image Turbo', 'image', 'ComfyUI', 'Local · Text or reference · 512–1024 px', 9, 'comfyui', 'Z-Image Turbo'],
  [
    'SDXL Base 1.0',
    'image',
    'ComfyUI',
    'Local · Restricted · 1024 px',
    12,
    'comfyui',
    'sd_xl_base_1.0.safetensors',
  ],
  [
    'Stable Diffusion 1.5',
    'image',
    'ComfyUI',
    'Local · Restricted · 512 px',
    7,
    'comfyui',
    'v1-5-pruned-emaonly.safetensors',
  ],
  [
    hostedImages.imagineart.model,
    'image',
    hostedImages.imagineart.name,
    'Text to image',
    2,
    'imagineart',
  ],
  [hostedImages.fal.model, 'image', hostedImages.fal.name, 'Text to image', 10, 'fal'],
  [
    hostedImages.replicate.model,
    'image',
    hostedImages.replicate.name,
    'Text to image',
    15,
    'replicate',
  ],
  ['Wan 2.2 · 14B', 'film', 'fal', 'Text to video', 4],
  ['Wan 2.2 · 5B', 'animate', 'fal', 'Animate a photo', 6],
  ['Kling O1', 'recast', 'fal', 'Video recast', 5],
  ['Kling 2.6 Pro · Motion control', 'motion-transfer', 'fal', 'Motion transfer', 13],
  ['Sync Lipsync v2', 'lipsync', 'fal', 'Video lipsync', 13],
  ['BiRefNet v2', 'remove', 'fal', 'Cut out a subject', 14],
  ['RDN 2×', 'enhancer', 'Browser', 'Neural image upscale', 1],
  ['TRELLIS', 'mesh', 'fal', 'Image to 3D', 3],
  ['FLUX LoRA', 'style', 'fal', 'Custom image weights', 8],
  ['Kokoro', 'speech', 'Browser', 'Free English speech · Up to 124 MB on first use', 11],
  ['Kokoro', 'speech', 'fal', 'Paid English speech', 11],
]
export const concepts = [
  [
    'Sneaker still life',
    14,
    'Write a product photography brief for a red running shoe on a colorful sports set. Include one hero frame and two alternate compositions.',
  ],
  [
    'Lakeside shots',
    6,
    'A ferry leaves a lakeside village at dawn. Plan three shots that follow the boat from the jetty into open water. Write a short movement prompt for each.',
  ],
  [
    'Portrait lighting',
    5,
    'Write three variations on a portrait prompt. Explore soft window light, colored gels and hard flash.',
  ],
  [
    'Inside a sunlit loft',
    11,
    'Follow a stripe of morning sun through a loft, from a tiled kitchen to a bookshelf. Suggest a route for one continuous take and describe the opening frame.',
  ],
  [
    'Street style',
    2,
    'Draft an editorial fashion shoot on a city street. Include the palette, lens and a one-sentence prompt.',
  ],
  [
    'Launch teaser',
    3,
    'Write a five-shot launch teaser in an urban night setting. Include a short visual prompt per shot.',
  ],
  [
    'Packing tutorial',
    8,
    'Plan a clear top-down packing tutorial in four steps. Keep each shot under three seconds.',
  ],
  [
    'Brand palette',
    10,
    'Build a five-color fashion palette with hex values and an editorial prompt for each pairing.',
  ],
  [
    'Outdoor review',
    4,
    'Draft a first-person field review of a hiking camera. Plan a trail, a detail shot and a closing view.',
  ],
  [
    'How light works',
    0,
    'Explain golden-hour light in a short educational film. Give me a shot list and voiceover outline.',
  ],
]
export const categories = [
  'Campaigns',
  'Shot lists',
  'Color studies',
  'Shot lists',
  'Field notes',
  'Campaigns',
  'Lessons',
  'Color studies',
  'Field notes',
  'Lessons',
]
export function discover({ screen, $, ico, openTool, state, assets, signal }) {
  const hero = $('agentSpotlight')
  const shelves = $('discovery')
  const active = state.brief ?? concepts[0][2]
  hero.innerHTML = `<h2>Plan a shoot</h2>
    <form><div class="agentTitle">${ico(Bot)} Creative agent <small>Local chat</small></div>
    <div class="agentFeature"><img alt="A featured creative brief"><div><b>Choose a starting brief</b><select aria-label="Featured template"></select></div></div><textarea maxlength="2000" aria-label="Creative brief" required></textarea>
    <button type="submit">Edit this brief ${ico(ArrowUpRight)}</button></form>`
  const brief = hero.querySelector('textarea')
  const preset = hero.querySelector('select')
  concepts.forEach(([name], i) => preset.add(new Option(name, i)))
  preset.value = state.preset || '0'
  const setPhoto = () => (hero.querySelector('img').src = photos[concepts[preset.value][1]])
  preset.onchange = () => {
    state.preset = preset.value
    setPhoto()
    brief.value = state.brief = concepts[preset.value][2]
  }
  setPhoto()
  brief.value = active
  brief.oninput = () => (state.brief = brief.value)
  hero.querySelector('form').onsubmit = (event) => {
    event.preventDefault()
    openTool('agent', { brief: brief.value })
  }
  const shelvesToRefresh = new Map()
  function shelf(title, name) {
    const box = document.createElement('section')
    box.innerHTML = `<div class="shelfTitle"><h2>${title}</h2>
      <button title="Previous ${name}">${ico(ArrowLeft)}</button>
      <button title="Next ${name}">${ico(ArrowRight)}</button></div>
      <div class="shelf" aria-label="${title}"></div>`
    const list = box.lastElementChild
    const [left, right] = box.querySelectorAll('button')
    const refresh = () => {
      left.disabled = list.scrollLeft <= 1
      right.disabled = list.scrollLeft + list.clientWidth >= list.scrollWidth - 1
    }
    shelvesToRefresh.set(list, refresh)
    list.addEventListener('scroll', refresh, { signal, passive: true })
    const resize = new ResizeObserver(refresh)
    resize.observe(list)
    signal.addEventListener('abort', () => resize.disconnect(), { once: true })
    const scroll = (dir) =>
      list.scrollBy({ left: dir * (list.firstElementChild.offsetWidth + 16), behavior: 'smooth' })
    left.onclick = () => scroll(-1)
    right.onclick = () => scroll(1)
    shelves.append(box)
    return list
  }
  const templates = shelf('Briefs for your next shoot', 'templates')
  for (const [label, photo, text] of concepts) {
    const el = document.createElement('button')
    el.className = 'briefCard'
    el.style.backgroundImage =
      'linear-gradient(0deg,#000e,transparent 95%),url("' + photos[photo] + '")'
    el.innerHTML = '<b>' + label + '</b><span>Use template ' + ico(ArrowUpRight) + '</span>'
    el.onclick = () => openTool('agent', { brief: text })
    templates.append(el)
  }
  const toolbar = document.createElement('div')
  toolbar.className = 'modelSearch'
  toolbar.innerHTML = `<label>${ico(Search)}<input type="search" aria-label="Model or provider" placeholder="Model or provider"></label>
    <select aria-label="Model provider"><option value="">All providers</option><option>Browser</option><option>ComfyUI</option><option>ImagineArt</option><option>fal</option><option>Replicate</option></select>
    <select aria-label="Output type"><option value="">All outputs</option><option value="image">Images</option><option value="video">Video</option><option value="speech">Speech</option><option value="mesh">3D</option></select>
    <select aria-label="Model cost"><option value="">All costs</option><option value="local">No provider fee</option><option value="paid">Paid with key</option></select>
    <a href="#home?catalog=all">All models ↗</a>
    <a href="#imagineart?kind=image" data-imagine>ImagineArt models · Paid key</a>
    <a href="#rates?kind=image" data-rates>Compare rates ↗</a>`
  shelves.append(toolbar)
  const videos = shelf('Generate and edit clips', 'clip tools')
  const images = shelf('Create and edit pictures', 'picture tools')
  const rest = shelf('More models', 'other models')
  const empty = document.createElement('p')
  empty.textContent = 'No matching models. Try another name or provider.'
  shelves.append(empty)
  const input = toolbar.querySelector('input')
  const [provider, output, cost] = toolbar.querySelectorAll('select')
  const complete = location.hash === '#home?catalog=all' || location.hash === '#models'
  const extra = [
    ['Mini Pixel Art', 'image', 'Browser', 'Text to icon', 6, 'pixel'],
    ['Wan 2.1 VACE', 'video', 'ComfyUI', 'Text or reference to video', 4],
  ]
  const search = modelIndex([...catalog, ...extra])
  let expanded, loading
  const notice = document.createElement('small')
  notice.hidden = true
  toolbar.after(notice)
  async function expand() {
    try {
      const choices = await imagineModels()
      if (signal.aborted) return
      const local = catalog.filter(([, , host]) => ['ComfyUI', 'Browser'].includes(host))
      const other = catalog.filter(entry => !local.includes(entry) && entry[2] !== 'ImagineArt')
      expanded = modelIndex([...local, ...extra, ...choices, ...other])
      filter()
    } catch {
      if (!signal.aborted) {
        notice.textContent = 'The complete model list could not open. Use ImagineArt models to refresh it.'
        filter()
      }
    }
  }
  if (complete) {
    toolbar.querySelector('a').href = '#home'
    toolbar.querySelector('a').textContent = 'Home'
    requestAnimationFrame(() => {
      if (toolbar.isConnected) {
        toolbar.scrollIntoView({ block: 'start' })
        input.focus({ preventScroll: true })
      }
    })
  }
  function filter() {
    const term = input.value.trim().toLowerCase()
    const task = output.value || 'image'
    const imagine = toolbar.querySelector('[data-imagine]')
    const rates = toolbar.querySelector('[data-rates]')
    rates.hidden = !['image', 'video'].includes(task) || cost.value === 'local'
    imagine.hidden = rates.hidden || (provider.value && provider.value !== 'ImagineArt')
    imagine.href = '#imagineart?kind=' + task
    rates.href = '#rates?kind=' + task
    for (const group of [videos, images, rest]) group.replaceChildren()
    const all = complete || term || output.value || cost.value
    const full = !imagine.hidden && (all || provider.value === 'ImagineArt')
    notice.hidden = !full || !notice.textContent
    if (full && !loading) loading = expand()
    const matches = full && expanded ? expanded : search
    for (const { entry, info, local, kind } of matches({
      term, host: provider.value, kind: output.value, cost: cost.value,
    })) {
      if (!all && extra.includes(entry)) continue
      const [model, route, host, caption, photo, engine, checkpoint] = entry
      const card = document.createElement('button')
      card.className = 'modelTile'
      const requirements = host === 'ComfyUI' ? 'Local app required · No provider fee'
        : local ? 'No provider fee' : 'Paid · Key required'
      card.innerHTML = `<img alt="" loading="lazy" src="${photos[photo % photos.length]}"><small></small><b></b><span>${ico(ArrowUpRight)}</span>`
      card.querySelector('small').textContent = host + ' · ' + requirements
      card.querySelector('b').textContent = model
      card.querySelector('span').prepend(caption + ' ')
      const spec = document.createElement('small')
      spec.textContent = info
      card.append(spec)
      card.onclick = () => {
        if (route === 'imagineart') return openTool(route, { kind: checkpoint.task, model: engine })
        if (route === 'video') return openTool('video', { localClip: true })
        if (route === 'enhancer') return assets((image) => openTool('enhancer', { image, mode: 'rdn' }))
        if (['speech','remove'].includes(route) && host === 'fal') location.hash = route + '?provider=fal'
        else openTool(route, { engine, checkpoint, compose: true })
      }
      const list =
        route === 'image' || (route === 'imagineart' && kind === 'image')
          ? images
          : kind === 'video'
            ? videos
            : rest
      list.append(card)
    }
    for (const shelf of [videos, images, rest])
      shelf.parentElement.hidden = !shelf.childElementCount
    for (const refresh of shelvesToRefresh.values()) refresh()
    empty.hidden = !!screen.querySelector('.modelTile')
  }
  input.oninput = provider.onchange = output.onchange = cost.onchange = filter
  filter()
}
