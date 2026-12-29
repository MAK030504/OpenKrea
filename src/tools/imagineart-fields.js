import { dataURL } from './media.js'
import { pictureFile } from './references.js'

// /media accepts up to 16 MiB of JSON, including base64 expansion and settings.
const uploadLimit = 11 * 1024 ** 2
const accepted = {
  image: 'image/png,image/jpeg,image/webp,image/gif,image/avif,image/heic',
  video: 'video/mp4,video/webm,video/quicktime,video/x-m4v',
  audio: 'audio/wav,audio/x-wav,audio/mpeg,audio/mp4,audio/aac,audio/ogg,audio/flac',
}
const titles = {
  image_url: 'Starting image', end_image_url: 'Ending image', image_urls: 'Images to edit',
  audio_url: 'Voice recording', video_url: 'Video', reference_image_urls: 'Image references',
  reference_video_urls: 'Video references', reference_audio_urls: 'Audio references',
  prompt: 'Prompt', duration: 'Length in seconds', resolution: 'Resolution', scale: 'Enlarge by',
  aspect_ratio: 'Aspect ratio', generate_audio: 'Generate sound', style: 'Style', draft_id: 'Draft ID',
}

function element(tag, text) {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  return node
}

function secondsBox(measure) {
  const box = element('input')
  box.type = 'number'
  box.required = true
  box.min = measure.min
  box.max = measure.max
  box.step = 'any'
  return box
}

