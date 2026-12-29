import { loadImage, surface } from './references.js'
import { modules, processNode } from './pipeline.js'
import { draftEntries, draftForm, projectView } from './graph-history-file.js'

// A graph without a picture still has its own arrangement and connections.
// Show that structure on the library tile, with no unrelated sample image.
export function graphThumbnail(entries) {
  const canvas = surface(480, 300)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#202333'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  if (!entries.length) {
    ctx.fillStyle = '#e5eaff'
    ctx.font = '24px sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('Empty workflow', 240, 155)
    return canvas.toDataURL()
  }
  const left = Math.min(...entries.map((n) => n.x))
  const top = Math.min(...entries.map((n) => n.y))
  const width = Math.max(...entries.map((n) => n.x)) - left + 204
  const height = Math.max(...entries.map((n) => n.y)) - top + 104
  const scale = Math.min(440 / width, 260 / height)
  ctx.translate((480 - width * scale) / 2, (300 - height * scale) / 2)
  ctx.scale(scale, scale)
  ctx.translate(-left, -top)
  const cards = new Map(entries.map((entry) => [entry.id, entry]))
  ctx.strokeStyle = '#a5bcff'
  ctx.lineWidth = 6
  for (const entry of entries)
    for (const [id] of entry.parents) {
      const from = cards.get(id)
      if (!from) continue
      ctx.beginPath()
      ctx.moveTo(from.x + 102, from.y + 52)
      ctx.lineTo(entry.x + 102, entry.y + 52)
      ctx.stroke()
    }
  ctx.textAlign = 'center'
  ctx.font = 'bold 25px sans-serif'
  for (const { x, y, type } of entries) {
    ctx.fillStyle = modules[type].output === null ? '#89ddce' : '#e5eaff'
    ctx.beginPath()
    ctx.roundRect(x, y, 204, 104, 18)
    ctx.fill()
    ctx.fillStyle = '#202333'
    ctx.fillText(modules[type].label, x + 102, y + 61, 177)
  }
  return canvas.toDataURL()
}

// Keep project-only media outside portableGraph. Exported apps contain
// controls and wiring, never uploaded photos, recordings or paid renders.
export function graphProject(current, { states = [], index } = {}) {
  // IndexedDB preserves object identity. Share a picture across all the undo
  // states that use it rather than storing another copy for every edit.
  const pictures = new Map()
  function picture(value, input) {
    if (!pictures.has(value)) {
      const canvas = input ? processNode(input, [], value) : value
      pictures.set(value, { image: canvas.toDataURL() })
    }
    return pictures.get(value)
  }
  function pack({ entries, sources, renders, ...details }) {
    return {
      ...details,
      entries: entries.map((n) => {
        const entry = { ...n }
        const source = sources.get(n.id)
        if (n.type === 'input') entry.picture = picture(source, n)
        if (n.type === 'recording' && source) entry.sound = source
        if (n.type === 'clip' && source) entry.video = source
        const result = renders.get(n.id)
        if (result) {
          entry.render = typeof HTMLCanvasElement !== 'undefined' && result.value instanceof HTMLCanvasElement
            ? { key: result.key, picture: picture(result.value) }
            : result
        }
        return entry
      }),
    }
  }
  const project = pack(current)
  for (const entry of project.entries) {
    if (!entry.picture) continue
    entry.image = entry.picture.image
    delete entry.picture
  }
  if (states.length)
    project.undo = { index, states: states.map((state, i) => i === index ? null : pack(state)) }
  return project
}

// Decode before replacing the visible graph so recoverable read errors
// don't leave a partially restored project over the previous work.
export async function graphSession(project, signal) {
  const decoded = new Map()
  async function picture(asset, input = false) {
    if (!/^data:image\/(png|webp|jpeg);base64,/.test(asset?.image))
      throw Error('Choose a project with local pictures.')
    // The live input is stored as an image URL for library thumbnails, while
    // history keeps a picture object. Render canvases belong to distinct cards.
    const key = input ? asset.image : asset
    if (!decoded.has(key)) {
      const img = await loadImage(asset.image)
      signal.throwIfAborted()
      const canvas = surface(img.width, img.height)
      canvas.getContext('2d').drawImage(img, 0, 0)
      decoded.set(key, canvas)
    }
    return decoded.get(key)
  }
  async function unpack({ entries, name, form, layout, view }) {
    const draft = draftEntries(entries)
    const sources = new Map()
    const renders = new Map()
    for (const { id, type, image, picture: asset, sound, video, render } of entries) {
      signal.throwIfAborted()
      if (type === 'input' && (asset || image)) sources.set(id, await picture(asset || { image }, true))
      if (type === 'clip' && video instanceof Blob) sources.set(id, video)
      if (type === 'recording' && sound instanceof Blob) sources.set(id, sound)
      if (render?.picture) renders.set(id, { key: render.key, value: await picture(render.picture) })
      else if (render) renders.set(id, render)
    }
    return {
      entries: draft, name, form: draftForm(draft, form), layout,
      view: projectView(view), sources, renders,
    }
  }
  const { index, states } = project.undo || { index: 0, states: [null] }
  if (!Array.isArray(states) || states.length > 33 || !Number.isInteger(index) || index < 0 || index >= states.length)
    throw Error('The saved undo history cannot be opened.')
  const restored = []
  for (const [i, state] of states.entries()) restored.push(await unpack(i === index ? project : state))
  return { index, states: restored }
}
