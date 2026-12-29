import { editHistory } from './edit-history.js'
import { savePicture } from './file-import.js'
import { photos } from '../photos.js'
import { assetEntry } from './asset-entry.js'
import { colorSelection } from './color-selection.js'
import { loadImage, surface } from './references.js'
import { subjectMask } from './subject.js'
import { edgeMask, composeCutout } from './cutout.js'
import './remove.css'

async function picture(src, edge) {
  const image = await loadImage(src)
  const scale = Math.min(1, edge / Math.max(image.width, image.height))
  const canvas = surface(
    Math.max(1, Math.round(image.width * scale)),
    Math.max(1, Math.round(image.height * scale)),
  )
  canvas
    .getContext('2d', { willReadFrequently: true })
    .drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas
}

export async function removeBackground(ctx) {
  const { screen, signal, src, toast, assets, upload, openAsset, save } = ctx
  const example = photos[5]
  let source
  try {
    source = await picture(src || example, src ? 2048 : 768)
  } catch {
    if (!signal.aborted) {
      toast('Could not read that picture. Choose a different image.')
      if (src) return removeBackground({ ...ctx, src: undefined })
    }
    return
  }
  if (signal.aborted) return
  const cut = edgeMask(source)
  if (!src)
    return assetEntry(ctx, {
      title: 'Subject cutout',
      subtitle:
        'Cut out a subject against a plain background. Refine the edges and download a transparent PNG on this device.',
      detail: 'PNG, JPEG or WebP · Up to 25 MB · 2048 px longest edge',
      tip: 'The local tool selects similar colors connected to the edges. Brush over areas to remove or restore them. For a busy background, try Find subject on this device.',
      action: '<a href="#remove?provider=fal">BiRefNet · Paid ↗</a>',
      example,
      before: source,
      beforeLabel: 'Example',
      after: composeCutout(source, cut),
      afterLabel: 'Cutout',
    })
  const { width, height } = source
  screen.innerHTML = `<div class="cutoutDesk">
  <section class="cutoutStage">
    <div class="row"><button data-upload>Upload</button><button data-asset>Choose from Files</button><small>${photos.includes(src) ? 'Example · ' : ''}${width} × ${height}</small></div>
    <div class="cutoutSurface"><canvas class="cutoutCheck" aria-label="Cutout preview" width="${width}" height="${height}"></canvas></div>
    <div class="row"><button data-undo>Undo</button><button data-redo>Redo</button><button data-original>Original</button><button data-clear>Reset</button></div>
  </section>
  <section class="cutoutProps">
    <h2>Subject cutout</h2>
    <p>Tap a color to remove a plain backdrop. For a busy background, let the model find your subject.</p>
    <button data-subject>Find subject · 4.6 MB on first use</button>
    <p role="status"></p>
    <div class="cutoutModes"><button>Wand</button><button>Erase</button><button>Restore</button></div>
    <label>Tolerance<input type="range" min="0" max="110" value="42" data-tolerance></label>
    <label>Brush diameter<input type="range" min="2" max="180" value="32" data-brush></label>
    <label>Edge softness<input type="range" min="0" max="12" step=".5" value="0" data-feather></label>
    <button data-edge>Remove matching edge colors</button>
    <label>Background<select data-back><option>Transparent</option><option>White</option><option>Custom color</option><option>Picture</option></select></label>
    <input type="color" value="#e6d8c0" aria-label="Cutout background color" hidden>
    <button hidden data-photo>Choose backdrop</button>
    <div class="row"><button class="primary" data-download>Download PNG</button><button data-keep>Save to Files</button></div>
    <div class="row"><button data-edit>Open in Edit</button><button data-reference>Use in Image</button></div>
    <a href="#remove?provider=fal">Try BiRefNet · Paid ↗</a>
  </section></div>`
  const $ = (selector) => screen.querySelector(selector)
  const action = (name) => $('[data-' + name + ']')
  const canvas = $('canvas'),
    mask = cut.getContext('2d', { willReadFrequently: true })
  const palette = $('[type=color]'),
    background = action('back')
  const tools = [...screen.querySelectorAll('.cutoutModes button')]
  const choose = colorSelection()
  let mode,
    photo,
    showOriginal = false,
    stroke
  function tool(button) {
    mode = button.textContent
    for (const t of tools) t.setAttribute('aria-pressed', t === button)
    action('brush').disabled = mode === 'Wand'
  }
  for (const b of tools) b.onclick = () => tool(b)
  tool(tools[0])
  function output(target) {
    return composeCutout(
      source,
      cut,
      {
        feather: +action('feather').value,
        background: { White: '#fff', 'Custom color': palette.value, Picture: photo }[
          background.value
        ],
      },
      target,
    )
  }
  const history = editHistory(10)
  function draw() {
    if (showOriginal) {
      const g = canvas.getContext('2d')
      g.clearRect(0, 0, width, height)
      g.drawImage(source, 0, 0)
    } else output(canvas)
    action('original').setAttribute('aria-pressed', showOriginal)
    action('original').textContent = showOriginal ? 'Show cutout' : 'Original'
    action('undo').disabled = !history.hasUndo()
    action('redo').disabled = !history.hasRedo()
  }
  commit()
  function snapshot() {
    const pixels = mask.getImageData(0, 0, width, height).data
    const alpha = new Uint8Array(width * height)
    for (let i = 0; i < alpha.length; i++) alpha[i] = pixels[4 * i + 3]
    return alpha
  }
  function commit(maskChanged = true) {
    showOriginal = false
    history.push({
      alpha: maskChanged ? snapshot() : history.current().alpha,
      feather: action('feather').value,
      background: background.value,
      color: palette.value,
      photo,
    })
    changed()
  }
  function travel(direction) {
    if (stroke) return
    history[direction]()
    const state = history.current()
    const data = mask.createImageData(width, height)
    for (let i = 0; i < state.alpha.length; i++) data.data[4 * i + 3] = state.alpha[i]
    mask.putImageData(data, 0, 0)
    background.value = state.background
    palette.value = state.color
    action('feather').value = state.feather
    photo = state.photo
    updateBackground()
    changed()
  }
  action('undo').onclick = () => travel('undo')
  action('redo').onclick = () => travel('redo')
  action('original').onclick = () => {
    showOriginal = !showOriginal
    draw()
  }
  action('clear').onclick = () => {
    mask.clearRect(0, 0, width, height)
    background.value = 'Transparent'
    action('feather').value = '0'
    updateBackground()
    commit()
  }
  action('edge').onclick = () => {
    mask.clearRect(0, 0, width, height)
    mask.drawImage(edgeMask(source, +action('tolerance').value), 0, 0)
    commit()
  }
  let finding
  const button = action('subject')
  const runLabel = button.textContent
  const status = $('[role=status]')
  button.onclick = async () => {
    if (finding) return finding.abort()
    finding = new AbortController()
    const stop = () => finding.abort()
    signal.addEventListener('abort', stop, { once: true })
    const frozen = [
      $('.cutoutStage'),
      ...screen.querySelectorAll('.cutoutProps > :is(div,button,label,input)'),
    ].filter((el) => el !== button)
    for (const el of frozen) el.inert = true
    button.textContent = 'Stop'
    status.textContent = 'Preparing subject finder…'
    try {
      const next = await subjectMask(
        source,
        finding.signal,
        (message) => (status.textContent = message),
      )
      finding.signal.throwIfAborted()
      mask.clearRect(0, 0, width, height)
      mask.drawImage(next, 0, 0)
      commit()
      status.textContent = 'Subject selected. Brush over any missed details.'
    } catch (e) {
      status.textContent = finding.signal.aborted
        ? 'Stopped. Your previous mask is unchanged.'
        : e.message
    } finally {
      signal.removeEventListener('abort', stop)
      for (const el of frozen) el.inert = false
      button.textContent = runLabel
      finding = undefined
    }
  }
  function at(e) {
    const bounds = canvas.getBoundingClientRect()
    return [
      ((e.clientX - bounds.left) * width) / bounds.width,
      ((e.clientY - bounds.top) * height) / bounds.height,
    ]
  }
  function paint(e) {
    if (stroke?.id !== e.pointerId) return
    const point = at(e)
    mask.save()
    mask.globalCompositeOperation = mode === 'Restore' ? 'destination-out' : 'source-over'
    mask.lineWidth = +action('brush').value
    mask.lineCap = 'round'
    mask.beginPath()
    mask.moveTo(...stroke.point)
    mask.lineTo(...point)
    mask.stroke()
    mask.beginPath()
    mask.arc(...point, mask.lineWidth / 2, 0, Math.PI * 2)
    mask.fill()
    mask.restore()
    stroke.point = point
    draw()
  }
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || stroke) return
    showOriginal = false
    if (mode === 'Wand') {
      mask.drawImage(choose(source, at(e), +action('tolerance').value), 0, 0)
      return commit()
    }
    canvas.setPointerCapture(e.pointerId)
    stroke = { id: e.pointerId, point: at(e) }
    paint(e)
  }
  canvas.onpointermove = paint
  canvas.onpointerup =
    canvas.onpointercancel =
    canvas.onlostpointercapture =
      (e) => {
        if (e.pointerId !== stroke?.id) return
        stroke = null
        commit()
      }
  function changed() {
    showOriginal = false
    $('[role=status]').textContent = ''
    draw()
  }
  function updateBackground() {
    palette.hidden = background.value !== 'Custom color'
    action('photo').hidden = background.value !== 'Picture'
  }
  background.onchange = () => {
    if (background.value === 'Picture' && !photo) {
      // Closing the picker without a choice must leave the last real background intact.
      background.value = history.current().background
      return action('photo').click()
    }
    updateBackground()
    commit(false)
  }
  palette.oninput = action('feather').oninput = changed
  palette.onchange = action('feather').onchange = () => commit(false)
  action('photo').onclick = () =>
    assets(async (value) => {
      try {
        const next = await picture(value, 2048)
        if (signal.aborted) return
        photo = next
        background.value = 'Picture'
        updateBackground()
        commit(false)
      } catch {
        toast('Could not load the background. Choose another image.')
      }
    })
  const select = (value) => {
    if (!signal.aborted) openAsset('remove', value)
  }
  action('upload').onclick = () => upload(select)
  action('asset').onclick = () => assets(select)
  function finish(fn) {
    if (background.value === 'Picture' && !photo)
      return toast('Choose a backdrop or select Transparent.')
    fn(output())
  }
  action('keep').onclick = () =>
    finish(async c => {
      const button = action('keep')
      button.disabled = true
      try {
        await savePicture(ctx, c, 'Cutout')
        if (!signal.aborted) status.textContent = 'Saved in Files.'
      } catch (error) {
        toast(error.message)
      } finally {
        button.disabled = false
      }
    })
  action('download').onclick = () => finish((c) => c.toBlob((blob) => save(blob, 'cutout.png')))
  action('edit').onclick = () => finish((c) => openAsset('edit', c.toDataURL()))
  action('reference').onclick = () => finish((c) => openAsset('image', c.toDataURL()))
}
