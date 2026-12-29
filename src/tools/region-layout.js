import Konva from 'konva'
import { regionBoxes } from '../../runtime/adapters/region-layout.mjs'
import './region-layout.css'

// Konva owns dragging and resizing. Keep the document in the provider's normalized
// coordinates so preview resizes and a new object URL never move saved regions.
const empty = () => ({ items: [], selected: 0, side: 'from' })
const clamp = (n, max) => Math.min(max, Math.max(0, n))
const startBox = () => ({ x_min: 0.15, x_max: 0.5, y_min: 0.25, y_max: 0.6 })
const endBox = () => ({ x_min: 0.55, x_max: 0.9, y_min: 0.35, y_max: 0.7 })

export function regionLayout({ root, image, signal, changed }) {
  root.classList.add('regionLayout')
  root.innerHTML = `
    <div class="regionBar">
      <button type="button" data-add-region>Add region</button>
      <select aria-label="Selected region" data-region-list></select>
      <button type="button" data-delete-region>Delete region</button>
    </div>
    <small data-region-note></small>
    <div data-region-fields hidden>
      <label>What should happen?
        <select data-region-action>
          <option value="keep">Edit in place</option>
          <option value="move">Move or resize</option>
          <option value="remove">Remove this object</option>
          <option value="add">Place a new object</option>
        </select>
      </label>
      <label>Object name<input data-region-label maxlength="64" placeholder="vase" autocomplete="off"></label>
      <label>Describe the object<textarea data-region-description rows="2" maxlength="1000" placeholder="A tall blue vase with a gold rim"></textarea></label>
      <small data-region-hint></small>
      <label data-region-toggle>Box to adjust
        <select data-region-side>
          <option value="from">Original · amber</option>
          <option value="to">Destination · blue</option>
        </select>
      </label>
      <div class="regionPaper" data-region-paper></div>
      <details><summary>Exact position in pixels</summary>
        <div class="regionNumbers">
          <label>Left<input type="number" data-edge="x_min"></label>
          <label>Top<input type="number" data-edge="y_min"></label>
          <label>Right<input type="number" data-edge="x_max"></label>
          <label>Bottom<input type="number" data-edge="y_max"></label>
        </div>
      </details>
    </div>`
  const $ = (part) => root.querySelector('[data-region-' + part + ']')
  const add = root.querySelector('[data-add-region]')
  const del = root.querySelector('[data-delete-region]')
  const edges = [...root.querySelectorAll('[data-edge]')]
  const paper = $('paper')
  let state = empty()
  const selected = () => state.items[state.selected]
  const side = () => selected()?.action === 'move' ? state.side : selected()?.action === 'add' ? 'to' : 'from'
  const loaded = () => image.complete && image.naturalWidth > 0 && image.naturalHeight > 0
  const size = (key) => key.startsWith('x') ? image.naturalWidth : image.naturalHeight
  const stage = new Konva.Stage({ container: paper, width: 1, height: 1 })
  const layer = new Konva.Layer()
  stage.add(layer)
  function hint() {
    const name = selected().label.trim()
    $('hint').textContent = 'Drag the box or pull its handles. ' +
      (name ? 'Use <' + name + '> in your prompt to refer to this object.' : 'Give the object a name.')
  }
  function positions() {
    const box = selected()[side()]
    for (const field of edges) {
      const key = field.dataset.edge
      const pixels = (part) => Math.round(box[key[0] + '_' + part] * size(key))
      const left = key.endsWith('min')
      field.min = left ? 0 : pixels('min') + 1
      field.max = left ? pixels('max') - 1 : size(key)
      field.value = pixels(left ? 'min' : 'max')
    }
  }
  function paint() {
    if (signal.aborted || !loaded() || !selected() || !paper.clientWidth) return
    const scale = Math.min(paper.clientWidth / image.naturalWidth, 420 / image.naturalHeight)
    const width = Math.max(1, Math.floor(image.naturalWidth * scale))
    const height = Math.max(1, Math.floor(image.naturalHeight * scale))
    stage.size({ width, height })
    layer.destroyChildren()
    layer.add(new Konva.Image({ image, width, height, listening: false }))
    function rectangle(box, key, active) {
      const color = key === 'from' ? '#ffc457' : '#5bbdff'
      const rect = new Konva.Rect({
        x: box.x_min * width, y: box.y_min * height,
        width: (box.x_max - box.x_min) * width, height: (box.y_max - box.y_min) * height,
        stroke: color, strokeWidth: 2, strokeScaleEnabled: false,
        fill: active ? color + '30' : 'transparent',
        dash: active ? [] : [5, 4],
        listening: active, draggable: active,
        dragBoundFunc: (p) => ({
          x: clamp(p.x, width - rect.width() * rect.scaleX()),
          y: clamp(p.y, height - rect.height() * rect.scaleY()),
        }),
      })
      layer.add(rect)
      if (!active) return
      const handles = new Konva.Transformer({
        nodes: [rect], rotateEnabled: false, flipEnabled: false, keepRatio: false,
        ignoreStroke: true, anchorSize: 12, anchorCornerRadius: 4, borderStroke: color,
        anchorStroke: color, anchorFill: '#111',
        boundBoxFunc: (before, after) =>
          after.x < -0.001 || after.y < -0.001 ||
          after.width < Math.min(12, width) || after.height < Math.min(12, height) ||
          after.x + after.width > width + 0.001 || after.y + after.height > height + 0.001
            ? before : after,
      })
      layer.add(handles)
      rect.on('dragend transformend', () => {
        const x = rect.x(), y = rect.y()
        selected()[key] = {
          x_min: clamp(x / width, 1), x_max: clamp((x + rect.width() * rect.scaleX()) / width, 1),
          y_min: clamp(y / height, 1), y_max: clamp((y + rect.height() * rect.scaleY()) / height, 1),
        }
        positions()
        changed()
        // Finish Konva's pointer event before replacing its active transformer.
        queueMicrotask(paint)
      })
    }
    const keys = (item) => item.action === 'move' ? ['from', 'to'] : [item.action === 'add' ? 'to' : 'from']
    for (const item of state.items)
      for (const key of keys(item))
        if (item !== selected() || key !== side()) rectangle(item[key], key, false)
    rectangle(selected()[side()], side(), true)
    layer.draw()
  }
  function show() {
    if (signal.aborted) return
    const item = selected()
    add.disabled = !loaded()
    del.hidden = $('list').hidden = !item
    $('fields').hidden = !item || !loaded()
    $('note').textContent = !loaded()
      ? 'Choose a reference picture to mark regions.'
      : item ? 'Solid lines mark the box you can change.' : 'Describe or move an object in part of the picture.'
    $('list').replaceChildren(...state.items.map((entry, i) => new Option(entry.label || 'Region ' + (i + 1), i)))
    $('list').selectedIndex = state.selected
    if (!item || !loaded()) {
      layer.destroyChildren()
      layer.draw()
      return
    }
    for (const key of ['action', 'label', 'description']) $(key).value = item[key]
    $('toggle').hidden = item.action !== 'move'
    $('side').value = side()
    hint()
    positions()
    paint()
  }
  add.onclick = () => {
    let n = 1
    while (state.items.some((item) => item.label === 'obj_' + n)) n++
    state.selected = state.items.length
    state.side = 'from'
    state.items.push({ label: 'obj_' + n, description: '', action: 'keep', from: startBox(), to: endBox() })
    show()
    changed()
    $('description').focus()
  }
  del.onclick = () => {
    state.items.splice(state.selected, 1)
    state.selected = Math.max(0, Math.min(state.selected, state.items.length - 1))
    show()
    changed()
  }
  $('list').onchange = () => {
    state.selected = $('list').selectedIndex
    state.side = 'from'
    show()
  }
  $('action').onchange = () => {
    selected().action = $('action').value
    state.side = 'from'
    show()
    changed()
  }
  $('side').onchange = () => {
    state.side = $('side').value
    positions()
    paint()
  }
  for (const key of ['label', 'description']) {
    $(key).oninput = () => {
      selected()[key] = $(key).value
      if (key === 'label') {
        $('list').options[state.selected].textContent = selected().label || 'Region ' + (state.selected + 1)
        hint()
      }
    }
    $(key).onchange = () => changed()
  }
  for (const field of edges) {
    field.onchange = () => {
      const key = field.dataset.edge
      if (field.value !== '' && field.checkValidity()) {
        selected()[side()][key] = Number(field.value) / size(key)
        paint()
        changed()
      }
      positions()
    }
  }
  const resize = new ResizeObserver(paint)
  resize.observe(paper)
  image.addEventListener('load', show, { signal })
  image.addEventListener('error', show, { signal })
  const sources = new MutationObserver(show)
  sources.observe(image, { attributes: true, attributeFilter: ['src'] })
  signal.addEventListener('abort', () => {
    resize.disconnect()
    sources.disconnect()
    stage.destroy()
  }, { once: true })
  show()
  return {
    value: () => structuredClone(state),
    restore(value) {
      state = value?.items?.length ? structuredClone(value) : empty()
      show()
    },
    boxes() {
      if (state.items.length && !loaded()) throw Error('Choose a reference picture for the marked regions.')
      return regionBoxes(state.items, image.naturalWidth, image.naturalHeight)
    },
  }
}
