import { get, set } from 'idb-keyval'
import { sceneHistory } from './scene-history.js'
import { directedJobs } from './directed-jobs.js'
import exampleSpeech from '../../docs/runs/speech/output.wav?url'
import './directed-media.css'

const images = 'image/png,image/jpeg,image/webp'
const introductions = {
  lipsync: ['Sync speech', 'Match mouth movements in your video to a new recording.'],
  recast: ['Replace a person', 'Choose a portrait and describe who to replace in your clip.'],
  style: ['Create with a style', 'Use a trained look to make a new picture from a description.'],
}

function picker(name, title, accept, tag, id = '') {
  return `<section class="sourcePick" data-source="${name}">
    <label>${title}<input type="file" name="${name}" accept="${accept}"></label>
    <${tag} ${id ? 'id="' + id + '"' : ''} data-preview hidden ${tag === 'img' ? 'alt="Reference"' : 'controls playsinline'}>${tag === 'img' ? '' : '</' + tag + '>'}
    <div class="row"><small></small>
      ${tag === 'img' ? '<button type="button" data-files>From Files</button>' : ''}
      <button type="button" data-clear hidden>Remove</button></div>
  </section>`
}

function clipFields(lip) {
  const portrait = i => {
    const n = i || ''
    return `<fieldset data-person="${i}">
      ${picker('portrait' + n, 'Portrait ' + (i + 1), images, 'img')}
      <label>Person to replace<input name="target${n}" required maxlength="300" placeholder="The person on the left"></label>
      <label><input type="checkbox" name="portraitRights${n}" required> I have permission to upload and use this portrait.</label>
    </fieldset>`
  }
  return `${lip ? `<label>Model<select name="lipModel"><option value="lipsync-2">Sync Lipsync 2</option>
      <option value="lipsync-2-pro">Sync Lipsync 2 Pro · Higher cost</option></select></label>` :
    '<b>Kling O1 · Video edit</b><small>MP4 or MOV · 3–10 seconds · 720–2160 px per side · 24–60 fps</small>'}
    <small>Choose up to 11 MB of media in total.</small>
    <div class="sourceGrid">
      ${picker('video', 'Source video', 'video/mp4,video/quicktime' + (lip ? ',video/webm' : ''), 'video', 'faceVideo')}
      ${lip ? picker('audio', 'Speech track', 'audio/wav,audio/mpeg,audio/ogg,audio/mp4,audio/aac', 'audio', 'faceAudio') :
        '<div class="personList">' + [0, 1, 2].map(portrait).join('') + '</div>'}
    </div>
    ${lip ? `<label>When lengths differ<select name="sync">
      <option value="cut_off">Cut to the shorter track</option><option value="loop">Loop video</option>
      <option value="bounce">Play back and forth</option><option value="silence">Pad with silence</option>
      <option value="remap">Retime video</option></select></label>` :
      `<div class="row"><button type="button" data-add>Add person</button>
      <button type="button" data-remove>Remove last person</button></div>
      <label>Directions<textarea maxlength="1000" name="extra" placeholder="Keep the original background and camera movement"></textarea></label>
      <label><input type="checkbox" name="keepAudio" checked> Keep original sound</label>`}
    <label><input type="checkbox" name="rights" required> Everyone shown or heard agreed to this upload and edit.</label>`
}

function pictureFields() {
  return `<fieldset data-mode="style">
    <label>Trained style<select name="trained"><option value="">Choose a style or add a link below</option></select></label>
    <a href="#train">Train a new style ↗</a>
    <label>Style strength<input name="scale" type="range" min="1" max="150" value="100"><output></output></label>
    <details data-link><summary>Advanced · Custom FLUX weights</summary>
      <label>LoRA weights<input name="path" type="url" placeholder="https://fal.media/…"></label>
      <small>Only use a matching FLUX adapter from fal. Other model families are incompatible.</small>
    </details>
    </fieldset>
    <label>Describe the result<textarea name="description" aria-label="Prompt" required maxlength="2000" rows="3" placeholder="A blue porcelain teapot beside a sunlit lemon tree"></textarea></label>
    <div class="row" data-shape>
      <label>Shape<select name="shape"><option value="landscape_4_3">4:3</option><option value="portrait_4_3">3:4</option>
      <option value="square_hd">Square</option><option value="landscape_16_9">16:9</option><option value="portrait_16_9">9:16</option></select></label>
      <label>Format<select name="format"><option value="png">PNG</option><option value="jpeg">JPEG</option></select></label>
    </div>
    <details><summary>Advanced · Repeatability</summary><label>Seed<input type="number" name="seed" min="0" max="2147483647" placeholder="Random"></label></details>`
}

