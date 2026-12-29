import { get, update } from 'idb-keyval'
import { kmeans, luminance, rgbToHsl, samplePixels } from '../local/vendor/fuobe/color-math.js'
import { loadImage, surface } from './references.js'

const store = 'sequence-looks-v1'

export function measureLook(rgba, light, chroma) {
  const clusters = kmeans(samplePixels(rgba), 5)
  if (!clusters.length) throw Error('Choose a picture with visible colors.')
  const mean = (measure) => clusters.reduce((sum, c) => sum + c.share * measure(c.rgb), 0)
  const colors = clusters.map((c) => c.color)
  const notes = []
  if (light) {
    const level = mean(luminance)
    notes.push(level < 88 ? 'Low-key lighting' : level > 168 ? 'Bright lighting' : 'Midtone lighting')
    notes.push(mean((rgb) => Math.abs(luminance(rgb) - level)) > 46 ? 'strong contrast' : 'soft contrast')
  }
  if (chroma) {
    const saturation = mean((rgb) => rgbToHsl(rgb)[1])
    notes.push(saturation < 0.2 ? 'muted tones' : saturation > 0.55 ? 'vivid color' : 'moderate saturation')
    const warmth = mean(([r, , b]) => r - b)
    notes.push(warmth > 14 ? 'warm cast' : warmth < -14 ? 'cool cast' : 'neutral cast')
  }
  return { colors, notes: notes.join(', ') }
}

export function lookDirections(shot) {
  const look = shot.look
  return look ? [look.notes, 'Palette ' + look.colors.join(' ')].filter(Boolean).join(', ') : ''
}

// Paint the selected palette as a color wash. Used by both preview and video export.
export function gradeFrame(ctx, width, height, look) {
  if (!look?.strength) return
  ctx.save()
  const gradient = ctx.createLinearGradient(0, height, 0, 0)
  look.colors.forEach((hex, i) => gradient.addColorStop(i / Math.max(1, look.colors.length - 1), hex))
  ctx.globalCompositeOperation = 'color'
  ctx.globalAlpha *= look.strength / 100
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
  ctx.restore()
}

export function sequenceLooks({ host, current, images, assets, upload, db, signal, toast, apply }) {
  host.innerHTML = `<summary>Look and palette <span></span></summary>
    <div class="seqTools"><button data-extract>Extract from shot</button>
      <button data-sample>Sample from Files</button><button data-sample-upload>Upload reference</button>
      <label><input type="checkbox" checked> Lighting</label><label><input type="checkbox" checked> Color</label>
    </div>
    <div class="seqTools"><select aria-label="Saved looks"></select><button data-clear-look>Remove look from shot</button></div>
    <section hidden>
      <label>Look notes<textarea maxlength="400" rows="2"></textarea></label>
      <div class="seqTools" data-swatches></div>
      <div class="seqTools"><button data-add-color>Add color</button>
        <label>Color wash <input type="range" min="0" max="100"> <output></output></label>
      </div>
      <div class="seqTools"><input aria-label="Look name" maxlength="40" placeholder="Name this look">
        <button data-save-look>Save new look</button></div>
    </section>
    <small>The wash colors the local video. The draft includes only notes and color codes from the look.</small>`
  const $ = (selector) => host.querySelector(selector)
  const list = $('select')
  const [light, chroma] = host.querySelectorAll('[type=checkbox]')
  const strength = $('[type=range]')
  const name = $('[aria-label="Look name"]')
  const notes = $('textarea')
  let saved = []
  function menu() {
    list.replaceChildren(new Option('Choose saved look…', ''), ...saved.map((l) => new Option(l.name, l.id)))
    list.value = current().look?.id || ''
  }
  get(store, db).then((looks = []) => {
    saved = looks
    menu()
  }).catch(() => toast('Could not open saved looks. Check browser storage.'))
  list.onchange = () => {
    if (list.value) set(saved.find((l) => l.id === list.value))
    else sync()
  }
  const change = (patch) => {
    apply({ ...current().look, ...patch, id: null })
    list.value = ''
  }
  function set(look) {
    apply(look)
    sync()
  }
  function sync() {
    const look = current().look
    const colors = look?.colors || []
    $('section').hidden = !look
    $('[data-clear-look]').disabled = !look
    $('summary span').textContent = look ? '· ' + (look.name || 'Custom') : ''
    menu()
    if (!look) return
    notes.value = look.notes
    name.value = look.name || ''
    strength.value = look.strength
    $('output').textContent = strength.value + '%'
    const swatches = $('[data-swatches]')
    swatches.replaceChildren()
    colors.forEach((hex, index) => {
      const cell = document.createElement('div')
      cell.innerHTML = '<input type="color"><input maxlength="7" pattern="#[a-fA-F0-9]{6}"><button>×</button>'
      const [picker, code, remove] = cell.children
      picker.value = code.value = hex
      picker.setAttribute('aria-label', 'Swatch ' + (index + 1))
      code.setAttribute('aria-label', 'Hex ' + (index + 1))
      remove.setAttribute('aria-label', 'Remove swatch ' + (index + 1))
      remove.disabled = colors.length === 1
      remove.onclick = () => set({ ...current().look, colors: current().look.colors.toSpliced(index, 1), id: null })
      picker.oninput = () => {
        code.value = picker.value
        change({ colors: current().look.colors.with(index, picker.value) })
      }
      code.onchange = () => {
        if (!/^#[a-f0-9]{6}$/i.test(code.value)) {
          code.value = picker.value
          return toast('Enter # followed by six hexadecimal digits.')
        }
        picker.value = code.value
        picker.oninput()
      }
      swatches.append(cell)
    })
    $('[data-add-color]').disabled = colors.length >= 8
  }
  async function extract(src) {
    const shot = current()
    try {
      const image = images.get(src) || await loadImage(src)
      if (signal.aborted || current() !== shot) return
      const ctx = surface(96, 96).getContext('2d')
      ctx.drawImage(image, 0, 0, 96, 96)
      const rgba = ctx.getImageData(0, 0, 96, 96).data
      set({ ...measureLook(rgba, light.checked, chroma.checked), strength: 24 })
    } catch (error) {
      toast(error.message || 'Choose a readable picture.')
    }
  }
  $('[data-extract]').onclick = () => extract(current().src)
  $('[data-sample]').onclick = () => assets(extract)
  $('[data-sample-upload]').onclick = () => upload(extract)
  $('[data-clear-look]').onclick = () => set(null)
  $('[data-add-color]').onclick = () => set({ ...current().look, colors: [...current().look.colors, '#ffffff'], id: null })
  notes.oninput = () => change({ notes: notes.value })
  name.oninput = () => {
    change({ name: name.value })
    $('summary span').textContent = '· ' + (name.value || 'Custom')
  }
  strength.oninput = () => {
    $('output').textContent = strength.value + '%'
    change({ strength: +strength.value })
  }
  $('[data-save-look]').onclick = async () => {
    if (!name.value.trim()) return toast('Name this look to save it.')
    const shot = current()
    const look = { ...shot.look, name: name.value.trim(), id: crypto.randomUUID() }
    try {
      let next
      await update(store, (list = []) => (next = [look, ...list]), db)
      saved = next
      if (!signal.aborted && current() === shot) set(look)
      toast('Look saved in this browser.')
    } catch {
      toast('Could not save this look. Check browser storage.')
    }
  }
  return sync
}
