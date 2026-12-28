import { get, update } from 'idb-keyval'
import { Plus } from 'lucide'
import { zipSync, strToU8 } from 'fflate'

export function library({
  screen,
  $,
  ico,
  listFiles,
  cards,
  upload,
  keep,
  flatten,
  save,
  toast,
  write,
  db,
  signal,
  openVideo,
}) {
  screen.innerHTML =
    '<div class="library"><h2>Files</h2><div class="row"><input type="search" placeholder="Search files" id="fileSearch"><label><input id="favorites" type="checkbox">Favorites</label><select aria-label="Collection" id="collection"></select><button id="uploadFile">' +
    ico(Plus) +
    'Upload</button><button id="saveCanvas">Save canvas</button><button id="exportFiles">Export selection ZIP</button></div><div class="mediaGrid" id="filesList"></div></div>'
  videoLibrary({ screen, db, signal, openVideo, save, toast }).catch((e) => toast(e.message))
  let chosen = []
  function draw() {
    const selected = $('collection').value
    const names = new Set(
      listFiles()
        .map((f) => f.collection)
        .filter(Boolean),
    )
    $('collection').replaceChildren(
      new Option('All collections', ''),
      ...[...names].map((name) => new Option(name, name)),
    )
    if (names.has(selected)) $('collection').value = selected
    chosen = listFiles().filter(
      (f) =>
        (!$('favorites').checked || f.star) &&
        (!$('collection').value || f.collection === $('collection').value) &&
        f.title.toLowerCase().includes($('fileSearch').value.toLowerCase()),
    )
    $('filesList').innerHTML = cards(chosen) || '<p>No files to show.</p>'
    for (const [i, row] of [...$('filesList').querySelectorAll('article')].entries()) {
      const item = chosen[i]
      const move = document.createElement('button')
      move.textContent = item.collection || 'Add to collection'
      move.onclick = () => {
        const name = prompt('Collection name. Leave blank to remove.', item.collection || '')
        if (name === null) return
        item.collection = name.trim().slice(0, 60)
        write()
        draw()
      }
      row.querySelector('.cardActions').append(move)
    }
    $('exportFiles').disabled = !chosen.length
  }
  $('fileSearch').oninput = $('favorites').onchange = $('collection').onchange = draw
  $('uploadFile').onclick = () => upload(draw)
  $('saveCanvas').onclick = () => {
    keep(flatten().toDataURL(), 'Canvas')
    draw()
  }
  $('filesList').onclick = (e) => {
    if (e.target.closest('[data-act]'))
      setTimeout(() => {
        if ($('filesList')) draw()
      }, 0)
  }
  $('exportFiles').onclick = async () => {
    try {
      const archive = {},
        index = []
      if (chosen.reduce((n, f) => n + f.src.length, 0) > 100000000)
        throw Error('Filter this selection to under 75 MB before exporting.')
      for (const file of chosen) {
        const { src, ...metadata } = file
        const blob = await (await fetch(src)).blob()
        const filename = file.id + '.' + blob.type.split('/')[1]
        index.push({ ...metadata, filename })
        archive[filename] = new Uint8Array(await blob.arrayBuffer())
      }
      archive['index.json'] = strToU8(JSON.stringify(index, null, 2))
      save(
        new Blob([zipSync(archive, { level: 0 })], { type: 'application/zip' }),
        'collection.zip',
      )
    } catch (e) {
      toast(e.message)
    }
  }
  draw()
}

async function videoLibrary({ screen, db, save, signal, openVideo, toast }) {
  const list = (await get('video-library-v1', db)) || []
  if (signal.aborted || !list.length) return
  const section = document.createElement('div')
  section.innerHTML = '<h2>Videos</h2><div class="clipShelf"></div>'
  screen.querySelector('.library').append(section)
  for (const clip of list) {
    const el = document.createElement('section')
    const url = URL.createObjectURL(clip.blob)
    signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
    el.innerHTML =
      '<video controls preload="metadata" playsinline></video><b></b><div class="row"><button>Edit</button><button>Download</button><button>Delete</button></div>'
    el.querySelector('video').src = url
    el.querySelector('b').textContent = clip.name
    const [edit, download, remove] = el.querySelectorAll('button')
    edit.onclick = () => openVideo(clip.blob)
    download.onclick = () => save(clip.blob, clip.name)
    remove.onclick = async () => {
      if (!confirm('Delete this video from this browser?')) return
      try {
        await update('video-library-v1', (rows) => rows.filter((x) => x.id !== clip.id), db)
        URL.revokeObjectURL(url)
        el.remove()
      } catch (e) {
        toast(e.message)
      }
    }
    section.lastElementChild.append(el)
  }
}
