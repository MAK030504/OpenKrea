import { photos } from '../photos.js'
import { loadImage, surface } from './references.js'
import { changeRegion } from './region.js'
import './retouch.css'

export async function retouch({
  screen,
  $,
  assets,
  upload,
  openAsset,
  keep,
  save,
  toast,
  signal,
  src,
  runner,
  badge,
}) {
  const choose = (url) => {
    if (!signal.aborted) openAsset('retouch', url)
  }
  const img = await loadImage(src || photos[14])
  if (signal.aborted) return
  const fit = Math.min(1, 1536 / Math.max(img.width, img.height))
  const width = Math.max(1, Math.round(img.width * fit))
  const height = Math.max(1, Math.round(img.height * fit))
  screen.innerHTML = `
    <div class="regionDesk">
      <section class="regionArt">
        <div class="row">
          <button id="regionUpload">Upload</button><button id="regionAsset">Select asset</button>
          <small>${src ? '' : 'Example · '}${width} × ${height}</small>
        </div>
        <div class="regionStage"><canvas id="regionCanvas" width="${width}" height="${height}" aria-label="Draw a selection"></canvas></div>
        <div class="regionVersions" aria-label="Revisions"></div>
      </section>
      <section class="regionDetails">
        <h2>${badge('retouch')} Change region</h2>
        <div class="regionModes" role="group" aria-label="Selection tool">
          <button aria-pressed="true">Brush</button><button>Rectangle</button><button>Eraser</button>
        </div>
        <label>Size <input id="maskSize" type="range" min="1" max="45" value="9"></label>
        <div class="regionModes"><button id="maskUndo">Undo</button><button id="maskAll">All</button><button id="maskClear">Clear</button></div>
        <label>Effect <select id="regionEffect">
          <option>Heal</option><option>Blur</option><option>Pixelate</option>
          <option>Tint</option><option>Monochrome</option><option>AI redraw</option>
        </select></label>
        <label id="regionColorWrap">Color <input type="color" id="regionColor" value="#4285eb"></label>
        <label id="regionMixWrap">Strength <input type="range" id="regionMix" value="70" min="5" max="100"></label>
        <textarea id="regionPrompt" maxlength="2000" placeholder="Describe the replacement" rows="3"></textarea>
        <small id="regionInfo" role="status"></small>
        <button class="primary" id="applyRegion">Apply to selection</button>
        <button id="regionKeep">Save to Files</button>
        <button id="regionDownload">Download PNG</button>
        <div class="regionModes"><button id="regionEnhance">Enhance</button><button id="regionVideo">Image to video</button></div>
      </section>
    </div>`
  const stage = $('regionCanvas'),
    view = stage.getContext('2d')
  const mask = surface(width, height),
    brush = mask.getContext('2d', { willReadFrequently: true })
  const versions = [],
    strokes = []
  const fx = $('regionEffect'),
    info = $('regionInfo'),
    apply = $('applyRegion')
  let current,
    pointer,
    tool = 'Brush',
    busy = false
  function paint() {
    view.clearRect(0, 0, width, height)
    view.drawImage(current, 0, 0)
    view.globalAlpha = 0.56
    view.drawImage(mask, 0, 0)
    view.globalAlpha = 1
    $('maskUndo').disabled = strokes.length === 0
  }
  function track() {
    if (strokes.length >= 8) strokes.shift()
    strokes.push(brush.getImageData(0, 0, width, height))
  }
  function reset() {
    brush.clearRect(0, 0, width, height)
    strokes.length = 0
    paint()
  }
  function activate(canvas) {
    current = canvas
    for (const v of versions) v.btn.setAttribute('aria-pressed', String(v.canvas === current))
    reset()
  }
  function revision(canvas, name) {
    if (versions.length >= 8) versions.splice(1, 1)[0].btn.remove()
    const button = document.createElement('button')
    const preview = surface(80, 80)
    preview.getContext('2d').drawImage(canvas, 0, 0, 80, 80)
    button.append(preview, name)
    button.onclick = () => activate(canvas)
    screen.querySelector('.regionVersions').append(button)
    versions.push({ canvas, btn: button })
    activate(canvas)
    button.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }
  const first = surface(width, height)
  first.getContext('2d').drawImage(img, 0, 0, width, height)
  revision(first, 'Original')
  $('regionUpload').onclick = () => upload(choose)
  $('regionAsset').onclick = () => assets(choose)
  const buttons = screen.querySelectorAll('[aria-label="Selection tool"] button')
  for (const button of buttons)
    button.onclick = () => {
      tool = button.textContent
      $('maskSize').disabled = tool === 'Rectangle'
      for (const b of buttons) b.setAttribute('aria-pressed', String(b === button))
    }
  $('maskUndo').onclick = () => {
    if (strokes.length) brush.putImageData(strokes.pop(), 0, 0)
    paint()
  }
  $('maskClear').onclick = () => {
    track()
    brush.clearRect(0, 0, width, height)
    paint()
  }
  brush.fillStyle = brush.strokeStyle = '#ff3088'
  $('maskAll').onclick = () => {
    track()
    brush.fillRect(0, 0, width, height)
    paint()
  }
  function point(e) {
    const box = stage.getBoundingClientRect()
    return [
      ((e.clientX - box.left) * width) / box.width,
      ((e.clientY - box.top) * height) / box.height,
    ]
  }
  function stroke(e) {
    if (pointer?.id !== e.pointerId) return
    const [x, y] = point(e)
    const [a, b] = pointer.previous
    if (tool === 'Rectangle') {
      brush.putImageData(strokes.at(-1), 0, 0)
      brush.fillRect(a, b, x - a, y - b)
    } else {
      brush.globalCompositeOperation = tool === 'Eraser' ? 'destination-out' : 'source-over'
      brush.lineCap = 'round'
      brush.lineWidth = Math.max(1, (+$('maskSize').value * Math.min(width, height)) / 100)
      brush.beginPath()
      brush.moveTo(a, b)
      brush.lineTo(x === a ? x + 0.01 : x, y)
      brush.stroke()
      brush.globalCompositeOperation = 'source-over'
      pointer.previous = [x, y]
    }
    paint()
  }
  stage.onpointerdown = (e) => {
    if (pointer || busy || e.button !== 0) return
    track()
    pointer = { id: e.pointerId, previous: point(e) }
    stage.setPointerCapture(e.pointerId)
    stroke(e)
  }
  stage.onpointermove = stroke
  stage.onpointerup = (e) => stroke(e)
  stage.onlostpointercapture = (e) => {
    if (pointer?.id === e.pointerId) pointer = null
  }
  function settings() {
    const ai = fx.value === 'AI redraw'
    $('regionColorWrap').hidden = fx.value !== 'Tint'
    $('regionMixWrap').hidden = fx.value === 'Heal'
    $('regionPrompt').hidden = !ai
    apply.textContent = ai && runner.mode() !== 'comfyui' ? 'Connect ComfyUI' : 'Apply to selection'
    info.textContent = ai
      ? 'ComfyUI redraws the full image locally. Only the marked area is replaced.'
      : fx.value === 'Heal'
        ? 'Paint over a small object or text on a plain background. Heal uses nearby colors.'
        : 'Mark an area in pink, then apply the effect. Try another revision below the picture.'
  }
  window.addEventListener('enginechange', settings, { signal })
  fx.onchange = settings
  settings()
  apply.onclick = async () => {
    if (busy) return
    const effect = fx.value
    const ai = effect === 'AI redraw'
    if (ai && runner.mode() !== 'comfyui') return runner.pair('comfyui')
    if (!brush.getImageData(0, 0, width, height).data.some((v, i) => i % 4 === 3 && v))
      return toast('Paint a selection first.')
    const amount = +$('regionMix').value
    try {
      let generated
      if (ai) {
        const prompt = $('regionPrompt').value.trim()
        if (!prompt) return toast('Describe the replacement first.')
        busy = true
        screen.querySelector('.regionDesk').inert = true
        info.textContent = 'Redrawing with ComfyUI…'
        const edge = runner.localSize()
        const fit = (value) =>
          Math.max(256, Math.round((value * edge) / Math.max(width, height) / 8) * 8)
        const input = surface(fit(width), fit(height))
        input.getContext('2d').drawImage(current, 0, 0, input.width, input.height)
        generated = await runner.local({
          prompt,
          image: input.toDataURL(),
          width: input.width,
          height: input.height,
          strength: amount / 100,
        })
        if (signal.aborted) return
      }
      const output = changeRegion(current, mask, effect, amount, $('regionColor').value, generated)
      revision(output, effect)
    } catch (e) {
      if (!signal.aborted) toast(e.message)
    } finally {
      if (busy && !signal.aborted) {
        screen.querySelector('.regionDesk').inert = false
        busy = false
        settings()
      }
    }
  }
  $('regionDownload').onclick = () => current.toBlob((blob) => save(blob, 'region.png'))
  $('regionKeep').onclick = () => {
    keep(current.toDataURL(), 'Region edit')
    toast('Saved revision to Files.')
  }
  $('regionEnhance').onclick = () => openAsset('enhancer', current.toDataURL())
  $('regionVideo').onclick = () => openAsset('animate', current.toDataURL())
}
