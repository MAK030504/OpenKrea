import {
  ArrowUp,
  ChevronDown,
  ImagePlus,
  Upload,
  Dices,
  Paintbrush,
  X,
  SlidersHorizontal,
} from 'lucide'
import { drawSprite } from '../local/sprite.js'
import { imageSessions } from './image-sessions.js'
import { colab } from './colab.js'
import { blendReferences, dimensions, loadImage, promptWithStyle, styles } from './references.js'

const options = (items) => items.map((name) => '<option>' + name + '</option>').join('')
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0] % 2147483648

export function imageView({
  screen,
  $,
  ico,
  cards,
  listFiles,
  db,
  state,
  runner,
  go,
  signal,
  assets,
  upload,
  keep,
  toast,
  src,
  routeData,
  openAsset,
  openTool,
  save,
}) {
  if (!state.refs)
    Object.assign(state, {
      refs: [],
      aspect: '1:1',
      style: 'No style',
      seed: '',
      count: '1',
      quality: '512',
      mix: 50,
      redraw: 60,
    })
  if (src) state.refs = [src]
  screen.innerHTML = `
    <div class="imageWorkspace">
      <dialog id="colabDialog"></dialog>
      <button id="openColab">Colab</button>
      <div class="modelbar"><button id="pickModel"><span>Model</span> <b id="currentModel"></b>${ico(ChevronDown)}</button></div>
      <div class="library imageFeed"><div id="imageSessions" aria-label="Saved sessions"></div><div id="imageHistory"></div></div>
      <div class="composer imageComposer">
        <div id="job" role="status"></div>
        <div id="referencePanel">
          <div id="references"></div>
          <button id="dropMix" title="Download reference PNG"></button>
          <div class="refSliders">
            <label id="blendControl">Blend<input id="referenceMix" type="range"><output></output></label>
            <label>Redraw<input id="referenceStrength" type="range" min="5"><output></output></label>
          </div>
          <button id="editMix">Edit mix</button>
        </div>
        <textarea id="description" placeholder="Describe an image..." aria-label="Image prompt" rows="2" maxlength="2000"></textarea>
        <div class="imageControls">
          <button id="imageModel">Choose model</button>
          <button id="pickRef" title="Current canvas, Files or examples">${ico(ImagePlus)} Image prompt</button>
          <button id="uploadRef" title="Upload reference">${ico(Upload)}</button>
          <select id="imageAspect" aria-label="Aspect ratio">${options(['1:1', '4:5', '5:4', '2:3', '3:2', '9:16', '16:9'])}</select>
          <select id="imageStyle" aria-label="Prompt style">${options(Object.keys(styles))}</select>
          <button id="drawRef" title="Sketch to image">${ico(Paintbrush)}</button>
          <button id="moreSettings" title="Seed and variations" aria-expanded="false">${ico(SlidersHorizontal)}</button>
          <button id="submit" title="Generate image">${ico(ArrowUp)}</button>
        </div>
        <div id="imageOptions" hidden>
          <label id="qualityControl" hidden>Detail<select id="imageQuality" aria-label="Image detail">
            <option value="512">Draft · 512 px</option>
            <option value="768">Full · 768 px</option>
            <option value="1024">Full · 1024 px</option>
          </select></label>
          <label>Variations<select id="imageCount">${options([1, 2, 3, 4])}</select></label>
          <label>Seed<input id="imageSeed" type="number" min="0" max="2147483647" placeholder="Random"></label>
          <button id="randomSeed" title="Shuffle seed">${ico(Dices)}</button>
          <button id="assistPrompt">Draft with Agent</button><small id="outputSize"></small>
        </div>
        <small id="styleText"></small>
        <small id="imageHint"></small>
      </div>
    </div>`
  let images = [],
    revision = 0,
    ready = false,
    busy = false
  const description = $('description')
  const pixel = () => runner.pixel()
  const local = () => runner.mode() === 'comfyui'
  const cloud = () => !local() && runner.mode() !== 'browser'
  const turbo = () => local() && runner.checkpoint() === 'Z-Image Turbo'
  const fullSize = () => turbo() && ['768', '1024'].includes(state.quality)
  const size = () =>
    pixel()
      ? { width: 16, height: 16 }
      : local()
        ? fullSize()
          ? dimensions(state.aspect, +state.quality, 16)
          : runner.localDimensions(state.aspect)
        : dimensions(state.aspect, 1024)
  const mixed = () =>
    blendReferences(images, pixel() ? dimensions(state.aspect, 1024) : size(), state.mix)
  function readSeed() {
    if (!$('imageSeed').checkValidity()) throw Error('Choose an integer from 0 to 2147483647.')
    return state.seed === '' ? randomSeed() : +state.seed
  }
  colab({
    $,
    signal,
    state,
    save,
    upload,
    go,
    readSeed,
    reference: () => {
      if (!state.refs.length) return null
      if (!ready) throw Error('Wait for the reference to load.')
      return blendReferences(images, dimensions(state.aspect, 1024), state.mix)
    },
  })
  const sessions = imageSessions(
    { $, db, listFiles, signal, toast, cards },
    (article, { title, recipe, prompt }) => {
      const reuse = document.createElement('button')
      reuse.textContent = 'Reuse prompt'
      reuse.onclick = () => {
        state.draft = description.value = prompt || recipe?.draft || title
        state.style = $('imageStyle').value = recipe?.style || 'No style'
        if (recipe) {
          state.seed = $('imageSeed').value = recipe.seed == null ? '' : String(recipe.seed)
          state.aspect = $('imageAspect').value = recipe.aspect || '1:1'
          state.quality = $('imageQuality').value = recipe.quality || '512'
          state.count = $('imageCount').value = '1'
        }
        refresh()
        description.focus()
      }
      article.querySelector('.cardActions').prepend(reuse)
      if (recipe) {
        const info = document.createElement('small')
        info.textContent = [
          recipe.pixel ? '16 × 16' : recipe.aspect,
          recipe.pixel ? 'Mini Pixel Art' : recipe.style,
          recipe.seed == null ? recipe.provider : 'Seed ' + recipe.seed,
        ]
          .filter(Boolean)
          .join(' · ')
        article.querySelector('strong').after(info)
      }
    },
  )
  function refresh() {
    const hasRefs = !!state.refs.length
    const provider = runner.mode()
    $('currentModel').textContent = pixel()
      ? 'Mini Pixel Art'
      : provider === 'browser'
        ? 'Choose model'
        : $('engine').querySelector('span').textContent
    $('pickModel').querySelector('span').hidden = provider === 'browser' && !pixel()
    $('imageModel').textContent = $('currentModel').textContent
    $('pickRef').disabled = $('uploadRef').disabled =
      state.refs.length === 2 || cloud() || pixel() || busy
    $('referencePanel').hidden = !hasRefs
    $('blendControl').hidden = state.refs.length < 2
    $('imageAspect').disabled = cloud() || pixel()
    $('qualityControl').hidden = !turbo()
    $('imageQuality').disabled = busy
    $('moreSettings').disabled = cloud()
    $('imageStyle').disabled = pixel()
    $('imageAspect').value = pixel() ? '1:1' : state.aspect
    $('imageStyle').value = pixel() ? 'No style' : state.style
    $('styleText').hidden = pixel()
    $('description').placeholder = pixel()
      ? 'A red apple with a green leaf'
      : 'Describe an image...'
    $('imageOptions').hidden = !state.options || cloud()
    $('moreSettings').setAttribute('aria-expanded', String(!$('imageOptions').hidden))
    $('styleText').textContent = styles[state.style] ? 'Adds “' + styles[state.style] + '”' : ''
    $('imageHint').textContent = pixel()
      ? hasRefs
        ? 'Remove image prompts or switch models. Mini Pixel Art uses text only.'
        : '16 × 16 · First 12 English words · Free in your browser · Up to 36 MB'
      : hasRefs && !local()
        ? 'Choose a local model or Colab for image prompts. You can also edit or download this mix.'
        : cloud()
          ? 'Text only · One paid request per confirmation'
          : local()
            ? 'Local GPU · ' +
              state.count +
              (state.count === '1' ? ' image' : ' images') +
              ' · Saved to Files'
            : 'Choose a model to generate images or open Colab to use a notebook.'
    const dims = size()
    $('outputSize').textContent =
      local() || pixel() ? dims.width + ' × ' + dims.height : 'Local model settings'
    $('submit').disabled = busy || (hasRefs && (!ready || pixel()))
    $('editMix').disabled = $('dropMix').disabled = !ready
    $('referenceMix').nextElementSibling.value = state.mix + '%'
    $('referenceStrength').nextElementSibling.value = state.redraw + '%'
    if (hasRefs && ready) $('dropMix').replaceChildren(mixed())
  }
  async function references() {
    const current = ++revision
    ready = false
    $('references').replaceChildren()
    $('dropMix').replaceChildren()
    state.refs.forEach((url, i) => {
      const button = document.createElement('button')
      button.title = 'Remove reference ' + (i + 1)
      button.innerHTML = '<img alt="">' + ico(X)
      button.firstChild.src = url
      button.onclick = () => {
        state.refs.splice(i, 1)
        references()
      }
      $('references').append(button)
    })
    refresh()
    try {
      const loaded = await Promise.all(state.refs.map(loadImage))
      if (signal.aborted || revision !== current) return
      images = loaded
      ready = true
      refresh()
    } catch {
      if (!signal.aborted && revision === current)
        toast('Remove the unreadable reference and try another image.')
    }
  }
  const add = (url) => {
    if (signal.aborted || state.refs.length >= 2) return
    state.refs.push(url)
    references()
  }
  $('pickRef').onclick = () => assets(add)
  $('uploadRef').onclick = () => upload(add)
  $('dropMix').onclick = () => mixed().toBlob((blob) => save(blob, 'reference.png'))
  $('editMix').onclick = () => openAsset('edit', mixed().toDataURL())
  description.value = state.draft || ''
  description.oninput = () => (state.draft = description.value)
  $('assistPrompt').onclick = () =>
    openTool('agent', {
      brief: description.value.trim()
        ? ('Write one concise image prompt for ' + description.value.trim()).slice(0, 2000)
        : '',
    })
  for (const [id, key] of Object.entries({
    imageStyle: 'style',
    imageAspect: 'aspect',
    imageSeed: 'seed',
    imageCount: 'count',
    imageQuality: 'quality',
    referenceMix: 'mix',
    referenceStrength: 'redraw',
  })) {
    const el = $(id)
    el.value = state[key]
    el.oninput = () => {
      state[key] = el.value
      refresh()
    }
  }
  $('randomSeed').onclick = () => (state.seed = $('imageSeed').value = String(randomSeed()))
  $('moreSettings').onclick = () => {
    state.options = !state.options
    refresh()
  }
  $('pickModel').onclick = $('imageModel').onclick = () => $('connect').click()
  $('drawRef').onclick = () => {
    $('prompt').value = state.draft || ''
    go('realtime')
  }
  window.addEventListener('enginechange', refresh, { signal })
  $('submit').onclick = async () => {
    if (busy) return
    const withImage = !!state.refs.length
    if (!local() && withImage) return runner.pair('comfyui')
    const sprite = pixel()
    if (!sprite && runner.mode() === 'browser') return $('pickModel').click()
    const draft = description.value.trim(),
      { style, aspect, redraw, count } = sprite
        ? { ...state, style: 'No style', aspect: '1:1' }
        : state
    try {
      const prompt = promptWithStyle(draft, style)
      busy = true
      refresh()
      const group = await sessions.begin()
      if (cloud()) return runner.text(prompt, { ...group, draft, style, provider: runner.mode() })
      const initial = readSeed()
      const quality = turbo() ? state.quality : undefined
      const data = { prompt, ...size() }
      if (fullSize()) data.quality = 'full'
      if (withImage) Object.assign(data, { image: mixed().toDataURL(), strength: redraw / 100 })
      for (let i = 0; i < +count; i++) {
        const seed = (initial + i) % 2147483648
        $('job').textContent = 'Generating ' + (i + 1) + ' of ' + count + ' · Seed ' + seed
        const image = sprite
          ? await drawSprite({
              prompt,
              seed,
              signal,
              onProgress(percent, label) {
                $('job').textContent =
                  label + ' · ' + percent + '% · Image ' + (i + 1) + ' of ' + count
              },
            })
          : await runner.local({ ...data, seed })
        const recipe = { ...group, draft, seed, style, aspect, pixel: sprite, quality }
        if (signal.aborted) {
          window.dispatchEvent(
            new CustomEvent('new-image', { detail: { src: image.src, title: draft, recipe } }),
          )
          return
        }
        keep(image.src, draft, 'generation', recipe)
        sessions.draw()
        $('desk').scrollTop = 0
      }
    } catch (err) {
      if (!signal.aborted) toast(err.message)
    } finally {
      if (busy && !signal.aborted) {
        $('job').textContent = ''
        busy = false
        refresh()
      }
    }
  }
  description.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault()
      $('submit').click()
    }
  }
  sessions.draw()
  references()
  if (routeData?.engine) runner.pair(routeData.engine, routeData.checkpoint)
}
