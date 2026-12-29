import {
  Grid2X2,
  Megaphone,
  Smartphone,
  Palette,
  Film,
  Presentation,
  Plus,
  Mic,
  Cable,
  ArrowUp,
} from 'lucide'
import { chatInputs } from './agent-inputs.js'
import { draftText, writerId, writerLabel, writerApproval } from '../local/writer/draft.js'
import { zipSync } from 'fflate'
import { del, get, set, update } from 'idb-keyval'
import { concepts, categories } from './discover.js'
import { photos } from '../photos.js'

const modes = {
  lipsync: ['Video Lipsync', 'Sync Lipsync v2', 12],
  recast: ['Video Recast', 'Kling O1 · Video edit', 5],
  film: ['Text to video', 'Wan 2.2 · 14B', 4],
  animate: ['Image to video', 'Wan 2.2 · 5B', 6],
  speech: ['Text to speech', 'Kokoro · US English', 1],
  train: ['Train LoRA', 'FLUX · Style training', 14],
  mesh: ['Image to 3D', 'TRELLIS', 12],
  remove: ['Remove background', 'BiRefNet v2', 5],
  style: ['Generate with LoRA', 'FLUX · Custom weights', 10],
}
const dataURL = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
export function media({
  screen,
  $,
  id,
  runner,
  db,
  assets,
  upload,
  state,
  save,
  signal,
  go,
  src,
  routeData,
  openTool,
  badge,
  toast,
  keep,
}) {
  const [heading, model, picture] = modes[id]
  const image = ['animate', 'mesh', 'remove'].includes(id)
  const face = ['recast', 'lipsync'].includes(id)
  const clip = face || ['animate', 'film'].includes(id)
  const prompt = ['speech', 'style', 'animate', 'film'].includes(id)
  const train = id === 'train'
  screen.innerHTML = `<div class="nodeLanding mediaStudio">
    <div class="banner"><h1></h1><p></p><button class="primary" id="composeMedia">${train ? 'Train new LoRA' : 'Create new'}</button></div>
    <form class="studioPanel" hidden>
    <div class="row"><b>${model}</b><span class="space"></span><button type="button" id="pairMedia">Set up fal</button></div>
    ${image ? '<div class="row"><button type="button" id="mediaAsset">Select asset</button><button type="button" id="mediaUpload">Upload</button><img id="mediaThumb" hidden alt="Input"></div>' : ''}
    ${prompt ? '<textarea aria-label="Prompt" required placeholder="Enter your text…" maxlength="2000" rows="4"></textarea>' : ''}
    ${
      face
        ? `<label>Source video<input type="file" name="video" required accept="video/mp4,video/quicktime${id === 'lipsync' ? ',video/webm' : ''}"></label>
    <video controls playsinline hidden id="faceVideo"></video>
    ${id === 'lipsync' ? '<label>Speech track<input type="file" name="audio" required accept="audio/wav,audio/mpeg,audio/ogg,audio/mp4,audio/aac"></label><audio id="faceAudio" hidden controls></audio>' : '<small>MP4 or MOV · 3–10 seconds · 720–2160 px per side · 24–60 fps</small><label>Reference portrait<input type="file" name="portrait" required accept="image/png,image/jpeg,image/webp"></label><label>Person to replace<input name="target" required maxlength="300" placeholder="The presenter"></label><label>Directions<textarea maxlength="1000" name="extra" placeholder="Optional"></textarea></label><label><input type="checkbox" name="portraitRights" required> I have permission to upload and use this portrait.</label>'}
    <small>Combined inputs must be under 11 MB. Use only authorized footage and voices.</small>
    <label><input type="checkbox" name="rights" required> Everyone shown or heard agreed to this upload and edit.</label>`
        : ''
    }
    ${clip && !face ? '<label>Aspect ratio<select name="ratio"><option>16:9</option><option>9:16</option><option>1:1</option></select></label>' : ''}
    ${clip && !face ? `<label>Length<select name="frames"><option value="49">3 s</option><option value="81" selected>5 s</option><option value="129">8 s</option><option value="161">10 s</option></select></label><label>Resolution<select name="resolution">${image ? '' : '<option>480p</option>'}<option>580p</option><option>720p</option></select></label>` : ''}
    ${id === 'speech' ? '<label>Voice<select name="voice"><option>af_heart</option><option>af_bella</option><option>am_michael</option><option>am_echo</option></select></label>' : ''}
    ${id === 'style' ? '<label>LoRA weights<input name="path" type="url" required placeholder="https://fal.media/…"></label>' : ''}
    ${
      train
        ? `<b>1 · Choose training images</b><input type="file" name="dataset" accept="image/png,image/jpeg,image/webp" multiple required>
      <small>3–30 PNG, JPEG or WebP images · 10 MB total</small>
      <b>2 · Configure the model</b><label>Trigger word<input required name="trigger" pattern="[a-zA-Z0-9_]{2,32}" value="MY_STYLE"></label>
      <label>Training steps<select name="steps"><option>500</option><option>1000</option><option>1500</option></select></label>
      <button type="button" id="zipDataset">Export dataset ZIP</button>
      <b>3 · Review and submit</b><label><input type="checkbox" name="rights" required> I have the rights to train with these images.</label>`
        : ''
    }
    <small>Hosted by fal. Inputs leave your device only after confirmation. Provider rates apply.</small>
    <button class="primary" type="submit">Review request →</button>
    </form>
    <div class="jobList"><h2>Recent jobs</h2><div id="mediaJobs"></div></div>
  </div>`
  const form = screen.querySelector('form')
  const banner = screen.querySelector('.banner')
  banner.style.backgroundImage =
    'linear-gradient(15deg,#09090bec,transparent 95%),url("' + photos[picture] + '")'
  banner.querySelector('h1').textContent = heading
  banner.querySelector('p').textContent = model + ' · fal'
  const open = () => {
    form.hidden = false
    banner.hidden = true
  }
  $('composeMedia').onclick = open
  if (routeData?.compose || routeData?.prompt || routeData?.weights) open()
  if (typeof routeData?.prompt === 'string') state.prompt = routeData.prompt
  if (train) {
    banner.querySelector('h1').insertAdjacentHTML('afterbegin', badge('train'))
    banner.querySelector('p').textContent =
      'Train a FLUX style from a set of images. Prepare a dataset locally or use your fal key to train and reuse custom weights.'
    const how = document.createElement('button')
    how.className = 'learnTraining'
    how.textContent = 'Learn more'
    const guide = document.createElement('dialog')
    guide.innerHTML = `<h2>Training a style LoRA</h2><p>Choose 3–30 authorized images with a consistent style and a variety of subjects. Keep the set under 10 MB.</p><p>Set a unique trigger word to use in future prompts. Export dataset ZIP prepares the images in this browser.</p><p>For hosted training, pair a runner with a fal key, choose steps and review the upload. Charges apply after confirmation. Check the job status here, then choose Generate with this LoRA to reuse the weights.</p><button>Close</button>`
    guide.querySelector('button').onclick = () => guide.close()
    banner.append(guide)
    how.onclick = () => guide.showModal()
    form.elements.namedItem('dataset').onchange = () =>
      (form.elements.namedItem('rights').checked = false)
    const actions = document.createElement('div')
    actions.className = 'trainActions'
    actions.append($('composeMedia'), how)
    banner.append(actions)
  }
  $('pairMedia').onclick = () => runner.pair('fal')
  const field = (name) => form.elements.namedItem(name)
  if (face) {
    open()
    const previews = new Map()
    for (const input of form.querySelectorAll('input[type=file]'))
      input.onchange = () => {
        field('rights').checked = false
        if (field('portraitRights')) field('portraitRights').checked = false
        const el =
          input.name === 'video' ? $('faceVideo') : input.name === 'audio' ? $('faceAudio') : null
        if (!el) return
        if (previews.has(el)) URL.revokeObjectURL(previews.get(el))
        el.hidden = !input.files.length
        if (!el.hidden) {
          const url = URL.createObjectURL(input.files[0])
          previews.set(el, url)
          el.src = url
        }
      }
    signal.addEventListener('abort', () => previews.forEach((url) => URL.revokeObjectURL(url)), {
      once: true,
    })
  }
  const guard = (fn) => async () => {
    try {
      await fn()
    } catch (e) {
      toast(e.message)
    }
  }
  if (prompt) {
    const box = form.querySelector('textarea')
    box.value = state.prompt || ''
    box.oninput = () => (state.prompt = box.value)
  }
  if (id === 'style' && routeData?.weights) {
    field('path').value = routeData.weights
    if (routeData.trigger) {
      state.prompt = routeData.trigger + ' '
      form.querySelector('textarea').value = state.prompt
    }
  }
  if (image) {
    const choose = (source) => {
      state.source = source
      $('mediaThumb').src = source
      $('mediaThumb').hidden = false
    }
    $('mediaAsset').onclick = () => assets(choose)
    $('mediaUpload').onclick = () => upload(choose)
    if (routeData?.frame) {
      state.source = routeData.frame
      field('ratio').value = routeData.ratio
      const nearest = [3, 5, 8, 10].reduce((a, b) =>
        Math.abs(b - routeData.seconds) < Math.abs(a - routeData.seconds) ? b : a,
      )
      field('frames').value = String(nearest * 16 + 1)
    }
    if (src || state.source) {
      open()
      choose(src || state.source)
    }
  }
  async function archive() {
    const files = Array.from(field('dataset').files)
    if (
      files.length < 3 ||
      files.length > 30 ||
      files.reduce((total, file) => total + file.size, 0) > 10000000
    )
      throw Error('Select 3–30 images totalling up to 10 MB.')
    const data = {}
    for (const [index, file] of files.entries()) {
      if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw Error('Unsupported training image.')
      const decoded = await createImageBitmap(file)
      decoded.close()
      data[index + '.' + file.type.slice(6)] = new Uint8Array(await file.arrayBuffer())
    }
    return new Blob([zipSync(data, { level: 0 })], { type: 'application/zip' })
  }
  if (train) $('zipDataset').onclick = guard(async () => save(await archive(), 'training.zip'))
  const key = 'jobs-' + id
  const store = (job) =>
    update(
      key,
      (items = []) => [job, ...items.filter((x) => x.requestId !== job.requestId)].slice(0, 100),
      db,
    )
  const tasks = $('mediaJobs')
  async function refresh() {
    const entries = (await get(key, db)) || []
    if (signal.aborted) return
    tasks.textContent = entries.length ? '' : 'Your request IDs will be saved in this browser.'
    for (const entry of entries) {
      const row = document.createElement('div')
      row.className = 'studioPanel'
      const label = document.createElement('b')
      label.textContent = entry.status + ' · ' + entry.requestId
      row.append(label)
      if (entry.url) {
        const download = document.createElement('a')
        download.href = entry.url
        download.target = '_blank'
        download.rel = 'noreferrer'
        download.textContent = 'Open provider result ↗'
        row.append(download)
        if (clip || id === 'speech') {
          const player = document.createElement(clip ? 'video' : 'audio')
          player.src = entry.url
          player.controls = true
          player.preload = 'none'
          row.append(player)
        }
        if (id === 'remove' || id === 'style') {
          const img = new Image()
          img.src = entry.url
          img.alt = 'Generated result'
          const add = document.createElement('button')
          add.textContent = 'Save to Files'
          add.onclick = guard(async () => {
            const response = await fetch(entry.url, { credentials: 'omit' })
            const file = await response.blob()
            if (!response.ok || !/^image\/(png|jpeg|webp)$/.test(file.type))
              throw Error('Download this image directly from the provider.')
            keep(await dataURL(file), heading)
            go('files')
          })
          row.append(img, add)
        }
        if (train) {
          const reuse = document.createElement('button')
          reuse.textContent = 'Generate with this LoRA'
          reuse.onclick = () => openTool('style', { weights: entry.url, trigger: entry.trigger })
          row.append(reuse)
        }
      } else
        for (const action of ['status', 'cancel']) {
          const button = document.createElement('button')
          button.textContent = action === 'status' ? 'Check status' : 'Request cancellation'
          button.onclick = guard(async () => {
            if (!runner.hostedReady('fal')) return runner.pair('fal')
            const result = await runner.media({ kind: id, requestId: entry.requestId, action })
            await store({ ...entry, ...result })
            refresh()
          })
          row.append(button)
        }
      tasks.append(row)
    }
  }
  refresh().catch(() => toast('Job history is unavailable.'))
  form.onsubmit = async (event) => {
    event.preventDefault()
    if (!runner.hostedReady('fal')) return runner.pair('fal')
    const button = form.querySelector('[type=submit]')
    button.disabled = true
    try {
      const request = {
        kind: id,
        action: 'submit',
        prompt: state.prompt?.trim(),
        ratio: field('ratio')?.value,
        voice: field('voice')?.value,
        path: field('path')?.value,
      }
      if (clip && !face)
        Object.assign(request, {
          frames: +field('frames').value,
          resolution: field('resolution').value,
        })
      if (face) {
        const clip = field('video').files[0],
          second = field(id === 'recast' ? 'portrait' : 'audio').files[0]
        if (!clip || !second || clip.size + second.size > 11000000)
          throw Error('Select files under 11 MB total.')
        if (!field('rights').checked) throw Error('Confirm permission first.')
        if (id === 'recast') {
          const video = $('faceVideo')
          if (
            !Number.isFinite(video.duration) ||
            video.duration < 3 ||
            video.duration > 10.05 ||
            Math.min(video.videoWidth, video.videoHeight) < 720 ||
            Math.max(video.videoWidth, video.videoHeight) > 2160
          )
            throw Error('Use a 3–10 second video between 720 and 2160 pixels per side.')
          if (!field('portraitRights').checked) throw Error('Confirm portrait permission first.')
          request.people = [
            { image: await dataURL(second), target: field('target').value, rights: true },
          ]
          request.prompt = field('extra').value
        } else request.audio = await dataURL(second)
        request.video = await dataURL(clip)
        request.rights = true
      }
      if (image) {
        if (!state.source) throw Error('Choose a reference image.')
        const file = await (await fetch(state.source)).blob()
        if (file.size > 11000000) throw Error('Use an image under 11 MB.')
        request.source = await dataURL(file)
      }
      if (train)
        Object.assign(request, {
          source: await dataURL(await archive()),
          trigger: field('trigger').value,
          steps: +field('steps').value,
          rights: field('rights').checked,
        })
      if (
        signal.aborted ||
        !confirm(
          'Send ' +
            (face
              ? 'your video and selected files'
              : train
                ? 'your training images and settings'
                : image
                  ? 'this image and settings'
                  : 'your text and settings') +
            ' to fal for ' +
            heading +
            ' using ' +
            model +
            '? This is a paid request. The exact fee is unknown.',
        )
      )
        return
      const job = await runner.media({ ...request, confirmed: true })
      toast('Submitted · ' + job.requestId)
      await store({ ...job, status: 'Submitted', ...(train ? { trigger: request.trigger } : {}) })
      await refresh()
    } catch (e) {
      toast(e.message)
    } finally {
      button.disabled = false
    }
  }
}

