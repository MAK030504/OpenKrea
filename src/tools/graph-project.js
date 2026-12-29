import { loadImage, surface } from './references.js'
import { isGenerator, modules, processNode } from './pipeline.js'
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
  const preview = project.entries.find(entry => entry.render?.picture)
  if (preview) project.preview = preview.render.picture.image
  if (states.length)
    project.undo = { index, states: states.map((state, i) => i === index ? null : pack(state)) }
  return project
}

// Decode before replacing the visible graph so recoverable read errors
// don't leave a partially restored project over the previous work.
export async function graphSession(project, signal) {
  const { index, states } = project.undo || { index: 0, states: [null] }
  if (!Array.isArray(states) || states.length > 33 || !Number.isInteger(index) ||
      index < 0 || index >= states.length || states.some((s, i) => i !== index && !s))
    throw Error('Could not open this version. Try a different project.')
  const decoded = new Map()
  async function picture(asset, input = false) {
    if (typeof asset?.image !== 'string' || !/^data:image\/(png|webp|jpeg);base64,/.test(asset?.image))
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
    signal.throwIfAborted()
    const sources = new Map()
    const renders = new Map()
    const nodes = draftEntries(entries)
    const fields = draftForm(nodes, form)
    if (layout?.selecting && !Array.isArray(layout.selected))
      layout = { ...layout, selected: [] }
    for (const [i, node] of nodes.entries()) {
      const { id, type } = node
      const { image, picture: asset, sound, video, render } = entries[i]
      if (type === 'input' && asset) sources.set(id, await picture(asset, true))
      else if (type === 'input' && image) sources.set(id, await picture({ image }, true))
      if (type === 'clip' && video instanceof Blob) sources.set(id, video)
      if (type === 'recording' && sound instanceof Blob) sources.set(id, sound)
      if (typeof render?.key === 'string' && (isGenerator(node) || modules[type].run)) {
        const value = render.picture ? await picture(render.picture) : render.value
        if (render.picture || value instanceof Blob || typeof value === 'string')
          renders.set(id, { key: render.key, value })
      }
      signal.throwIfAborted()
    }
    return {
      name: typeof name === 'string' ? name.slice(0, 65) : 'Untitled workflow',
      entries: nodes, form: fields, layout, view: projectView(view), sources, renders,
    }
  }
  const current = await unpack(project)
  const restored = []
  for (const [i, state] of states.entries()) restored.push(i === index ? current : await unpack(state))
  return { index, states: restored }
}