export async function directedMedia(ctx) {
  const { id, screen, db, runner, toast, assets, signal, routeData, dataURL } = ctx
  const picture = id === 'style'
  const lip = id === 'lipsync'
  const [title, intro] = introductions[id]
  const key = 'directed-draft-' + id
  screen.innerHTML = `<div class="mediaStudio directed">
    <div class="directHeader"><nav><a href="#${picture ? 'image' : 'video'}">← ${picture ? 'Image' : 'Video'}</a>
      ${picture ? '<a href="#train">Training</a>' : '<a href="#lipsync">Sync speech</a><a href="#recast">Replace a person</a>'}
      <a href="#files">Files</a></nav>
      <h1>${title}</h1><p>${intro}</p>
    </div>
    <form class="studioPanel">
      <div class="row"><button type="button" data-undo>Undo</button><button type="button" data-redo>Redo</button>
        <button type="button" data-save>Save draft</button><button type="button" data-load>Reopen draft</button>
        <button type="button" data-example>${lip ? 'Try sample speech' : 'Use example directions'}</button>
      </div>
      ${picture ? pictureFields() : clipFields(lip)}
      <small>Drafts stay in this browser. Rendering uses your paid fal account. Review the files and settings before uploading.</small>
      <div class="row"><button type="button" id="pairMedia">Set up fal</button>
        <button type="submit" class="primary">Review paid request →</button></div>
    </form><output data-note role="status"></output>
    <section class="jobList"><h2>Recent jobs</h2><div id="mediaJobs"></div></section></div>`
  const find = selector => screen.querySelector(selector)
  const form = find('form')
  const field = name => form.elements.namedItem(name)
  const note = find('[data-note]')
  const submit = directedJobs(ctx, find('#mediaJobs'))
  const inputs = [...form.querySelectorAll('input[name],select[name],textarea[name]')]
  const rights = el => /rights/i.test(el.name)
  const serial = inputs.filter(el => el.type !== 'file' && !rights(el))
  let people = 1
  let files = {}
  let jobs = []
  let history
  const urls = new Map()
  const resetRights = () => inputs.filter(rights).forEach(el => { el.checked = false })
  const fail = e => { if (!signal.aborted) note.textContent = e.message || 'Try another file.' }
  const guard = fn => async () => { try { await fn() } catch (e) { fail(e) } }
  const preview = name => {
    const input = field(name)
    const block = input.closest('[data-source]')
    const view = block.querySelector('[data-preview]')
    const file = files[name]
    input.value = ''
    if (urls.has(name)) URL.revokeObjectURL(urls.get(name))
    urls.delete(name)
    view.removeAttribute('src')
    block.querySelector('small').textContent = file?.name || ''
    view.hidden = block.querySelector('[data-clear]').hidden = !file
    if (file) {
      urls.set(name, URL.createObjectURL(file))
      view.src = urls.get(name)
    }
  }
  function draw() {
    form.querySelectorAll('[data-person]').forEach((box, i) => {
      box.disabled = box.hidden = i >= people
    })
    if (id === 'recast') {
      find('[data-add]').disabled = people === 3
      find('[data-remove]').disabled = people === 1
    }
    for (const slider of form.querySelectorAll('input[type=range]'))
      slider.nextElementSibling.value = slider.value + '%'
  }
  const read = () => ({
    people, files: { ...files },
    values: Object.fromEntries(serial.map(el => [el.name, el.type === 'checkbox' ? el.checked : el.value])),
    details: [...form.querySelectorAll('details')].map(el => el.open),
  })
  function restore(saved) {
    for (const input of serial) {
      const value = saved.values[input.name]
      if (value !== undefined) input[input.type === 'checkbox' ? 'checked' : 'value'] = value
    }
    form.querySelectorAll('details').forEach((el, i) => { el.open = !!saved.details?.[i] })
    people = saved.people
    files = { ...saved.files }
    inputs.filter(el => el.type === 'file').forEach(el => preview(el.name))
    resetRights()
    draw()
  }
  function changeFile(name, file) {
    if (signal.aborted || form.inert) return
    if (file && (!file.size || file.size > 11_000_000 || !field(name).accept.split(',').includes(file.type)))
      throw Error('Choose a supported file under 11 MB.')
    if (file) files[name] = file
    else delete files[name]
    preview(name)
    resetRights()
    history.remember()
  }
  signal.addEventListener('abort', () => urls.forEach(url => URL.revokeObjectURL(url)), { once: true })
  form.inert = true
  if (picture) {
    jobs = (await get('jobs-train', db).catch(() => []) || [])
      .filter(job => job.url && (!job.kind || job.kind === 'train'))
    if (signal.aborted) return
    jobs.forEach(job => field('trained').add(new Option(job.trigger || job.title || job.requestId, job.requestId)))
    field('trained').onchange = () => {
      const job = jobs.find(item => item.requestId === field('trained').value)
      field('path').value = job?.url || ''
      if (job?.trigger && !field('description').value.includes(job.trigger))
        field('description').value = job.trigger + ' ' + field('description').value
      find('[data-link]').open = !job
    }
    field('path').oninput = () => { field('trained').value = '' }
    if (routeData?.weights) {
      field('path').value = routeData.weights
      field('trained').value = jobs.find(job => job.url === routeData.weights)?.requestId || ''
      field('description').value = routeData.trigger ? routeData.trigger + ' ' : ''
    }
  }
  draw()
  history = sceneHistory({ undo: find('[data-undo]'), redo: find('[data-redo]'), read, restore, signal })
  form.inert = false
  form.oninput = draw
  form.onchange = e => {
    if (serial.includes(e.target)) history.remember()
  }
  for (const block of form.querySelectorAll('[data-source]')) {
    const name = block.dataset.source
    const input = field(name)
    input.onchange = guard(() => changeFile(name, input.files[0]))
    block.querySelector('[data-clear]').onclick = () => changeFile(name)
    const library = block.querySelector('[data-files]')
    if (library) library.onclick = () => assets(async url => {
      try {
        const blob = await (await fetch(url, { signal })).blob()
        changeFile(name, new File([blob], 'From Files', { type: blob.type }))
      } catch (e) { fail(e) }
    })
  }
  if (id === 'recast') {
    find('[data-add]').onclick = () => {
      people++
      resetRights()
      draw()
      history.remember()
    }
    find('[data-remove]').onclick = () => {
      people--
      field('target' + people).value = ''
      changeFile('portrait' + people)
      draw()
    }
  }
  find('[data-example]').onclick = guard(async () => {
    if (lip) {
      const wav = await (await fetch(exampleSpeech, { signal })).blob()
      changeFile('audio', new File([wav], 'Example narration.wav', { type: 'audio/wav' }))
      note.textContent = 'Sample narration added. Choose a clip you have permission to edit.'
      return
    }
    if (picture) {
      const job = jobs.find(item => item.requestId === field('trained').value)
      field('description').value = (job?.trigger ? job.trigger + ' ' : '') +
        'A blue porcelain teapot beside a sunlit lemon tree, glazed ceramic and soft shadows'
    } else {
      field('target').value = 'The speaker in the blue jacket on the left'
      field('extra').value = 'Keep the camera movement, the window light and the room unchanged.'
      resetRights()
    }
    history.remember()
  })
  find('[data-save]').onclick = guard(async () => {
    await set(key, read(), db)
    note.textContent = 'Draft saved on this device, including selected files.'
  })
  find('[data-load]').onclick = guard(async () => {
    const saved = await get(key, db)
    if (!saved) throw Error('Save a draft on this device first.')
    if (signal.aborted) return
    restore(saved)
    history.remember()
    note.textContent = 'Draft reopened. Check permissions again before uploading.'
  })
  find('#pairMedia').onclick = () => runner.pair('fal')
  form.onsubmit = async event => {
    event.preventDefault()
    if (form.inert) return
    if (!runner.hostedReady('fal')) return runner.pair('fal')
    form.inert = true
    note.textContent = 'Preparing your review…'
    try {
      const payload = { kind: id }
      const info = {}
      let summary, seconds
      if (picture) {
        const prompt = field('description').value.trim()
        if (!prompt) throw Error('Describe the picture first.')
        if (!/^https:\/\/(?:[\w-]+\.)*fal\.media\//.test(field('path').value)) {
          find('[data-link]').open = true
          throw Error('Select a trained FLUX style or add its fal.media link in Advanced.')
        }
        const job = jobs.find(item => item.url === field('path').value)
        Object.assign(payload, {
          path: field('path').value, scale: +field('scale').value / 100,
          prompt, shape: field('shape').value, format: field('format').value,
          seed: field('seed').value === '' ? undefined : +field('seed').value,
        })
        Object.assign(info, { model: 'FLUX · Trained style', styleJob: job?.requestId, scale: payload.scale })
        summary = [prompt, 'Style ' + (job?.trigger || 'from your link'), field('scale').value + '%',
          field('shape').selectedOptions[0].text, payload.format].join(' · ')
      } else {
        const selected = Object.values(files)
        if (selected.reduce((size, f) => size + f.size, 0) > 11_000_000)
          throw Error('Choose files under 11 MB combined.')
        if (!files.video) throw Error('Choose a video first.')
        const video = find('#faceVideo')
        if (!Number.isFinite(video.duration)) throw Error('Wait for the video preview or choose a playable MP4.')
        seconds = video.duration
        payload.video = await dataURL(files.video)
        payload.rights = field('rights').checked
        summary = selected.map(file => file.name).join(', ')
        if (lip) {
          if (!files.audio) throw Error('Choose a speech recording first.')
          payload.audio = await dataURL(files.audio)
          payload.lipModel = field('lipModel').value
          payload.sync = field('sync').value
          info.model = field('lipModel').selectedOptions[0].text
          summary += '\n' + field('sync').selectedOptions[0].text
          if (payload.lipModel === 'lipsync-2-pro') seconds = undefined
        } else {
          if (seconds < 3 || seconds > 10.05 || Math.min(video.videoWidth, video.videoHeight) < 720 ||
              Math.max(video.videoWidth, video.videoHeight) > 2160)
            throw Error('Choose a 3–10 second video between 720 and 2160 pixels per side.')
          payload.people = []
          for (let i = 0; i < people; i++) {
            const n = i || ''
            const portrait = files['portrait' + n]
            if (!portrait) throw Error('Select portrait ' + (i + 1) + '.')
            payload.people.push({
              target: field('target' + n).value.trim(), image: await dataURL(portrait),
              rights: field('portraitRights' + n).checked,
            })
          }
          payload.keepAudio = field('keepAudio').checked
          payload.prompt = field('extra').value
          info.model = 'Kling O1 · Video edit'
          summary += '\n' + payload.people.map(p => p.target).join(', ') + '\n' + payload.prompt +
            (payload.keepAudio ? '\nKeep sound' : '\nMute original sound')
        }
      }
      signal.throwIfAborted()
      const requestId = await submit(payload, info, summary, seconds)
      note.textContent = requestId ? 'Submitted. Check progress in Recent jobs.' : 'Cancelled before sending.'
    } catch (e) { fail(e) } finally { form.inert = false }
  }
}
