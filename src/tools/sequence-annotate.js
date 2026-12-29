import Konva from 'konva'
import { JSUndoManager } from '../local/vendor/scene-undo.js'
import { loadImage } from './references.js'

// Store Konva shapes in source coordinates alongside a flattened copy for other tools.
export async function annotateFrame({ screen, shot, blank, signal, confirm, toast }) {
  const source = shot.annotation?.source || shot.src
  const image = blank ? null : await loadImage(source)
  if (signal.aborted) return
  const width = image?.width || 1280
  const height = image?.height || 720
  if (width * height > 24000000 || Math.max(width, height) > 8192)
    return toast('Use a frame up to 24 megapixels and 8,192 pixels per side.')
  const dialog = document.createElement('dialog')
  dialog.className = 'seqAnnotation'
  dialog.innerHTML = `<h2>Mark up this frame</h2>
    <div class="seqTools"><select aria-label="Annotation tool"><option>Pen</option><option>Arrow</option><option>Box</option><option>Text</option></select>
    <input aria-label="Mark color" type="color" value="#ff4659">
    <input type="range" aria-label="Line width" min="1" max="24" value="5">
    <input hidden aria-label="Mark text" maxlength="120" placeholder="Type then tap to place">
    <button data-step-back>Undo mark</button><button data-step-next>Redo mark</button></div>
    <div data-paper></div><small role="status"></small>
    <a hidden download="annotated-frame.png">Download frame</a>
    <div class="seqTools"><button data-discard>Cancel</button>
      <button class="primary" data-apply-marks>Use copy and save to Files</button></div>`
  screen.querySelector('.sequence').append(dialog)
  dialog.showModal()
  const $ = (s) => dialog.querySelector(s)
  const tool = $('select')
  const [color, size, text] = dialog.querySelectorAll('input')
  tool.onchange = () => (text.hidden = tool.value !== 'Text')
  const paper = $('[data-paper]')
  const scale = Math.min((dialog.clientWidth - 40) / width, (innerHeight * 0.52) / height)
  const stage = new Konva.Stage({ container: paper, width: width * scale, height: height * scale })
  stage.scale({ x: scale, y: scale })
  const layer = new Konva.Layer({ listening: false })
  layer.add(image
    ? new Konva.Image({ image, width, height })
    : new Konva.Rect({ width, height, fill: '#ffffff' }))
  const marks = new Konva.Group()
  layer.add(marks)
  stage.add(layer)
  const undo = $('[data-step-back]')
  const redo = $('[data-step-next]')
  const history = new JSUndoManager(200)
  const apply = $('[data-apply-marks]')
  const sync = () => {
    undo.disabled = !history.canUndo()
    redo.disabled = !history.canRedo()
    apply.disabled = !marks.getChildren().length
    layer.draw()
  }
  function remember(shape) {
    history.record(() => marks.add(shape), () => shape.remove())
    sync()
  }
  if (shot.annotation?.blank === blank)
    for (const saved of shot.annotation.shapes) {
      const shape = Konva.Node.create(saved)
      marks.add(shape)
      remember(shape)
    }
  undo.onclick = () => { history.undo(); sync() }
  redo.onclick = () => { history.redo(); sync() }
  let drawing
  stage.on('pointerdown', ({ evt }) => {
    if (drawing) return
    const { x, y } = stage.getRelativePointerPosition()
    const stroke = color.value
    const strokeWidth = +size.value / scale
    const line = { points: [x, y, x, y], stroke, strokeWidth, lineCap: 'round', lineJoin: 'round' }
    if (tool.value === 'Text') {
      if (!text.value.trim()) return text.focus()
      const shape = new Konva.Text({ x, y, text: text.value, fontSize: Math.max(18 / scale, strokeWidth * 4), fill: stroke })
      marks.add(shape)
      return remember(shape)
    }
    evt.target.setPointerCapture?.(evt.pointerId)
    drawing = tool.value === 'Arrow'
      ? new Konva.Arrow({ ...line, fill: stroke, pointerLength: strokeWidth * 3, pointerWidth: strokeWidth * 3 })
      : tool.value === 'Box' ? new Konva.Rect({ x, y, stroke, strokeWidth }) : new Konva.Line(line)
    marks.add(drawing)
  })
  stage.on('pointermove', () => {
    if (!drawing) return
    const { x, y } = stage.getRelativePointerPosition()
    if (drawing instanceof Konva.Rect)
      drawing.size({ width: x - drawing.x(), height: y - drawing.y() })
    else if (drawing instanceof Konva.Arrow)
      drawing.points([...drawing.points().slice(0, 2), x, y])
    else drawing.points([...drawing.points(), x, y])
  })
  stage.on('pointerup pointercancel', () => {
    if (drawing) remember(drawing)
    drawing = null
  })
  sync()
  const status = $('[role=status]')
  const download = $('a[download]')
  layer.on('draw', () => {
    if (!download.hidden) {
      download.hidden = true
      download.removeAttribute('href')
    }
  })
  dialog.oncancel = event => { if (dialog.inert) event.preventDefault() }
  apply.onclick = async () => {
    dialog.inert = true
    status.textContent = 'Saving frame…'
    let src
    try {
      src = stage.toDataURL({ pixelRatio: 1 / scale, width: width * scale, height: height * scale })
      if (src === 'data:,') throw Error('Could not save this frame. Try a smaller image.')
      await confirm(src, { source, blank, shapes: marks.getChildren().map((s) => s.toJSON()) })
      dialog.close()
    } catch (error) {
      status.textContent = error.message || 'Could not save this frame. Try a smaller image.'
      if (src?.startsWith('data:image/png')) {
        download.href = src
        download.hidden = false
      }
    } finally {
      dialog.inert = false
    }
  }
  $('[data-discard]').onclick = () => dialog.close()
  const close = () => dialog.close()
  signal.addEventListener('abort', close, { once: true })
  dialog.onclose = () => {
    signal.removeEventListener('abort', close)
    stage.destroy()
    dialog.remove()
  }
}