export async function agent({
  screen,
  ico,
  $,
  runner,
  db,
  signal,
  toast,
  sendPrompt,
  assets,
  upload,
  state,
  routeData,
  openTool,
}) {
  screen.innerHTML = `<div class="agentView">
  <div id="conversation"></div>
  <div class="composer">
  <div id="agentPhoto" hidden><img alt="Attached picture"><small></small><button id="agentDetach" aria-label="Remove picture">×</button></div>
  <textarea id="brief" rows="2" maxlength="2000" aria-label="Agent brief" placeholder="Describe your idea for an image or video draft."></textarea>
  <div class="row agentTools">
    <button id="agentAdd" title="Attach a picture or change response length" aria-controls="agentOptions" aria-expanded="false">${ico(Plus)}</button>
    <span class="space"></span><button id="agentConnect" title="Connect Ollama">${ico(Cable)}</button>
    <select aria-label="Chat model" id="agentModel"><option value="${writerId}">${writerLabel}</option></select>
    <button id="agentDictate" title="Dictate request" aria-pressed="false">${ico(Mic)}</button>
    <button id="askAgent" class="primary" title="Send">${ico(ArrowUp)}</button>
    <button id="stopAgent" hidden>Stop</button>
  </div>
  <section id="agentOptions" hidden>
    <div class="row"><button id="agentAssets">Select asset</button><button id="agentFile">Upload image</button>
    <select id="agentLength" aria-label="Draft length"><option value="64">Brief</option><option selected value="128">Standard</option><option value="256">Longer</option></select></div>
    <div class="row" id="localInputActions">
      <button id="agentListen">Dictate locally</button><button id="agentAudio">Audio file</button>
      <input type="file" accept="audio/*" id="agentRecording" hidden>
      <button id="agentRecognize" hidden>Identify picture</button>
    </div>
    <small>Local English dictation (43 MB, up to 30 seconds) and picture recognition (7 MB) download on first use. Both run here.</small>
    <div class="row" id="agentReading" hidden><small role="status"></small><button id="agentInputStop">Cancel</button></div>
    <small>Local drafts use picture proportions, colors and any labels you choose to add. Ollama receives the picture with your request and needs a vision model. Attach only images you have permission to share.</small>
  </section>
  <div id="agentStatus" role="status" hidden></div>
  <dialog id="writerStart"><form method="dialog"><h2>Write on this device</h2>
  <p>SmolLM2 writes short English drafts. First use downloads 367 MB from Hugging Face if the files are missing. Your request stays in this browser.</p>
  <p>Check the result for mistakes before using it.</p>
  <div class="row"><button value="cancel">Cancel</button><button value="start" class="primary">Use local writer</button></div>
  </form></dialog>
  <div class="row" id="chatActions" hidden><button id="resetDialog">Clear chat</button><button id="agentImage">Use in Image</button><button id="agentFilm">Use in Video</button></div></div>
  <section class="agentTemplates"><div class="agentFilters"></div><div class="templateGrid"></div></section></div>`
  const brief = $('brief')
  const inputs = chatInputs({ $, brief, assets, upload, signal, toast, state })
  brief.value = state.draft = routeData?.brief ?? state.draft ?? ''
  brief.oninput = () => (state.draft = brief.value)
  const [records, legacy] = await Promise.all([get('agent-chats-v2', db), get('conversation', db)])
  if (signal.aborted) return
  const threads = records || (legacy?.length ? [{ id: crypto.randomUUID(), messages: legacy }] : [])
  async function saveChats() {
    await set('agent-chats-v2', threads, db)
    if (legacy) await del('conversation', db)
  }
  let current =
    routeData?.brief || state.id === null
      ? undefined
      : threads.find((t) => t.id === state.id) || threads[0]
  state.id = current?.id ?? null
  let history = current?.messages || []
  function showTemplates(category = 'All') {
    const grid = screen.querySelector('.templateGrid')
    grid.replaceChildren()
    const columns = Array.from({ length: 4 }, () => document.createElement('div'))
    let index = 0
    for (const b of screen.querySelectorAll('.agentFilters button'))
      b.setAttribute('aria-pressed', b.textContent === category)
    concepts.forEach(([label, index, text], i) => {
      if (category !== 'All' && categories[i] !== category) return
      const card = document.createElement('button')
      card.innerHTML =
        '<img alt="" loading="lazy" src="' +
        photos[index] +
        '"><b>' +
        label +
        '</b><small>' +
        categories[i] +
        ' ↗</small>'
      card.onclick = () => {
        const cover = $('conversation').querySelector('img')
        if (cover) cover.src = photos[index]
        brief.value = state.draft = text
        brief.focus()
        brief.scrollIntoView({ block: 'center' })
      }
      const column = index++ % columns.length
      card.title = label
      card.className = (column + columns[column].childElementCount) % 4 === 1 ? 'wide' : 'tall'
      columns[column].append(card)
    })
    grid.append(...columns.filter((column) => column.childElementCount))
  }
  const groupIcons = {
    All: Grid2X2,
    Marketing: Megaphone,
    UGC: Smartphone,
    Branding: Palette,
    Film,
    'Explainer videos': Presentation,
  }
  for (const [label, icon] of Object.entries(groupIcons)) {
    const b = document.createElement('button')
    b.innerHTML = ico(icon) + label
    b.onclick = () => showTemplates(label)
    screen.querySelector('.agentFilters').append(b)
  }
  showTemplates()
  function switchChat(item) {
    inputs.clear()
    $('agentStatus').hidden = true
    current = item
    state.id = item?.id ?? null
    history = item?.messages || []
    brief.value = state.draft = ''
    draw()
    if (matchMedia('(max-width:800px)').matches && !document.body.classList.contains('collapsed'))
      $('collapse').click()
    brief.focus()
  }
  function navigation() {
    const menu = $('agentThreads')
    menu.replaceChildren()
    const add = document.createElement('button')
    add.textContent = '+ New chat'
    add.onclick = () => switchChat()
    menu.append(add)
    const caption = document.createElement('p')
    caption.textContent = 'Saved in this browser'
    menu.append(caption)
    for (const item of threads) {
      const button = document.createElement('button')
      button.textContent =
        item.messages.find((m) => m.role === 'user')?.content.slice(0, 70) || 'Chat'
      button.setAttribute('aria-pressed', String(item === current))
      button.onclick = () => switchChat(item)
      menu.append(button)
    }
  }
  function draw() {
    const list = $('conversation')
    list.replaceChildren()
    for (const m of history) {
      const row = document.createElement('div')
      row.className = 'studioPanel ' + m.role
      row.textContent = m.content
      if (m.photo?.image?.startsWith('data:image/jpeg;base64,')) {
        const picture = new Image()
        picture.src = m.photo.image
        picture.alt = 'Reference picture'
        row.prepend(picture)
      }
      list.append(row)
    }
    if (!history.length) {
      const cover = new Image()
      cover.alt = ''
      cover.src = photos[1]
      const title = document.createElement('h2')
      title.textContent = 'What would you like to create?'
      list.append(cover, title)
    }
    screen.querySelector('.agentView').classList.toggle('empty', !history.length)
    screen.querySelector('.agentTemplates').hidden = !!history.length
    $('chatActions').hidden = !history.length
    navigation()
    $('agentFilm').disabled = $('agentImage').disabled = history.at(-1)?.role !== 'assistant'
  }
  draw()
  $('agentConnect').onclick = async () => {
    if (!runner.connected()) return runner.pair('comfyui')
    try {
      const { models } = await runner.agent({})
      if (signal.aborted) return
      $('agentModel').replaceChildren(
        ...models.map((model) => new Option(model, model)),
        new Option(writerLabel, writerId),
      )
      $('agentModel').onchange()
      if (!models.length) toast('Install a local chat model in Ollama.')
    } catch (e) {
      toast(e.message)
    }
  }
  $('agentFilm').onclick = () => openTool('film', { prompt: history.at(-1).content.slice(0, 2000) })
  $('agentImage').onclick = () =>
    sendPrompt(history.at(-1).content.slice(0, 2000), history.at(-2)?.photo?.image)
  $('resetDialog').onclick = async () => {
    if (current) threads.splice(threads.indexOf(current), 1)
    switchChat()
    await saveChats().catch(() => toast('Could not remove the stored chat.'))
  }
  let active
  const live = $('agentStatus')
  const say = (message) => {
    if (signal.aborted) return
    live.hidden = !message
    live.textContent = message
  }
  $('agentModel').onchange = () => {
    $('agentLength').hidden = $('agentModel').value !== writerId
    say('')
  }
  $('stopAgent').onclick = () => active?.abort()
  $('askAgent').onclick = async () => {
    if (active) return
    const model = $('agentModel').value,
      local = model === writerId,
      content = brief.value.trim()
    if (!content) return toast('Describe your idea first.')
    if (!model) return $('agentConnect').click()
    inputs.stop()
    const photo = inputs.photo()
    const rows = Array.from(
      screen.querySelectorAll(
        '.agentTools, #agentOptions, #agentPhoto, #chatActions, .agentTemplates',
      ),
    )
    const threadsMenu = $('agentThreads')
    const request = new AbortController()
    active = request
    const abort = AbortSignal.any([signal, request.signal])
    function busy(value) {
      threadsMenu.inert = brief.disabled = value
      $('askAgent').hidden = value
      $('stopAgent').hidden = !value
      for (const row of rows)
        for (const item of row.querySelectorAll('button, select')) {
          if (item.id !== 'stopAgent') item.disabled = value
        }
    }
    busy(true)
    try {
      if (local && !state.writerReady && !(await writerApproval($('writerStart'), abort))) return
      abort.throwIfAborted()
      const user = { role: 'user', content, ...(photo && { photo }) }
      const messages = [...history, user].slice(-15).map((entry) => ({
        role: entry.role,
        content: entry.content + (entry.photo ? '\nReference: ' + entry.photo.text : ''),
      }))
      let text
      if (local) {
        say('Preparing writer…')
        text = await draftText({
          messages,
          signal: abort,
          maxTokens: +$('agentLength').value,
          localFiles: runner.launched(),
          onProgress: (percent, label) =>
            say(percent < 100 ? label + ' · ' + percent + '%' : label),
        })
        state.writerReady = true
      } else {
        say('Waiting for Ollama…')
        if (photo) messages.at(-1).images = [photo.image.split(',')[1]]
        text = (await runner.agent({ model, messages }, abort)).text
      }
      abort.throwIfAborted()
      if (!text?.trim()) throw Error('No draft came back. Try sending your request again.')
      history = [...history, user, { role: 'assistant', content: text }]
      state.draft = brief.value = ''
      inputs.clear()
      if (current) threads.splice(threads.indexOf(current), 1)
      current = { id: current?.id || crypto.randomUUID(), messages: history }
      state.id = current.id
      threads.unshift(current)
      draw()
      say('')
      brief.scrollIntoView({ block: 'nearest' })
      await saveChats().catch(() => say('Storage is full. Copy your draft before leaving.'))
    } catch (e) {
      if (signal.aborted) return
      say(request.signal.aborted ? 'Stopped. Edit the request or send it again.' : e.message)
    } finally {
      active = undefined
      if (!signal.aborted) busy(false)
    }
  }
}
