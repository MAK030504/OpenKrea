import { photos } from '../photos.js'
import { hostedImages, hostedLabel } from './hosted-images.js'
import { localName, localModels } from './model-choice.js'
import { promptWithStyle, styles } from './references.js'
import { archive } from './file-import.js'

export const aspects = ['1:1', '4:5', '5:4', '2:3', '3:2', '9:16', '16:9']
const format = 'openkrea-settings/1'
const hosted = Object.fromEntries(Object.keys(hostedImages).map((id) => [id, hostedLabel(id)]))
const models = [
  ...localModels.map((m) => m.name),
  'Custom local model',
  'Mini Pixel Art',
  ...Object.values(hosted),
]
const integer = (n, low, high) => Number.isInteger(n) && n >= low && n <= high

export function modelChoice(runner) {
  if (runner.pixel()) return 'Mini Pixel Art'
  return runner.mode() === 'comfyui' ? localName(runner.checkpoint()) : hosted[runner.mode()]
}

// Link existing files by ID. Unsaved canvases need a snapshot. The submitted
// crop is added to this private record for exact retries and excluded from ZIPs.
export function privateInputs(runner, urls, files, ids = []) {
  const refs = urls.map((src, index) => {
    const id = ids[index]
    const sample = photos.indexOf(src)
    if (sample >= 0 && (!id || (id === 'sample-' + sample && !files.some(item => item.id === id))))
      return { sample: src }
    if (id) {
      if (!files.some((item) => item.id === id && item.src === src && !item.deletedAt))
        throw Error('Restore the reference in Files or choose another picture.')
      return { id }
    }
    if (/^data:image\/(png|jpeg|webp);base64,/i.test(src)) return { snapshot: src }
    return {}
  })
  return { checkpoint: runner.checkpoint(), refs }
}

export function retryInputs(item, runner, files) {
  const { recipe, generationContext = { checkpoint: '', refs: [] } } = item
  const name = recipe.model
  if (modelChoice(runner) !== name || runner.checkpoint() !== generationContext?.checkpoint) {
    throw Error('Choose ' + name + ' first, then retry this picture.')
  }
  const refs = generationContext.refs.map((ref) => {
    if (ref.id) return files.find((f) => f.id === ref.id && !f.deletedAt)?.src
    if (photos.includes(ref.sample)) return ref.sample
    if (/^data:image\/(png|jpeg|webp);base64,/i.test(ref.snapshot)) return ref.snapshot
  })
  if (refs.length !== recipe.referenceCount || refs.some((src) => !src)) {
    throw Error('Restore the reference in Files or reuse the prompt with a new picture.')
  }
  return refs
}

// Export only named, portable fields. Imported parameters never set a provider,
// open a URL, restore a reference or start a generation.
function settings(recipe) {
  return {
    format,
    prompt: recipe.draft,
    model: recipe.model,
    style: recipe.style,
    aspect: recipe.aspect ?? null,
    seed: recipe.seed ?? null,
    quality: recipe.quality ?? null,
    ...(recipe.steps && { steps: recipe.steps }),
    referenceCount: recipe.referenceCount,
    mix: recipe.mix ?? null,
    redraw: recipe.redraw ?? null,
  }
}

export function saveSettings(save, recipe) {
  const data = JSON.stringify(settings(recipe), null, 2)
  save(new Blob([data], { type: 'application/json' }), 'settings.json')
}

export async function readSettings(file) {
  const error = Error('Choose a valid OpenKrea image settings file.')
  if (!file || file.size > 16_384) throw error
  let p
  try {
    p = JSON.parse(await file.text())
  } catch {
    throw error
  }
  const names = Object.keys(settings({}))
  if (Object.hasOwn(p || {}, 'steps')) {
    if (!['SDXL Base', 'Stable Diffusion 1.5'].includes(p.model) || ![12, 32].includes(p.steps))
      throw error
    names.push('steps')
  }
  if (
    p?.format !== format ||
    Object.keys(p).length !== names.length ||
    names.some((k) => !Object.hasOwn(p, k)) ||
    typeof p.prompt !== 'string' ||
    !models.includes(p.model) ||
    typeof p.style !== 'string' ||
    !Object.hasOwn(styles, p.style) ||
    !integer(p.referenceCount, 0, 2) ||
    (p.referenceCount
      ? !integer(p.mix, 0, 100) || !integer(p.redraw, 5, 100)
      : p.mix !== null || p.redraw !== null) ||
    (p.model === 'Z-Image Turbo'
      ? !['512', '768', '1024'].includes(p.quality)
      : p.quality !== null) ||
    (Object.values(hosted).includes(p.model)
      ? p.aspect !== null || p.seed !== null || p.referenceCount !== 0
      : !aspects.includes(p.aspect) || !integer(p.seed, 0, 2147483647)) ||
    (p.model === 'Mini Pixel Art' &&
      (p.referenceCount !== 0 || p.style !== 'No style' || p.aspect !== '1:1'))
  )
    throw error
  promptWithStyle(p.prompt, p.style)
  return { ...p, draft: p.prompt }
}

export function batchButton(items, db, save, toast) {
  const zip = document.createElement('button')
  zip.textContent = 'Download ZIP'
  zip.title = 'Download this batch without settings or references'
  zip.onclick = async () => {
    zip.disabled = true
    try {
      save(await archive(items, db, false), 'images.zip')
    } catch (error) {
      toast(error.message)
    } finally {
      zip.disabled = false
    }
  }
  return zip
}
