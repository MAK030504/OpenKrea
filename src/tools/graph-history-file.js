import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { modules } from './pipeline.js'
import { hostedLabel } from './hosted-images.js'
import { portIssue } from './graph-ports.js'
import { portableForm } from './app-schema.js'

const format = 'openkrea-project/1'
const limit = 128 * 1024 * 1024
const maxMeta = 512 * 1024
const invalid = () => { throw Error('Choose a complete OpenKrea project ZIP.') }

// In-progress graphs may have empty ports or prompts. Allow only known card
// data, never Drawflow HTML, runner settings, remote links or approvals.
// Running, publishing and app export still require full portableGraph validation.
export function draftEntries(entries) {
  if (!Array.isArray(entries) || entries.length > 24) invalid()
  const ids = new Map()
  const nodes = entries.map((entry) => {
    const { id, type, x, y, parents } = entry ?? {}
    if (!Number.isSafeInteger(id) || id < 1 || id > 1e8 || ids.has(id) ||
        typeof type !== 'string' || !Object.hasOwn(modules, type) ||
        ![x, y].every(v => Number.isFinite(v) && Math.abs(v) < 100000) ||
        !Array.isArray(parents) || parents.length !== modules[type].inputs ||
        parents.some(p => !Array.isArray(p) || p.length > 1)) invalid()
    ids.set(id, type)
    const result = { id, type, x, y, parents }
    if (modules[type].paid && !modules[type].choices.includes(entry.value)) invalid()
    if (entry.value != null && /<(textarea|input|select)/.test(modules[type].fields) &&
        !['clip', 'recording'].includes(type)) {
      if (typeof entry.value !== 'string' || entry.value.length > 1200) invalid()
      result.value = entry.value
    }
    if (type === 'hosted') {
      hostedLabel(entry.provider)
      result.provider = entry.provider
    }
    for (const key of ['mix', 'from', 'to', 'seed', 'strength']) {
      if (Number.isFinite(entry[key]) || entry[key] === '') result[key] = entry[key]
    }
    return result
  })
  const counts = new Map()
  for (const { type, parents } of nodes) {
    parents.forEach((p, i) => {
      if (!p.length) return
      const count = (counts.get(p[0]) || 0) + 1
      counts.set(p[0], count)
      if (!ids.has(p[0]) || portIssue(modules, ids.get(p[0]), type, i, count)) invalid()
    })
  }
  return nodes
}

// A draft may temporarily lack all outputs or have new empty prompts. Keep
// only configured fields, without creating invalid empty defaults on save.
export function draftForm(entries, form) {
  if (form === undefined) return
  if (!Array.isArray(form) || form.length > 128 || form.some(f => !f || typeof f !== 'object')) invalid()
  const extra = { id: -1, type: 'output' }
  const key = f => [f.id, f.type, f.key].join('/')
  const configured = new Set(form.map(key))
  return portableForm([...entries, extra], form).filter(f => f.id > 0 && configured.has(key(f)))
}

export function projectView(view) {
  if (!view || ![view.x, view.y].every(v => Number.isFinite(v) && Math.abs(v) < 100000) ||
      !Number.isFinite(view.zoom) || view.zoom < 0.17 || view.zoom > 2) return
  return { x: view.x, y: view.y, zoom: view.zoom }
}

export async function archiveProject({ name, entries, layout, form, view }) {
  const files = {}
  const data = draftEntries(entries)
  let size = 0
  for (const [i, node] of data.entries()) {
    let blob
    if (node.type === 'input') {
      const url = entries[i].image
      if (!/^data:image\/png;base64,/.test(url)) invalid()
      blob = await (await fetch(url)).blob()
    }
    if (node.type === 'clip') blob = entries[i].video
    if (node.type === 'recording') blob = entries[i].sound
    if (!blob) continue
    size += blob.size
    if (size > limit - maxMeta - 8192) throw Error('Trim the media to fit a 128 MB project ZIP.')
    node.media = blob.type
    files['source-' + node.id] = new Uint8Array(await blob.arrayBuffer())
  }
  files['project.json'] = strToU8(JSON.stringify({ format, name, entries: data, layout, form, view }))
  if (files['project.json'].length > maxMeta) invalid()
  return new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' })
}

export async function readProject(file, signal) {
  if (file.size > limit) throw Error('Choose a project ZIP under 128 MB.')
  const seen = new Set()
  let bytes = 0
  let files, saved
  try {
    files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter({ name, size, originalSize, compression }) {
        bytes += size
        if (seen.has(name) || seen.size >= 25 || bytes > limit ||
            compression !== 0 || originalSize !== size || !size ||
            (name === 'project.json' ? size > maxMeta : !/^source-\d+$/.test(name) || size > 40000000))
          invalid()
        seen.add(name)
        return true
      },
    })
    saved = JSON.parse(strFromU8(files['project.json']))
  } catch {
    invalid()
  }
  if (saved?.format !== format || typeof saved.name !== 'string' || saved.name.length > 65) invalid()
  const entries = draftEntries(saved.entries)
  const form = draftForm(entries, saved.form)
  for (const [i, node] of entries.entries()) {
    signal.throwIfAborted()
    const mime = saved.entries[i].media
    if (!mime && node.type !== 'input') continue
    const content = files['source-' + node.id]
    seen.delete('source-' + node.id)
    if (!content || typeof mime !== 'string') invalid()
    const blob = new Blob([content], { type: mime })
    if (node.type === 'input' && mime === 'image/png') {
      // Graph inputs are stored at their working resolution.
      const header = new DataView(content.buffer, content.byteOffset, content.length)
      if (content.length < 24 || header.getUint32(0) !== 0x89504e47 ||
          header.getUint32(16) !== 1024 || header.getUint32(20) !== 1024) invalid()
      node.image = await new Promise((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result)
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(blob)
      })
    } else if (node.type === 'clip') {
      const { clipFile } = await import('./graph-video.js')
      node.video = await clipFile(blob, signal)
    } else if (node.type === 'recording' && mime === 'audio/wav') {
      const { soundFile } = await import('./graph-media.js')
      await soundFile(blob)
      node.sound = blob
    } else invalid()
  }
  if (seen.size !== 1) invalid()
  return { name: saved.name, entries, form, layout: saved.layout, view: projectView(saved.view) }
}
