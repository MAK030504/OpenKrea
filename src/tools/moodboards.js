import { examples } from './gallery.js'
import { palette } from './color-samples.js'
import { Plus } from 'lucide'
import { cover, surface, loadImage } from './references.js'
import { reuseRecords, sharedRecords } from './shared-records.js'
import './moodboards.css'

const key = 'moodboards-v1'
const presets = [
  ['Still water', 1, 6, 0, 7],
  ['After midnight', 3, 9, 12, 5],
  ['Bright details', 14, 10, 2, 13],
  ['Highland paths', 15, 0, 4, 1],
  ['Window light', 11, 8, 13, 12],
  ['Cool shadows', 7, 12, 1, 6],
]
// RGB samples retain the broad placement of colors. No model or external index.
async function signature(url) {
  const ctx = surface(8, 8).getContext('2d')
  const image = await loadImage(url)
  ctx.drawImage(image, 0, 0, 8, 8)
  return ctx.getImageData(0, 0, 8, 8).data
}

export function distance(a, b) {
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += (a[i] - b[i]) ** 2
  return sum
}

export async function moodboards({
  screen,
  $,
  badge,
  ico,
  sendPrompt,
  src,
  openAsset,
  openTool,
  upload,
  assets,
  signal,
  db,
  listFiles,
  filesReady,
  toast,
  save,
  keep,
  state,
  routeData,
}) {
  await filesReady
  let boards = []
  let follow = () => {}
  const records = sharedRecords(key, db, (rows, remote) => {
    boards = reuseRecords(boards, rows)
    follow(remote)
  })
  await records.load()
  if (signal.aborted) return records.stop()
  signal.addEventListener('abort', records.stop, { once: true })
  const gallery = [...listFiles(), ...examples]
  const find = (id) => gallery.find((item) => item.id === id)
  let board = boards.find((row) => row.id === state.id) || boards[0]
  let editing = !src && !routeData && !!board
  let results = null,
    revision = 0
  const cache = new Map()
  screen.innerHTML = `
    <div class="nodeLanding boardWelcome" id="boardWelcome">
      <div class="banner">
        <div class="boardCollage" aria-hidden="true"></div>
        <h1>${badge('moodboards')}Moodboards</h1>
        <p>Collect up to 250 references on a board. Find a shared palette, compare colors and send the collection to Image or turn a short sequence into a video. Your pictures stay in this browser.</p>
        <button class="primary" id="startBoard">${ico(Plus)}Start a board</button>
      </div>
      <div class="boardStarters"><h2>Starter boards</h2><div id="boardPresets"></div></div>
    </div>
    <div class="boardStudio">
      <div class="boardHeader">
        <div class="nodeTabs"><button id="browseGallery">Images</button><button id="browseBoards">Moodboards</button></div>
        <div class="row"><button id="showPresets">Starter boards</button><button id="newBoard">New board</button></div>
      </div>
      <div class="row boardSearch">
        <input type="search" placeholder="Search gallery" aria-label="Search gallery" id="gallerySearch">
        <button id="visualSearch">Search by image</button>
        <button id="boardUpload">Upload</button><button id="addMatches">Add visible images</button>
        <button id="clearVisual" hidden>Clear match</button>
      </div>
      <div class="row boardActions">
        <select aria-label="Moodboard" id="boardList"></select>
        <input aria-label="Board name" maxlength="60" id="boardName">
        <button id="boardAdd">Add images</button>
        <button id="boardSave">Save to Files</button>
        <button id="boardDownload">Download PNG</button>
        <button id="boardMovie">Make video</button><button id="boardSend">Use in Image</button>
        <button id="boardAnalyze">Find colors</button><button id="boardDelete">Delete board</button>
      </div>
      <div id="boardColors" hidden></div><small id="boardStatus" role="status"></small><small id="boardStorage" role="status"></small>
      <div class="boardGrid"></div>
    </div>`
  const welcome = $('boardWelcome')
  welcome.hidden = !!(board || src || routeData)
  function workspace() {
    welcome.hidden = true
    screen.querySelector('.boardStudio').scrollIntoView({ block: 'start' })
  }
  const collage = screen.querySelector('.boardCollage')
  for (const i of [4, 10, 6, 3, 12, 8]) {
    const image = new Image()
    image.src = examples[i].src
    collage.append(image)
  }
  for (const [name, ...ids] of presets) {
    const button = document.createElement('button')
    const strip = document.createElement('span')
    for (const i of ids) {
      const image = new Image()
      image.alt = ''
      image.src = examples[i].src
      strip.append(image)
    }
    button.append(strip, name)
    button.onclick = () => {
      create(
        name,
        ids.map((i) => examples[i].id),
      )
      tab(true)
      workspace()
    }
    $('boardPresets').append(button)
  }
  $('startBoard').onclick = () => {
    create()
    tab(false)
    workspace()
  }
  $('showPresets').onclick = () => {
    welcome.hidden = false
    welcome.scrollIntoView({ block: 'start' })
  }
  const search = $('gallerySearch')
  const grid = screen.querySelector('.boardGrid')
  const status = $('boardStatus')
  const active = () => (board?.items || []).map(find).filter(Boolean)
  const storage = $('boardStorage')
  let write = 0
  async function persist() {
    const current = ++write
    storage.textContent = 'Saving board…'
    try {
      await records.save(boards)
      if (current === write) storage.textContent = 'Saved in this browser'
    } catch {
      if (current === write) storage.textContent = 'Could not save board. Download a copy.'
    }
  }
  function create(name = 'Board ' + (boards.length + 1), items = []) {
    welcome.hidden = true
    board = { id: crypto.randomUUID(), name, items }
    state.id = board.id
    boards.unshift(board)
    persist()
  }
  let analysis = 0
  function draw() {
    analysis++
    $('boardColors').hidden = true
    $('boardColors').replaceChildren()
    $('browseGallery').setAttribute('aria-pressed', String(!editing))
    $('browseBoards').setAttribute('aria-pressed', String(editing))
    screen.querySelector('.boardSearch').hidden = editing
    screen.querySelector('.boardActions').hidden = !editing || !board
    $('clearVisual').hidden = !results
    $('boardList').replaceChildren(...boards.map((row) => new Option(row.name, row.id)))
    if (board) {
      $('boardList').value = board.id
      $('boardName').value = board.name
    }
    const rows = editing
      ? active()
      : (results || gallery).filter((item) =>
          item.title.toLowerCase().includes(search.value.trim().toLowerCase()),
        )
    for (const id of ['boardSave', 'boardDownload', 'boardSend', 'boardMovie', 'boardAnalyze'])
      $(id).disabled = !rows.length
    status.textContent = editing
      ? !board
        ? 'Create a board to save your favorite references.'
        : rows.length
          ? rows.length + ' of 250 images'
          : 'Choose Add images to fill your board.'
      : [
          results ? 'Nearest colors first' : 'Files and examples',
          board ? 'Adding to ' + board.name : 'Add an image to start a board',
          rows.length + ' images',
        ].join(' · ')
    if (editing && board && board.items.length > rows.length)
      status.textContent +=
        ' · ' +
        (board.items.length - rows.length) +
        ' missing. Restore the originals in Files → Trash.'
    if (editing && rows.length > 16) status.textContent += ' · Video uses the first 16 images.'
    $('addMatches').disabled = !rows.length
    $('addMatches').onclick = () => {
      if (!board) create()
      const ids = new Set(board.items)
      for (const row of rows) {
        if (ids.size === 250) break
        ids.add(row.id)
      }
      board.items = [...ids]
      persist()
      tab(true)
      workspace()
    }
    grid.replaceChildren()
    rows.forEach((row, i) => {
      const item = document.createElement('article')
      item.innerHTML = '<img loading="lazy" alt=""><strong></strong><div class="row"></div>'
      item.firstChild.src = row.src
      item.querySelector('strong').textContent = row.title
      const button = (text, onClick, disabled = false) => {
        const action = document.createElement('button')
        action.textContent = text
        action.disabled = disabled
        action.onclick = onClick
        item.lastElementChild.append(action)
      }
      const added = board?.items.includes(row.id)
      button(editing ? 'Remove' : added ? 'Added ✓' : '+ Add', () => {
        if (!board) create()
        const ids = board.items
        if (added) board.items = ids.filter((id) => id !== row.id)
        else {
          if (ids.length >= 250) return toast('Start a new board for more than 250 images.')
          board.items = [...ids, row.id]
        }
        persist()
        draw()
      })
      if (editing) {
        const move = (offset) => {
          const items = [...board.items]
          items[board.items.indexOf(row.id)] = rows[i + offset].id
          items[board.items.indexOf(rows[i + offset].id)] = row.id
          board.items = items
          persist()
          draw()
        }
        button('Earlier', () => move(-1), !i)
        button('Later', () => move(1), i === rows.length - 1)
      } else button('Similar', () => match(row.src))
      button('Use', () => openAsset('image', row.src))
      grid.append(item)
    })
  }
  function tab(open) {
    editing = open
    draw()
  }
  $('browseGallery').onclick = $('boardAdd').onclick = () => tab(false)
  $('browseBoards').onclick = () => tab(true)
  $('newBoard').onclick = () => {
    create()
    tab(true)
    $('boardName').select()
  }
  $('boardList').onchange = (e) => {
    state.id = e.target.value
    board = boards.find((row) => row.id === state.id)
    draw()
  }
  $('boardName').onchange = (e) => {
    board.name = e.target.value.trim() || board.name
    persist()
    draw()
  }
  $('boardMovie').onclick = () =>
    openTool('video', {
      name: board.name,
      frames: active()
        .slice(0, 16)
        .map((row) => row.src),
    })
  $('boardDelete').onclick = () => {
    if (!confirm('Delete this board? Your images will stay in Files.')) return
    boards.splice(boards.indexOf(board), 1)
    board = boards[0]
    state.id = board?.id
    persist()
    draw()
  }
  search.value = routeData?.query || ''
  search.oninput = draw
  $('visualSearch').onclick = () => assets(match)
  $('boardUpload').onclick = () =>
    upload(() => {
      if (signal.aborted) return
      revision++
      gallery.splice(0, gallery.length, ...listFiles(), ...examples)
      results = null
      search.value = ''
      draw()
    })
  $('clearVisual').onclick = () => {
    revision++
    results = null
    draw()
  }
  async function match(url) {
    if (signal.aborted) return
    const id = ++revision
    status.textContent = 'Matching colors…'
    try {
      const target = await signature(url)
      const ranked = []
      for (const row of gallery) {
        if (signal.aborted || revision !== id) return
        if (!cache.has(row.id)) cache.set(row.id, await signature(row.src))
        ranked.push({ row, distance: distance(target, cache.get(row.id)) })
      }
      if (signal.aborted || revision !== id) return
      results = ranked.sort((a, b) => a.distance - b.distance).map((r) => r.row)
      search.value = ''
      draw()
    } catch {
      if (!signal.aborted) status.textContent = 'Could not read a gallery image.'
    }
  }
  async function exportBoard(action) {
    const tiles = active(),
      name = board.name
    const columns = Math.ceil(Math.sqrt(tiles.length)),
      rows = Math.ceil(tiles.length / columns)
    const size = Math.floor(2048 / columns)
    const canvas = surface(columns * size, rows * size)
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = '#161616'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    try {
      for (const [i, item] of tiles.entries()) {
        const image = await loadImage(item.src)
        if (signal.aborted) return
        cover(
          ctx,
          image,
          (i % columns) * size + 6,
          Math.floor(i / columns) * size + 6,
          size - 12,
          size - 12,
        )
      }
      if (action === 'download') canvas.toBlob((blob) => save(blob, 'moodboard.png'))
      if (action === 'save') {
        const file = keep(canvas.toDataURL(), name)
        gallery.unshift(file)
        toast('Saved board to Files.')
      }
      if (action === 'send') openAsset('image', canvas.toDataURL())
    } catch {
      toast('Could not render this board.')
    }
  }
  $('boardAnalyze').onclick = async () => {
    const id = ++analysis
    const rows = active()
    const columns = Math.ceil(Math.sqrt(rows.length))
    const mosaic = surface(columns * 24, Math.ceil(rows.length / columns) * 24)
    const ctx = mosaic.getContext('2d')
    const result = $('boardColors')
    result.hidden = false
    result.textContent = 'Sampling this board…'
    try {
      for (const [i, row] of rows.entries()) {
        const image = await loadImage(row.src)
        if (signal.aborted || id !== analysis) return
        cover(ctx, image, (i % columns) * 24, Math.floor(i / columns) * 24, 24, 24)
      }
      const colors = palette(mosaic)
      if (!colors.length) throw Error()
      result.replaceChildren()
      for (const color of colors) {
        const label = document.createElement('span')
        label.style.setProperty('--color', color)
        label.textContent = color
        result.append(label)
      }
      const use = document.createElement('button')
      use.textContent = 'Use palette in Image'
      use.onclick = () =>
        sendPrompt('A still life using the colors ' + colors.join(', '), mosaic.toDataURL())
      result.append(use)
    } catch {
      if (id === analysis && !signal.aborted)
        result.textContent = 'Unable to sample colors. Check the images on this board.'
    }
  }
  $('boardSave').onclick = () => exportBoard('save')
  $('boardDownload').onclick = () => exportBoard('download')
  $('boardSend').onclick = () => exportBoard('send')
  follow = (remote) => {
    if (signal.aborted) return
    board = boards.find((row) => row.id === board?.id) || boards[0]
    if (!remote) return
    const name = $('boardName')
    const typed = document.activeElement === name && name.value
    // A picture this board gained may come from a file that the other tab added.
    gallery.splice(0, gallery.length, ...listFiles(), ...examples)
    draw()
    if (typed && board) name.value = typed
  }
  draw()
  if (src) match(src)
}
