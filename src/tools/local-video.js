import { update } from 'idb-keyval'
import { loadImage } from './references.js'
import { clipSound } from './clip-sound.js'
import { mountVideoDirection } from './video-direction.js'
import { videoContinuation } from './video-continuation.js'
import { readMovie } from './movie-reader.js'

const sizes = { '16:9': '512 × 288', '9:16': '288 × 512', '1:1': '384 × 384' }
const jobKey = 'openkrea-local-clip'
const validId = (id) => typeof id === 'string' && /^[\w-]{1,128}$/.test(id)

async function referenceFrame(src) {
  const image = await loadImage(src)
  // Leave room for three frames and a stereo soundtrack in the launcher's
  // 16 MiB JSON request, including base64 overhead.
  const scale = Math.min(1, 896 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
  const frame = canvas.toDataURL('image/png')
  if (frame.length < 4_600_000) return frame
  return canvas.toDataURL('image/jpeg', 0.94)
}

// Keep only a runner-issued job handle across reloads. Reference images and
// prompt drafts remain in memory and are only sent on an explicit Generate.
export function localVideo(
  { $, runner, signal, state, assets, upload, save, openTool, openVideo, db, screen, routeData },
  { menu, prompt },
) {
  const modelButton = document.createElement('button')
  modelButton.innerHTML =
    '<b>Wan 2.1 VACE · 1.3B</b><small>Free · On this computer · Text or a reference</small>'
  menu?.querySelector(':scope > button').after(modelButton)
  const dialog = document.createElement('dialog')
  dialog.className = 'localClip'
  dialog.setAttribute('aria-labelledby', 'clipTitle')
  dialog.innerHTML = `<header><h2 id="clipTitle">Make a local video</h2><button aria-label="Close local video" data-close>×</button></header>
    <small data-model>Wan 2.1 VACE · 1.3B · Apache 2.0 · MP4</small>
    <form><fieldset>
      <label>Describe the movement<textarea name="prompt" maxlength="2000" required rows="3" placeholder="A paper boat drifts across a quiet pond"></textarea></label>
      <div class="row"><button type="button" data-example>Try a paper boat prompt</button></div>
      <label data-motion hidden>Subject movement<input name="motion" maxlength="240" placeholder="The boat turns and tilts to the left."></label>
      <div class="clipFields">
        <label>Shape<select name="ratio"><option>16:9</option><option>9:16</option><option>1:1</option></select></label>
        <label>Seconds<select name="seconds"><option>3</option><option>4</option><option>5</option></select></label>
        <label>Seed<input name="seed" type="number" min="0" max="2147483647" placeholder="Random"></label>
      </div>
      <div class="row"><img hidden alt="Reference preview"><button type="button" data-file>Choose image</button><button type="button" data-upload>Upload</button><button type="button" data-remove hidden>Remove</button></div>
      <small data-guidance>Optional picture. Check this computer to see how it will be used.</small>
      <div class="clipGuides" data-frames hidden>
        <label data-lock><input type="checkbox" name="lock">Use the picture as the first frame</label>
        <div class="row" data-middle><b>Middle</b><button type="button">Files</button><button type="button">Upload</button><button type="button" hidden>Remove</button></div>
        <label data-time hidden>Middle picture time (s)<input type="number" name="at" required min="0.25" step="0.25" value="1.5" max="2.75"></label>
        <div class="row" data-end><b>End</b><button type="button">Files</button><button type="button">Upload</button><button type="button" hidden>Remove</button></div>
        <small>Pictures are cropped to fit. Adding a middle or end picture also fixes the starting picture in place if you chose one.</small>
      </div>
      <details data-sound hidden></details>
      <details data-settings hidden>
        <summary>Advanced</summary>
        <div class="clipFields">
          <label>Steps<input name="steps" type="number" min="8" max="40" value="22"></label>
          <label>Guidance<input name="guidance" type="number" step="0.5" min="1" max="10" value="5"></label>
        </div>
        <small>More steps take longer. Higher guidance follows the prompt more closely.</small>
        <label>What to avoid<input name="avoid" maxlength="500" placeholder="Use the model defaults"></label>
      </details>
    </fieldset>
    <small data-memory hidden role="alert">Keep this page open. Your browser cannot remember this job after a reload.</small>
    <p role="status" aria-live="polite"></p><progress max="100" hidden></progress>
    <div class="row"><button class="primary" data-run hidden>Generate</button>
      <button type="button" class="primary" data-install hidden></button>
      <button type="button" data-stop hidden>Stop</button>
      <button type="button" data-check>Check again</button>
      <a data-setup hidden target="_blank" rel="noopener noreferrer">Get the local app ↗</a>
    </div></form>
    <section hidden><video playsinline controls preload="metadata"></video>
      <div class="row"><button data-save>Save to Files</button><button data-edit>Edit video</button><button data-download>Download MP4</button></div>
    </section>`
  screen.append(dialog)
  const find = (name) => dialog.querySelector('[data-' + name + ']')
  const form = dialog.querySelector('form')
  const fields = form.elements
  const middleTime = fields.namedItem('at')
  const fieldset = dialog.querySelector('fieldset')
  const preview = dialog.querySelector('img')
  const progress = dialog.querySelector('progress')
  const status = dialog.querySelector('[role=status]')
  const result = dialog.querySelector('section')
  const player = result.querySelector('video')
  const run = find('run'),
    check = find('check'),
    install = find('install'),
    stop = find('stop')
  const draft = (state.localClip ??= { ratio: '16:9', seconds: '3', seed: '' })
  const keys = ['ratio', 'seconds', 'seed', 'steps', 'guidance', 'avoid', 'motion', 'at']
  for (const key of keys) if (draft[key] != null) fields.namedItem(key).value = draft[key]
  fields.lock.checked = draft.lock !== false
  try {
    const id = sessionStorage.getItem(jobKey)
    if (validId(id)) draft.id = id
  } catch {
    find('memory').hidden = false
  }
  function job(id) {
    draft.id = id
    try {
      if (id) sessionStorage.setItem(jobKey, id)
      else sessionStorage.removeItem(jobKey)
      find('memory').hidden = true
    } catch {
      find('memory').hidden = !id
    }
  }
  const note = (message) => {
    status.textContent = message
  }
  let supportsPicture = true,
    supportsKeyframes = false,
    requiresLock = false,
    supportsAudio = false,
    supportsControls = false,
    timer,
    revision = 0,
    imageVersion = 0,
    objectURL
  const active = (id) => dialog.open && !signal.aborted && id === revision
  const sound = clipSound({ host: find('sound'), draft, runner, signal, note, dialog, run })
  const getFrames = () => ({ start: draft.frame, middle: draft.middle, end: draft.end })
  const direction = mountVideoDirection({
    prompt, menu, db, signal, dialog, state, note, assets, upload, getFrames, choose, setPicture,
    updateForm, open, draft, supportsPicture: () => supportsPicture, supportsKeyframes: () => supportsKeyframes,
  })
  videoContinuation({ $, runner, signal, state, save, openTool, openVideo, db, screen, toast: note }, {
    menu, prompt, result, draft, dialog, supportsKeyframes: () => supportsKeyframes,
    chooseStart: async (src) => {
      setPicture(undefined, 'middle')
      setPicture(undefined, 'end')
      fields.lock.checked = draft.lock = true
      await choose(src)
      dialog.scrollTop = 0
    },
  })
  find('example').onclick = () => {
    fields.prompt.value = 'A folded paper boat drifts past reeds in the golden light of morning.'
    fields.prompt.dispatchEvent(new Event('input', { bubbles: true }))
  }
  function updateForm() {
    state.videoPrompt = prompt.value = fields.namedItem('prompt').value
    const previous = draft.seconds
    middleTime.max = String(+fields.seconds.value - 0.25)
    if (+middleTime.value > +middleTime.max) middleTime.value = middleTime.max
    for (const key of keys) draft[key] = fields.namedItem(key).value
    draft.lock = fields.lock.checked
    if (previous !== draft.seconds) sound.resize()
    run.textContent = 'Generate · ' + sizes[draft.ratio]
  }
  form.oninput = updateForm
  function setPicture(frame, key = 'start') {
    if (key === 'start') {
      draft.frame = frame
      preview.hidden = find('remove').hidden = !frame
      if (frame) preview.src = frame
      else preview.removeAttribute('src')
    } else {
      draft[key] = frame
      const host = find(key)
      host.querySelector('img')?.remove()
      host.lastElementChild.hidden = !frame
      if (frame) {
        const img = new Image()
        img.src = frame
        img.alt = key === 'middle' ? 'Middle picture' : 'End picture'
        host.prepend(img)
      }
    }
    find('time').hidden = middleTime.disabled = !draft.middle
    find('lock').hidden = requiresLock || !supportsKeyframes || !draft.frame || !!draft.middle || !!draft.end
    direction.changed()
  }
  async function choose(src, key = 'start') {
    const version = ++imageVersion
    fieldset.disabled = run.disabled = true
    try {
      const frame = await referenceFrame(src)
      if (version === imageVersion && !signal.aborted) setPicture(frame, key)
    } catch {
      note('Choose a smaller PNG, JPEG or WebP image.')
    } finally {
      if (version === imageVersion) {
        fieldset.disabled = !!draft.id
        run.disabled = false
      }
    }
  }
  find('file').onclick = () => assets((src) => choose(src))
  find('upload').onclick = () => upload((src) => choose(src))
  find('remove').onclick = () => setPicture()
  for (const key of ['middle', 'end']) {
    const [files, add, remove] = find(key).querySelectorAll('button')
    files.onclick = () => assets((src) => choose(src, key))
    add.onclick = () => upload((src) => choose(src, key))
    remove.onclick = () => setPicture(undefined, key)
  }
  find('setup').href = $('getLocal').href
  function buttons(mode) {
    clearTimeout(timer)
    const rendering = mode === 'running'
    const busy = rendering || mode === 'sending' || mode === 'installing' || mode === 'checking'
    fieldset.disabled = rendering || mode === 'sending' || !!draft.id
    run.hidden = mode !== 'ready'
    stop.hidden = !draft.id
    stop.disabled = mode === 'stopping'
    check.hidden = busy || mode === 'stopping'
    install.hidden = mode !== 'available'
    find('setup').hidden = mode !== 'offline'
    progress.hidden = !busy
    progress.removeAttribute('value')
  }
  function release() {
    if (objectURL) URL.revokeObjectURL(objectURL)
    objectURL = undefined
    player.removeAttribute('src')
    result.hidden = true
  }
  function showClip() {
    release()
    objectURL = URL.createObjectURL(draft.clip)
    player.src = objectURL
    result.hidden = false
    find('save').disabled = !!draft.saved
  }
  function retry(message) {
    buttons('retry')
    note(message)
  }
  async function inspect(watch = false) {
    const current = ++revision
    if (draft.id) return poll(current)
    if (draft.sending) {
      buttons('sending')
      note('Waiting for the local video job…')
      timer = setTimeout(() => inspect(), 650)
      return
    }
    buttons('checking')
    note('Checking this computer…')
    try {
      const device = await runner.videoRequest(null, signal)
      if (!active(current)) return
      if (device.installing) {
        buttons('installing')
        progress.value = Math.min(100, Math.max(0, device.progress || 0))
        const wan = watch || device.installingModel === 'wan-t2v'
        note(
          (wan ? 'Downloading Wan' : 'Waiting for the current download') +
            ' · ' +
            Math.round(progress.value) +
            '%',
        )
        timer = setTimeout(() => inspect(watch), 1500)
        return
      }
      const model = await runner.videoRequest({ action: 'inspect' }, signal)
      if (!active(current)) return
      if (model.model !== 'wan-t2v' || model.license !== 'Apache-2.0')
        throw Error('Update the local app.')
      supportsPicture = model.supportsReference !== false
      supportsKeyframes = model.supportsKeyframes === true
      requiresLock = model.referenceMode === 'first-frame'
      find('lock').hidden = requiresLock || !supportsKeyframes || !draft.frame || !!draft.middle || !!draft.end
      supportsAudio = model.supportsAudio === true
      supportsControls = model.supportsControls === true
      find('frames').hidden = !supportsKeyframes && !draft.middle && !draft.end
      for (const key of ['middle', 'end']) {
        const [files, add] = find(key).querySelectorAll('button')
        files.disabled = add.disabled = !supportsKeyframes
      }
      find('sound').hidden = !supportsAudio && (!draft.soundMode || draft.soundMode === 'silent')
      find('motion').hidden = find('settings').hidden = !supportsControls
      find('file').disabled = find('upload').disabled = !supportsPicture
      find('guidance').textContent = !supportsPicture
        ? 'Text only. Update ComfyUI to add a picture, or remove the picture to continue.'
        : supportsKeyframes
          ? 'Choose a starting picture, add another moment or just use words.'
          : model.referenceMode === 'first-frame'
          ? 'Add a picture to set the opening frame. It will be cropped to fit the selected shape.'
          : 'An optional picture guides the scene. The first frame may look different.'
      find('model').textContent = model.name + ' · Apache 2.0 · ' + (supportsAudio ? 'MP4 with optional sound' : 'Silent MP4')
      buttons(model.ready ? 'ready' : model.canInstall ? 'available' : 'retry')
      if (model.canInstall) install.textContent = 'Download ' + model.gb + ' GB'
      note(
        model.ready
          ? 'Ready. Your words and files stay on this computer.'
          : watch && device.error
            ? 'Download stopped. Check free space and your connection, then retry.'
            : model.reason || 'Open the local app and check again.',
      )
    } catch {
      if (!active(current)) return
      buttons('offline')
      note('Open the latest local app on this computer, then return to Video.')
    }
  }
  install.onclick = async () => {
    const current = ++revision
    buttons('installing')
    note('Starting download…')
    try {
      await runner.videoRequest({ action: 'install' })
      if (active(current)) await inspect(true)
    } catch {
      if (active(current)) retry('The download could not start. Check free space and try again.')
    }
  }
  async function poll(current) {
    buttons('running')
    note('Rendering on this computer. You can close this panel and return to it.')
    const id = draft.id
    try {
      const response = await runner.videoRequest({ action: 'status', id }, signal)
      if (!active(current) || id !== draft.id) return
      if (response.state === 'pending') {
        if (response.stage === 'queued') note('Your clip is waiting for the local model.')
        if (response.stage === 'checking') note('Looking for your clip in the local queue…')
        timer = setTimeout(() => poll(current), 1800)
        return
      }
      if (response.state === 'failed') {
        job()
        buttons('ready')
        note(response.reason || 'The clip failed. Try a shorter clip.')
        return
      }
      if (response.state !== 'completed' || !response.video?.startsWith('data:video/mp4;base64,')) {
        job()
        return retry('The app did not return a playable MP4. Check again.')
      }
      const clip = await (await fetch(response.video)).blob()
      if (!active(current) || id !== draft.id) return
      note('Checking playback…')
      try {
        const movie = await readMovie(clip, signal)
        try {
          await movie.seek(Math.min(0.1, movie.duration / 2))
          if (response.hasSoundtrack) {
            const context = new OfflineAudioContext(2, 1, 48000)
            const decoded = await context.decodeAudioData(await clip.arrayBuffer())
            if (Math.abs(decoded.duration - movie.duration) > 0.2) throw Error('Audio duration differs.')
          }
        } finally {
          movie.close()
        }
      } catch {
        if (!active(current) || id !== draft.id) return
        job()
        return retry('Playback failed. Check the saved MP4 in ComfyUI or try a different browser.')
      }
      if (!active(current) || id !== draft.id) return
      draft.clip = clip
      draft.direction = draft.pendingDirection
      draft.name = 'OpenKrea-Wan-' + Date.now() + '.mp4'
      draft.saved = false
      draft.savedId = undefined
      job()
      showClip()
      result.scrollIntoView({ block: 'nearest' })
      buttons('ready')
      note('Ready. Save the clip to keep it in Files.')
    } catch (error) {
      if (!active(current)) return
      if (/same studio session/i.test(error.message)) job()
      retry(
        draft.id
          ? 'The connection stopped. Check again to recover this clip.'
          : 'The previous session ended. Check again to start a new clip.',
      )
    }
  }
  stop.onclick = async () => {
    const current = ++revision
    buttons('stopping')
    note('Stopping this clip…')
    try {
      const response = await runner.videoRequest({ action: 'cancel', id: draft.id })
      if (response.state !== 'cancelled') throw Error('Still running')
      job()
      if (active(current)) {
        buttons('ready')
        note('Stopped. You can edit the prompt and try again.')
      }
    } catch {
      if (active(current))
        retry('Could not stop this clip. Check its progress or stop it in the local video queue.')
    }
  }
  form.onsubmit = async (event) => {
    event.preventDefault()
    if (run.hidden || run.disabled || draft.id || draft.sending) return
    updateForm()
    if (!state.videoPrompt.trim()) return note('Describe the movement first.')
    if (draft.frame && !supportsPicture) return note('Remove the picture or update ComfyUI and check again.')
    if ((draft.middle || draft.end) && !supportsKeyframes)
      return note('Remove the middle and end pictures or update the local app.')
    const extras = {}
    let text
    try {
      text = direction.resolve(state.videoPrompt.trim())
      const audio = sound.audio()
      if (audio && !supportsAudio) return note('Choose Silent or update the local app.')
      if (audio) extras.audio = audio
      if (supportsKeyframes && (draft.middle || draft.end || (draft.frame && (draft.lock || requiresLock)))) {
        extras.keyframes = []
        if (draft.frame) extras.keyframes.push({ time: 0, image: draft.frame })
        if (draft.middle) extras.keyframes.push({ time: +draft.at, image: draft.middle })
        if (draft.end) extras.keyframes.push({ time: +draft.seconds, image: draft.end })
      } else if (draft.frame) extras.images = [draft.frame]
      if (supportsControls) {
        if (draft.motion.trim()) extras.motion = draft.motion.trim()
        if (draft.avoid.trim()) extras.avoid = draft.avoid.trim()
        if (draft.guidance && +draft.guidance !== 5) extras.guidance = +draft.guidance
        if (draft.steps && +draft.steps !== 22) extras.steps = +draft.steps
      }
    } catch (error) {
      return note(error.message)
    }
    const current = ++revision
    const seed =
      draft.seed === '' ? crypto.getRandomValues(new Uint32Array(1))[0] % 2147483648 : +draft.seed
    draft.seed = fields.namedItem('seed').value = String(seed)
    buttons('sending')
    draft.sending = true
    note('Sending the clip to this computer…')
    try {
      const answer = await runner.videoRequest({
        action: 'submit',
        prompt: text,
        seed,
        ratio: draft.ratio,
        seconds: Number(draft.seconds),
        ...extras,
      })
      if (!validId(answer.id)) throw Error('Missing job.')
      job(answer.id)
      draft.sending = false
      if (active(current)) await poll(current)
    } catch (error) {
      if (active(current))
        retry(
          /Wait for the current/.test(error.message)
            ? 'Wait for the current job to finish, then check again.'
            : 'The job could not start. Check the local app before trying again.',
        )
    } finally {
      draft.sending = false
    }
  }
  find('save').onclick = async () => {
    const item = { id: crypto.randomUUID(), name: draft.name, blob: draft.clip, direction: draft.direction, created: Date.now() }
    find('save').disabled = true
    try {
      await update('video-library-v1', (items = []) => [item, ...items], db)
      if (draft.clip !== item.blob) return
      draft.saved = true
      draft.savedId = item.id
      note('Saved to Files → Videos.')
    } catch {
      find('save').disabled = false
      note('Could not save this clip. Download the MP4 instead.')
    }
  }
  find('download').onclick = () => save(draft.clip, draft.name)
  find('edit').onclick = () => openVideo(draft.clip)
  check.onclick = () => inspect()
  find('close').onclick = () => dialog.close()
  dialog.onclose = () => {
    revision++
    clearTimeout(timer)
    player.pause()
  }
  signal.addEventListener(
    'abort',
    () => {
      clearTimeout(timer)
      release()
    },
    { once: true },
  )
  function open() {
    menu?.close()
    fields.namedItem('prompt').value = prompt.value
    updateForm()
    setPicture(draft.frame)
    setPicture(draft.middle, 'middle')
    setPicture(draft.end, 'end')
    dialog.showModal()
    dialog.scrollTop = 0
    if (draft.clip) showClip()
    inspect()
  }
  if (menu) modelButton.onclick = $('localVideo').onclick = open
  if (menu && routeData?.localClip) open()
  return async (source) => {
    const frame = await referenceFrame(source)
    if (signal.aborted) return
    draft.frame = frame
    open()
  }
}
