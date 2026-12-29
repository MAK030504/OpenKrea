import { get, update } from 'idb-keyval'
import { handleFor, findMentions, expandMentions } from '../local/vendor/fuobe/elements.js'

const collection = 'sequence-elements-v1'
const limit = 8
const kinds = ['Character', 'Place', 'Object']

export function shotDirections(shot) {
  return expandMentions(shot.directions || '', shot.elements || [])
}

// Each shot pins its own revisions. Changes in the library never change a saved draft.
export async function sequenceElements({ host, current, db, assets, upload, signal, toast, record, replace }) {
  host.innerHTML = `<summary>Scene references <span></span></summary>
    <label>Shot directions<textarea rows="2" maxlength="1200" placeholder="Use @names here to add guidelines to a video draft"></textarea></label>
    <div class="seqTools" data-pinned></div><p data-budget></p>
    <div class="seqTools"><select aria-label="Reference library"></select>
      <select aria-label="Reference version"></select><button data-attach>Use in shot</button>
      <button data-forget>Delete reference</button></div>
    <div class="seqTools"><input aria-label="Reference name" maxlength="40" placeholder="Name">
      <select aria-label="Reference type"></select><input aria-label="Guidelines" maxlength="400" placeholder="Keep these details"></div>
    <div class="seqTools" data-photos></div>
    <div class="seqTools"><button data-frame>Add shot image</button><button data-files>Add from Files</button>
      <button data-import>Upload photo</button><button class="primary" data-revise>Save version</button></div>
    <small>First photo is the cover. Tap another to move it first. Saving a version leaves existing shots unchanged.</small>`
  const $ = (selector) => host.querySelector(selector)
  const [library, version, kind] = host.querySelectorAll('select')
  const [name, guidelines] = host.querySelectorAll('input')
  const directions = $('textarea')
  for (const type of kinds) kind.add(new Option(type))
  let items = (await get(collection, db)) || []
  let photos = []
  const latest = () => items.map((item) => item.versions.at(-1))
  const selected = () => items.find((item) => item.id === library.value)
  const entry = () => selected()?.versions[+version.value]
  function references() {
    const shot = current()
    const used = shot.elements || []
    $('summary span').textContent = used.length ? '· ' + used.length + ' pinned' : ''
    const pinned = $('[data-pinned]')
    pinned.replaceChildren()
    for (const item of used) {
      const b = document.createElement('button')
      b.textContent = '@' + item.handle + ' · v' + item.version
      b.title = item.description
      b.onclick = () => {
        if (items.some((v) => v.id === item.id)) return show(item.id, item.version - 1)
        show()
        name.value = item.name
        kind.value = item.kind
        guidelines.value = item.description
        photos = [...item.references]
        thumbnails()
      }
      pinned.append(b)
    }
    const count = new Set(used.flatMap((item) => item.references).filter((src) => src !== shot.src)).size
    $('[data-budget]').textContent =
      'Wan takes 1 start frame and up to 2,000 characters. ' +
      (count ? count + ' extra photo' + (count > 1 ? 's stay' : ' stays') + ' here. ' : '') +
      'Only the shot image and expanded directions go to the draft. Local rendering uses the shot image.'
  }
  directions.oninput = () => {
    const shot = current()
    shot.directions = directions.value
    shot.elements = findMentions(shot.directions, [...latest(), ...(shot.elements || [])])
    references()
    record()
  }
  $('[data-attach]').onclick = () => {
    const item = entry()
    const shot = current()
    if (shot.elements?.some((v) => v.id !== item.id && v.handle.toLowerCase() === item.handle.toLowerCase()))
      return toast('Rename this reference before replacing an older pinned name.')
    const retained = (shot.elements || []).filter((e) => e.id !== item.id)
    const old = shot.elements?.find((e) => e.id === item.id)
    const text = old
      ? directions.value.replace(new RegExp('@' + old.handle + '(?![\\p{L}\\p{N}_-])', 'giu'), '@' + item.handle)
      : (directions.value + ' @' + item.handle).trim()
    if (text.length > directions.maxLength) return toast('Shorten your shot directions first.')
    shot.elements = [...retained, item]
    directions.value = text
    directions.oninput()
  }
  function thumbnails() {
    const list = $('[data-photos]')
    list.replaceChildren()
    photos.forEach((src, i) => {
      const tile = document.createElement('div')
      tile.innerHTML = '<button><img alt=""></button><button>Start frame</button><button>Remove</button>'
      const [cover, use, remove] = tile.querySelectorAll('button')
      cover.firstChild.src = src
      cover.setAttribute('aria-label', i ? 'Make photo ' + (i + 1) + ' the cover' : 'Cover')
      cover.onclick = () => {
        photos.unshift(...photos.splice(i, 1))
        thumbnails()
      }
      use.onclick = () => replace(src)
      remove.onclick = () => {
        photos.splice(i, 1)
        thumbnails()
      }
      list.append(tile)
    })
    for (const b of host.querySelectorAll('[data-files], [data-frame], [data-import]'))
      b.disabled = photos.length >= limit
    list.append(photos.length + ' / ' + limit + ' photos')
  }
  const add = (src) => {
    if (photos.includes(src)) return toast('That photo is already included.')
    if (photos.length < limit) photos.push(src)
    thumbnails()
  }
  $('[data-frame]').onclick = () => add(current().src)
  $('[data-files]').onclick = () => assets(add)
  $('[data-import]').onclick = () => upload(add)
  version.onchange = () => {
    const item = entry()
    name.value = item?.name || ''
    kind.value = item?.kind || kinds[0]
    guidelines.value = item?.description || ''
    photos = [...(item?.references || [])]
    thumbnails()
  }
  function show(id, index) {
    library.replaceChildren(new Option('+ New reference', ''))
    for (const type of kinds) {
      const group = document.createElement('optgroup')
      group.label = type
      for (const item of latest().filter((item) => item.kind === type))
        group.append(new Option('@' + item.handle, item.id))
      if (group.children.length) library.append(group)
    }
    library.value = id || ''
    const versions = selected()?.versions || []
    version.hidden = $('[data-forget]').hidden = $('[data-attach]').hidden = !versions.length
    version.replaceChildren(...versions.map((v, i) => new Option('Version ' + v.version, i)))
    version.selectedIndex = index ?? versions.length - 1
    version.onchange()
  }
  library.onchange = () => show(library.value)
  async function edit(operation, next) {
    host.inert = true
    try {
      let changed
      await update(collection, (list = []) => (changed = operation(list)), db)
      items = changed
      show(next)
      references()
    } catch (error) {
      toast(error.name === 'Error' ? error.message : 'Could not save. Check your browser storage.')
    } finally {
      host.inert = false
    }
  }
  $('[data-forget]').onclick = () => {
    if (!confirm('Delete all library versions? Files and pinned shots will stay intact.')) return
    const id = library.value
    edit((list) => list.filter((item) => item.id !== id))
  }
  $('[data-revise]').onclick = () => {
    if (!name.value.trim() || !photos.length) return toast('Add a name and at least one photo.')
    const id = library.value || crypto.randomUUID()
    const handle = handleFor(name.value)
    edit((list) => {
      if (list.some((item) => item.id !== id && item.versions.some((v) => v.handle.toLowerCase() === handle.toLowerCase())))
        throw Error('Choose a different reference name.')
      const versions = list.find((item) => item.id === id)?.versions || []
      const item = { id, handle, name: name.value.trim(), kind: kind.value, description: guidelines.value.trim(),
        references: photos, version: versions.length + 1 }
      return [...list.filter((v) => v.id !== id), { id, versions: [...versions, item] }]
    }, id)
  }
  show()
  return () => {
    if (signal.aborted) return
    directions.value = current().directions || ''
    references()
  }
}
