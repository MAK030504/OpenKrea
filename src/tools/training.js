import './training.css'
import { del, get, set, update } from 'idb-keyval'
import { sceneHistory } from './scene-history.js'
import { datasetZip, freshSet, validateSet } from './training-data.js'
import { trainingJobs } from './training-jobs.js'

const versionsKey = 'training-versions-v1'
const versionKey = (id) => 'training-project-' + id

export function training(ctx) {
  const { $, form, open, db, runner, toast, save, signal, dataURL } = ctx
  form.classList.add('trainingEditor')
  form.innerHTML = `<fieldset>
    <div class="row"><b>FLUX · Image style</b><span class="space"></span>
      <button type="button" id="undoTraining">Undo</button><button type="button" id="redoTraining">Redo</button></div>
    <label>Style name<input name="title" required maxlength="64"></label>
    <label>Trigger word<input required name="trigger" pattern="[a-zA-Z0-9_]{2,32}" maxlength="32"></label>
    <small>Choose a short, unique word to bring this style into future prompts.</small>
    <b>Training pictures</b>
    <small>3–30 PNG, JPEG or WebP pictures · 10 MB total. Each new selection replaces the set.</small>
    <input type="file" name="dataset" aria-label="Choose training pictures" accept="image/png,image/jpeg,image/webp" multiple>
    <output id="trainingCount"></output><div class="trainingSet"></div>
    <details><summary>Advanced</summary>
      <label>Training steps<select name="steps"><option>500</option><option>1000</option><option>1500</option></select></label>
      <small>More steps can raise the cost. Leave captions empty to teach the style with the trigger word alone.</small>
    </details>
    <div class="row"><button type="button" id="saveTraining">Save version</button>
      <button type="button" id="zipDataset">Export dataset ZIP</button>
      <button type="button" id="clearTraining">New set</button></div>
    <small>Versions include all media and captions in this browser. Training also saves a version.</small>
    <label><input type="checkbox" name="rights" required> I have permission to upload and train on all these files.</label>
    <small>Training needs your paid fal account. The files and captions leave this device only after confirmation.</small>
    <button class="primary" type="submit">Review paid training →</button>
    <button type="button" id="pairMedia">Set up fal</button>
    </fieldset><output role="status" id="trainingStatus"></output>`
  const field = (name) => form.elements.namedItem(name)
  const grid = form.querySelector('.trainingSet')
  const status = $('trainingStatus')
  const versions = document.createElement('section')
  versions.className = 'jobList'
  form.after(versions)
  let items = []
  const urls = []
  const clearPreviews = () => urls.splice(0).forEach((url) => URL.revokeObjectURL(url))
  signal.addEventListener('abort', clearPreviews, { once: true })
  function read() {
    return {
      model: 'flux',
      title: field('title').value,
      trigger: field('trigger').value,
      steps: +field('steps').value,
      items,
    }
  }
  function restore(project) {
    for (const key of ['title', 'trigger', 'steps']) field(key).value = project[key]
    items = project.items
    field('dataset').value = ''
    field('rights').checked = false
    status.textContent = ''
    render()
  }
  function render() {
    clearPreviews()
    grid.replaceChildren()
    const bytes = items.reduce((n, { file }) => n + file.size, 0)
    $('trainingCount').textContent = items.length + ' files · ' + (bytes / 1e6).toFixed(2) + ' MB'
    items.forEach(({ file, caption }, index) => {
      const figure = document.createElement('figure')
      const preview = document.createElement('img')
      preview.alt = 'Training picture ' + (index + 1)
      preview.src = URL.createObjectURL(file)
      urls.push(preview.src)
      const label = document.createElement('figcaption')
      label.textContent = file.name
      const input = document.createElement('textarea')
      input.setAttribute('aria-label', 'Caption ' + (index + 1))
      input.maxLength = 500
      input.placeholder = 'Describe the subject, e.g. a blue teapot by a window.'
      input.value = caption
      input.oninput = () => {
        items = items.map((item, i) => i === index ? { ...item, caption: input.value } : item)
      }
      input.onchange = () => history.remember()
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.textContent = 'Remove'
      remove.onclick = () => replace({ ...read(), items: items.filter((_, i) => i !== index) })
      figure.append(preview, label, input, remove)
      grid.append(figure)
    })
  }
  restore(freshSet())
  const history = sceneHistory({ read, restore, signal, undo: $('undoTraining'), redo: $('redoTraining') })
  const replace = (project) => {
    restore(project)
    history.remember()
  }
  for (const name of ['title', 'trigger', 'steps']) field(name).onchange = () => history.remember()
  $('clearTraining').onclick = () => replace(freshSet())
  $('pairMedia').onclick = () => runner.pair('fal')

  function guard(fn) {
    return async (event) => {
      event.preventDefault()
      const controls = form.querySelector('fieldset')
      if (controls.disabled) return
      controls.disabled = true
      try {
        await fn()
      } catch (error) {
        if (!signal.aborted) toast(status.textContent = error.message)
      } finally {
        controls.disabled = false
      }
    }
  }
  field('dataset').onchange = guard(async () => {
    field('rights').checked = false
    const files = Array.from(field('dataset').files)
    field('dataset').value = ''
    if (!files.length) return
    const next = { ...read(), items: files.map((file) => ({ file, caption: '' })) }
    validateSet(next, true)
    status.textContent = 'Checking pictures…'
    for (const file of files) {
      signal.throwIfAborted()
      const bitmap = await createImageBitmap(file).catch(() => {
        throw Error('Cannot read ' + file.name + '. Choose another file.')
      })
      bitmap.close()
    }
    if (!signal.aborted) replace(next)
  })

  async function showVersions() {
    const saved = await get(versionsKey, db) || []
    if (signal.aborted) return
    versions.replaceChildren()
    if (!saved.length) return
    const panel = document.createElement('div')
    panel.className = 'studioPanel trainingVersion'
    panel.innerHTML = '<h3>Saved versions</h3>'
    for (const entry of saved) {
      const row = document.createElement('div')
      row.className = 'row'
      const title = document.createElement('small')
      title.textContent = [entry.title, entry.count + ' files', new Date(entry.created).toLocaleString()].join(' · ')
      const load = document.createElement('button')
      load.textContent = 'Reopen'
      load.onclick = guard(() => reopen(entry.id))
      const remove = document.createElement('button')
      remove.textContent = 'Delete version'
      remove.onclick = guard(async () => {
        if (!confirm('Remove this saved version and its files? Jobs remain in history.')) return
        await del(versionKey(entry.id), db)
        await update(versionsKey, (all) => all.filter((v) => v.id !== entry.id), db)
        await showVersions()
      })
      row.append(title, load, remove)
      panel.append(row)
    }
    versions.append(panel)
  }
  async function reopen(id) {
    const project = await get(versionKey(id), db)
    if (!project) throw Error('This version has been removed. Choose the files again.')
    if (signal.aborted) return
    open()
    replace(project)
    form.scrollIntoView({ block: 'start' })
    status.textContent = 'Version restored. Review it before starting a new job.'
  }
  async function saveVersion(project) {
    const id = crypto.randomUUID()
    const entry = { id, title: project.title, count: project.items.length, created: Date.now() }
    try {
      await set(versionKey(id), project, db)
      await update(versionsKey, (all = []) => [entry, ...all], db)
    } catch {
      await del(versionKey(id), db).catch(() => {})
      throw Error('Could not save a version. Free browser storage or export a ZIP.')
    }
    await showVersions()
    return id
  }
  const jobs = trainingJobs(ctx, reopen)
  $('saveTraining').onclick = guard(async () => {
    const project = read()
    validateSet(project, true)
    await saveVersion(project)
    status.textContent = 'Version saved in this browser.'
  })
  const pack = (project, exporting) => datasetZip(project, {
    signal, exporting,
    progress: (index, total) => status.textContent = 'Packing file ' + index + ' of ' + total,
  })
  $('zipDataset').onclick = guard(async () => {
    const { blob } = await pack(read(), true)
    save(blob, 'training.zip')
    status.textContent = 'ZIP ready with original files, captions and settings.'
  })
  form.onsubmit = guard(async () => {
    const project = read()
    validateSet(project)
    if (!runner.hostedReady('fal')) return runner.pair('fal')
    if (!field('rights').checked) throw Error('Confirm permission to train on this set.')
    if (!confirm('Send ' + project.items.length + ' pictures, captions and trigger “' + project.trigger +
        '” to fal for ' + project.steps + ' FLUX training steps? This is a paid request. The exact fee is unknown.')) return
    const version = await saveVersion(project)
    const { blob, captions } = await pack(project, false)
    const source = await dataURL(blob)
    signal.throwIfAborted()
    status.textContent = 'Sending this set to fal…'
    const { trigger, steps, title } = project
    const receipt = await jobs.submit({ kind: 'train', source, captions, trigger, steps, rights: true },
      { version, title, trigger, steps })
    status.textContent = 'Submitted · ' + receipt.requestId
    field('rights').checked = false
  })
  return Promise.all([jobs.refresh(), showVersions()])
}