function mediaField({ assets, signal, toast }, field, group, draft, change) {
  const { name, kind, measure, max_items, min_items, required } = field
  const list = kind === 'url_list'
  const type = name.includes('video') ? 'video' : name.includes('audio') ? 'audio' : 'image'
  const entries = draft.files[name] ??= []
  const max = list ? max_items : 1
  const label = titles[name] || name
  group.className = 'iaWide iaMedia'
  group.innerHTML = `<b></b><div class="iaPreviews"></div><div class="row">
    <button type="button">Choose file</button><input type="file" hidden>
    <button type="button">Select image</button></div>
    <details><summary>Use a public link</summary>
      <div class="row"><input type="url" placeholder="https://…" autocomplete="off">
      <button type="button">Add link</button></div></details>`
  const [pick, library, link] = group.querySelectorAll('button')
  const [upload, url] = group.querySelectorAll('input')
  const previews = group.querySelector('.iaPreviews')
  const hint = [label, !required && 'optional', list && 'up to ' + max,
    measure && measure.min + '–' + measure.max + ' seconds'].filter(Boolean)
  group.firstChild.textContent = hint.join(' · ')
  upload.accept = accepted[type]
  upload.multiple = list
  url.setAttribute('aria-label', label + ' public link')
  url.maxLength = field.max_length || 2048
  library.hidden = type !== 'image'
  pick.textContent = 'Choose ' + type + (list ? ' files' : '')
  pick.onclick = () => upload.click()
  const urls = new Set()
  function release() {
    for (const src of urls) URL.revokeObjectURL(src)
    urls.clear()
  }
  signal.addEventListener('abort', release, { once: true })

  function draw() {
    release()
    previews.replaceChildren()
    entries.forEach(item => {
      const row = element('div')
      const description = element('small', item.title)
      row.className = 'iaFile'
      if (item.file) {
        const preview = element(type === 'image' ? 'img' : type)
        const src = URL.createObjectURL(item.file)
        urls.add(src)
        if (type === 'image') preview.alt = label
        else {
          preview.controls = preview.playsInline = true
          preview.preload = 'metadata'
          preview.onloadedmetadata = () => {
            if (signal.aborted || !row.isConnected || !measure) return
            if (!Number.isFinite(preview.duration)) return preview.onerror()
            item.seconds = preview.duration
            description.textContent = item.title + ' · ' + preview.duration.toFixed(2) + 's'
            change()
          }
        }
        preview.onerror = () => {
          if (signal.aborted || !row.isConnected) return
          item.invalid = true
          description.textContent = 'This file could not open. Remove it and try another format.'
          change()
        }
        preview.src = src
        row.append(preview)
      } else if (measure) {
        const title = element('label', 'Seconds for estimate')
        const box = secondsBox(measure)
        box.value = item.seconds || ''
        box.oninput = () => { item.seconds = box.valueAsNumber }
        title.append(box)
        row.append(title)
      }
      const remove = element('button', 'Remove')
      remove.type = 'button'
      remove.onclick = () => {
        entries.splice(entries.indexOf(item), 1)
        draw()
        change()
      }
      row.append(description, remove)
      previews.append(row)
    })
    group.querySelector('.row').hidden = group.querySelector('details').hidden = entries.length >= max
  }

  function add(items) {
    if (signal.aborted) return
    if (items.length + entries.length > max) return toast('Choose at most ' + max + ' for ' + label + '.')
    if (items.some(({ file }) => file && (!file.size || !upload.accept.split(',').includes(file.type))))
      return toast('Choose a readable ' + type + ' file or provide a public link.')
    if (items.some(({ file }) => file?.size > uploadLimit))
      return toast('Use a public link or a smaller file. Local uploads can total up to 11 MiB.')
    entries.push(...items)
    draw()
    change()
  }
  upload.onchange = () => {
    add(Array.from(upload.files, file => ({ file, title: file.name })))
    upload.value = ''
  }
  let preparing = false
  async function use(source) {
    if (preparing || signal.aborted) return
    preparing = true
    try {
      const file = source instanceof Blob ? source :
        await pictureFile(source, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
      add([{ file, title: file.name || label }])
    } catch {
      if (!signal.aborted) toast('Could not open the source. Choose a local file.')
    } finally {
      preparing = false
    }
  }
  library.onclick = () => assets(use)
  link.onclick = () => {
    const value = url.value.trim()
    let parsed
    try { parsed = new URL(value) } catch { /* Report the problem below. */ }
    if (!value.startsWith('https://') || parsed?.protocol !== 'https:' || parsed.username || parsed.password || !url.reportValidity())
      return toast('Use a public HTTPS link without sign-in details.')
    add([{ url: value, title: parsed.host + parsed.pathname }])
    url.value = ''
  }
  draw()
  const key = name === 'end_image_url' ? 'endImage' : type
  if (draft.sources[key] && !entries.length) {
    void use(draft.sources[key]).then(() => {
      if (!signal.aborted) delete draft.sources[key]
    })
  }
  return {
    entries,
    validate(reserved) {
      if (preparing) throw Error('Wait for the file to open, then review again.')
      if (url.value.trim()) throw Error('Add the link or clear it before continuing.')
      if ((required || entries.length) && entries.length + reserved < (min_items ?? 1))
        throw Error('Choose ' + label.toLowerCase() + ' to continue.')
      if (entries.length + reserved > max) throw Error(label + ' can use up to ' + max + ' files including saved elements.')
      for (const item of entries) {
        if (item.invalid) throw Error('Remove the unreadable file from ' + label + '.')
        if (measure && !(item.seconds >= measure.min && item.seconds <= measure.max))
          throw Error(label + ' must be ' + measure.min + '–' + measure.max + ' seconds long.')
      }
    },
  }
}

function savedElements({ runner, signal }, root) {
  const group = element('div')
  group.className = 'iaWide'
  group.innerHTML = `<div class="row"><button type="button">Load saved elements</button>
    <a href="https://platform.imagine.art/elements" target="_blank" rel="noopener noreferrer">Manage at ImagineArt ↗</a></div>
    <small role="status">Use a saved character, prop or location as a reference.</small>
    <select aria-label="Add a saved element" hidden></select><div class="row"></div>`
  const prompt = root.querySelector('[name=prompt]')
  const load = group.querySelector('button')
  const status = group.querySelector('small')
  const select = group.querySelector('select')
  const chosen = group.lastElementChild
  const selected = new Map()
  function mention(handle) {
    return new RegExp('@' + handle + '(?![a-z0-9-])', 'gi')
  }
  function edit(text) {
    prompt.value = text.trim()
    prompt.dispatchEvent(new Event('input', { bubbles: true }))
  }
  load.onclick = async () => {
    load.disabled = true
    status.textContent = 'Checking your saved elements…'
    try {
      const { elements } = await runner.media({ provider: 'imagineart', action: 'elements' }, signal)
      if (signal.aborted) return
      const list = elements.filter(item => /^[a-z0-9-]{1,64}$/.test(item.handle))
      select.replaceChildren(new Option('Choose a saved element', ''))
      for (const item of list)
        select.add(new Option(item.name + ' · @' + item.handle + ' · ' + item.type, item.id))
      select.hidden = !list.length
      status.textContent = list.length
        ? 'Each element uses a photo slot. Keep its @name in the prompt.'
        : 'No saved elements found. Create one at ImagineArt, then load again.'
      select.onchange = () => {
        const item = list.find(entry => entry.id === select.value)
        select.value = ''
        if (!item || selected.has(item.id)) return
        if (selected.size === 20) {
          status.textContent = 'Remove an element before adding another. The maximum is 20.'
          return
        }
        selected.set(item.id, item)
        if (!mention(item.handle).test(prompt.value)) edit(prompt.value + ' @' + item.handle)
        const remove = element('button', 'Remove @' + item.handle)
        remove.type = 'button'
        remove.onclick = () => {
          selected.delete(item.id)
          remove.remove()
          edit(prompt.value.replace(mention(item.handle), ''))
        }
        chosen.append(remove)
      }
    } catch (error) {
      if (!signal.aborted) status.textContent = error.message
    } finally {
      load.disabled = false
    }
  }
  root.append(group)
  return validate => {
    const elements = [...selected.values()]
    if (validate) for (const item of elements) {
      if (!mention(item.handle).test(prompt.value))
        throw Error('Include @' + item.handle + ' in the prompt or remove the saved element.')
    }
    return elements
  }
}

// Only controls declared by the selected SDK model contribute to its input.
export function imagineFields(ctx, root, model, cost, draft, example, change) {
  const media = new Map()
  const controls = new Map()
  const settings = draft.settings[model.id] ??= {}
  let draftSeconds
  root.replaceChildren()
  for (const field of model.inputs) {
    const { name, kind, required } = field
    const group = element('div')
    root.append(group)
    if (kind === 'url' || kind === 'url_list') {
      media.set(field, mediaField(ctx, field, group, draft, change))
      continue
    }
    const label = element('label', titles[name] || name.replaceAll('_', ' '))
    const preferred = draft.defaults[name]
    const supported = kind === 'enum' ? field.values.includes(String(preferred))
      : kind === 'int' && Number.isSafeInteger(preferred) && preferred >= field.min && preferred <= field.max
    const initial = settings[name] ?? (supported ? preferred : cost?.factors?.[name]?.default)
    group.append(label)
    let control
    if (kind === 'enum' || kind === 'bool') {
      control = element('select')
      if (!required && initial == null) control.add(new Option('Model default', ''))
      if (kind === 'bool') {
        control.add(new Option('Yes', 'true'))
        control.add(new Option('No', 'false'))
      } else {
        for (const value of field.values)
          control.add(new Option(name === 'scale' ? value + '×' : value, value))
      }
      if (initial != null && [...control.options].some(option => option.value === String(initial)))
        control.value = initial
    } else if (kind === 'int') {
      control = element('input')
      control.type = 'number'
      if (field.min != null) control.min = field.min
      if (field.max != null) control.max = field.max
      control.value = initial ?? ''
      if (field.min != null && field.max != null)
        group.append(element('small', field.min + '–' + field.max))
    } else if (kind === 'string') {
      group.className = 'iaWide'
      control = element('textarea')
      control.rows = 3
      if (field.min_length != null) control.minLength = field.min_length
      if (field.max_length != null) control.maxLength = field.max_length
      control.value = name === 'prompt' ? draft.prompt : initial || ''
      if (name === 'prompt') {
        control.placeholder = example || ''
        if (!required) label.append(' (optional)')
        const use = element('button', 'Use example')
        use.type = 'button'
        use.onclick = () => {
          control.value = example
          control.dispatchEvent(new Event('input', { bubbles: true }))
          control.focus()
        }
        group.append(use)
      }
    } else if (kind === 'draft') {
      control = element('input')
      control.value = initial || ''
      const duration = element('label', 'Draft seconds for estimate')
      draftSeconds = secondsBox(field.measure)
      draftSeconds.value = draft.length || ''
      draftSeconds.oninput = () => { draft.length = draftSeconds.value }
      duration.append(draftSeconds)
      group.className = 'iaWide'
      group.append(element('small', 'Paste the generation ID of a completed ' +
        field.from.input.resolution + ' draft from ' + field.from.models.join(' or ') + '.'), duration)
    } else {
      throw Error('Update OpenKrea to use the new settings on this model.')
    }
    control.name = name
    control.required = !!required || (kind === 'int' && initial != null)
    control.oninput = () => {
      if (name === 'prompt') draft.prompt = control.value
      else settings[name] = control.value
    }
    controls.set(field, control)
    label.append(control)
  }
  const getElements = model.supports_elements && ctx.accountCatalog && root.querySelector('[name=prompt]')
    ? savedElements(ctx, root) : () => []
  return function read(validate = false) {
    const values = {}, seconds = {}, files = []
    const elements = getElements(validate)
    for (const [field, control] of controls) {
      const value = control.value.trim()
      if (validate && ((field.required && !value) || (value && (value.length < field.min_length ||
        (field.max_length != null && value.length > field.max_length)))))
        throw Error('Check the length of ' + (titles[field.name] || field.name) + '.')
      if (value) values[field.name] = field.kind === 'bool' ? value === 'true'
        : field.kind === 'int' ? Number(value) : value
    }
    if (draftSeconds) seconds.draft_id = draftSeconds.valueAsNumber
    for (const [field, input] of media) {
      if (validate) {
        const reserved = ['image_urls', 'reference_image_urls'].includes(field.name) ? elements.length :
          field.name === 'reference_audio_urls' ? elements.filter(item => item.hasVoice).length : 0
        input.validate(reserved)
      }
      if (!input.entries.length) continue
      if (field.measure)
        seconds[field.name] = input.entries.reduce((sum, item) => sum + item.seconds, 0)
      files.push(...input.entries)
    }
    if (validate && files.reduce((sum, item) => sum + (item.file?.size || 0), 0) > uploadLimit)
      throw Error('Use public links or keep local uploads under 11 MiB in total.')
    async function encode(signal) {
      const input = { ...values }
      for (const [field, { entries }] of media) {
        if (!entries.length) continue
        const encoded = []
        for (const item of entries) {
          signal.throwIfAborted()
          encoded.push(item.file ? await dataURL(item.file) : item.url)
        }
        input[field.name] = field.kind === 'url' ? encoded[0] : encoded
      }
      return input
    }
    return { values, seconds, files, elements, encode }
  }
}
