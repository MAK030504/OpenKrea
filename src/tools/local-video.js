import { update } from 'idb-keyval'
import { loadImage } from './references.js'

const sizes = { '16:9': '512 × 288', '9:16': '288 × 512', '1:1': '384 × 384' }
const jobKey = 'openkrea-local-clip'
const validId = (id) => typeof id === 'string' && /^[\w-]{1,128}$/.test(id)

async function referenceFrame(src) {
  const image = await loadImage(src)
  const scale = Math.min(1, 1024 / Math.max(image.width, image.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.width * scale))
  canvas.height = Math.max(1, Math.round(image.height * scale))
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
  const frame = canvas.toDataURL('image/png')
  if (frame.length < 5_592_400) return frame
  return canvas.toDataURL('image/jpeg', 0.94)
}

// Keep only a runner-issued job handle across reloads. Reference images and
// prompt drafts remain in memory and are only sent on an explicit Generate.
export function localVideo(
  { $, runner, signal, state, assets, upload, save, openVideo, db, screen, routeData },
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
    <small data-model>Wan 2.1 VACE · 1.3B · Apache 2.0 · Silent MP4</small>
    <form><fieldset>
      <label>Describe the movement<textarea name="prompt" maxlength="2000" required rows="3" placeholder="A paper boat drifts across a quiet pond"></textarea></label>
      <div class="clipFields">
        <label>Shape<select name="ratio"><option>16:9</option><option>9:16</option><option>1:1</option></select></label>
        <label>Seconds<select name="seconds"><option>3</option><option>4</option><option>5</option></select></label>
        <label>Seed<input name="seed" type="number" min="0" max="2147483647" placeholder="Random"></label>
      </div>
      <div class="row"><img hidden alt="Reference preview"><button type="button" data-file>Choose image</button><button type="button" data-upload>Upload</button><button type="button" data-remove hidden>Remove</button></div>
      <small data-guidance>Optional picture. Check this computer to see how it will be used.</small>
    </fieldset>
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
  for (const key of ['ratio', 'seconds', 'seed']) fields.namedItem(key).value = draft[key]
  try {
    const id = sessionStorage.getItem(jobKey)
    if (validId(id)) draft.id = id
  } catch {
    /* a private browser can keep the handle in this tab */
  }
  function job(id) {
    draft.id = id
    try {
      if (id) sessionStorage.setItem(jobKey, id)
      else sessionStorage.removeItem(jobKey)
    } catch {}
  }
  const note = (message) => {
    status.textContent = message
  }
  let supportsPicture = true,
    timer,
    revision = 0,
    imageVersion = 0,
    objectURL
  const active = (id) => dialog.open && !signal.aborted && id === revision
  function updateForm() {
    state.videoPrompt = prompt.value = fields.namedItem('prompt').value
    for (const key of ['ratio', 'seconds', 'seed']) draft[key] = fields.namedItem(key).value
    run.textContent = 'Generate · ' + sizes[draft.ratio]
  }
  form.oninput = updateForm
  function setPicture(frame) {
    draft.frame = frame
    preview.hidden = find('remove').hidden = !frame
    if (frame) preview.src = frame
    else preview.removeAttribute('src')
  }
  async function choose(src) {
    const version = ++imageVersion
    fieldset.disabled = run.disabled = true
    try {
      const frame = await referenceFrame(src)
      if (version === imageVersion && !signal.aborted) setPicture(frame)
    } catch {
      note('Choose a smaller PNG, JPEG or WebP image.')
    } finally {
      if (version === imageVersion) {
        fieldset.disabled = !!draft.id
        run.disabled = false
      }
    }
  }
  find('file').onclick = () => assets(choose)
  find('upload').onclick = () => upload(choose)
  find('remove').onclick = () => setPicture()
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
      find('file').disabled = find('upload').disabled = !supportsPicture
      find('guidance').textContent = !supportsPicture
        ? 'Text only. Update ComfyUI to add a picture, or remove the picture to continue.'
        : model.referenceMode === 'first-frame'
          ? 'Add a picture to set the opening frame. It will be cropped to fit the selected shape.'
          : 'An optional picture guides the scene. The first frame may look different.'
      find('model').textContent = model.name + ' · Apache 2.0 · Silent MP4'
      buttons(model.ready ? 'ready' : model.canInstall ? 'available' : 'retry')
      if (model.canInstall) install.textContent = 'Download ' + model.gb + ' GB'
      note(
        model.ready
          ? 'Ready. Your prompt and image stay on this computer.'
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
      if (!clip.size) throw Error('The video is empty.')
      draft.clip = clip
      draft.name = 'OpenKrea-Wan-' + Date.now() + '.mp4'
      draft.saved = false
      job()
      showClip()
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
    const text = state.videoPrompt.trim()
    if (!text) return note('Describe the movement first.')
    if (draft.frame && !supportsPicture) return note('Remove the picture or update ComfyUI and check again.')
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
        ...(draft.frame ? { images: [draft.frame] } : {}),
      })
      if (!validId(answer.id)) throw Error('Missing job.')
      job(answer.id)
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
    const item = { id: crypto.randomUUID(), name: draft.name, blob: draft.clip }
    find('save').disabled = true
    try {
      await update('video-library-v1', (items = []) => [item, ...items], db)
      draft.saved = true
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
