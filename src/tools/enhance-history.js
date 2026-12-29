// A project keeps its own source and generated layers, independent of Files.
// Store large layers as PNG blobs. The history strip reads only thumbnails.
import { get, keys, getMany, setMany, delMany } from 'idb-keyval'
import { loadImage, surface } from './references.js'

const prefix = 'enhance-thumbnail-1/'
const record = (id) => 'enhance-project-1/' + id
const png = (canvas) => new Promise((resolve, reject) =>
  canvas.toBlob((blob) => blob ? resolve(blob) : reject(Error('Choose a smaller scale.'))),
)

export async function restoreImage(blob) {
  if (!blob) return
  const url = URL.createObjectURL(blob)
  try { return await loadImage(url) } finally { URL.revokeObjectURL(url) }
}

export async function storeVersion(db, canvas, title, data, layers, id = crypto.randomUUID()) {
  const thumb = surface(96, 64)
  thumb.getContext('2d').drawImage(canvas, 0, 0, 96, 64)
  const card = {
    id, title, date: Date.now(), thumb: thumb.toDataURL('image/jpeg'),
    width: canvas.width, height: canvas.height,
  }
  const contents = { ...data, grid: layers.grid, scene: layers.scene?.getAttribute('src') }
  for (const name of ['ai', 'generated']) {
    const image = layers[name]
    if (!image) continue
    let layer = image
    if (!(layer instanceof HTMLCanvasElement)) {
      layer = surface(image.width, image.height)
      layer.getContext('2d').drawImage(image, 0, 0)
    }
    contents[name] = await png(layer)
  }
  await setMany([[prefix + id, card], [record(id), contents]], db)
  return id
}

export async function showHistory(ctx, shelf) {
  const { db, openTool, signal, toast } = ctx
  try {
    const ids = (await keys(db)).filter((k) => typeof k === 'string' && k.startsWith(prefix))
    const cards = (await getMany(ids, db)).filter(Boolean).sort((a, b) => b.date - a.date)
    if (signal.aborted) return
    shelf.replaceChildren()
    shelf.hidden = !cards.length
    for (const { id, title, date, thumb, width, height } of cards) {
      const group = document.createElement('div')
      group.innerHTML = '<button><img alt=""><span></span></button><button aria-label="Delete enhancement">×</button>'
      const [open, remove] = group.querySelectorAll('button')
      open.querySelector('img').src = thumb
      open.querySelector('span').textContent = title + ' · ' + width + ' × ' + height
      open.title = new Date(date).toLocaleString()
      open.onclick = async () => {
        let project
        try {
          project = await get(record(id), db)
        } catch {
          if (!signal.aborted) toast('Could not read this edit. Check browser storage and try again.')
          return
        }
        if (signal.aborted) return
        if (!project) return toast('This edit is missing. Try another version.')
        openTool('enhancer', { image: project.source, project, id })
      }
      remove.onclick = async () => {
        if (!confirm('Remove this saved edit? This does not cancel a paid job or delete files.')) return
        try {
          await delMany([prefix + id, record(id)], db)
          group.remove()
          shelf.hidden = !shelf.childElementCount
        } catch { toast('Could not remove this edit. Check browser storage.') }
      }
      shelf.append(group)
    }
  } catch { if (!signal.aborted) toast('Enhancement history is unavailable in this browser.') }
}
