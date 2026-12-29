import { cues, resolveVideoPrompt, tagsFor, withCue } from './video-cues.js'
import { button, openDirections, snapshot } from './video-direction-panel.js'

const categories = ['Camera', 'Scene', 'Color', 'Project feed']

function controls({ field, getFrames, signal, db, onEnter, local }) {
  const tools = document.createElement('div')
  tools.className = 'videoDirections'
  const toolbar = document.createElement('div')
  const active = document.createElement('div')
  const mentions = document.createElement('div')
  const hint = document.createElement('small')
  hint.setAttribute('aria-live', 'polite')
  tools.append(toolbar, active, mentions, hint)
  const composer = field.closest('.videoComposer')
  const place = field.closest('.videoPrompt, label') || field
  place.after(tools)
  const change = (text) => {
    field.value = text
    field.dispatchEvent(new Event('input', { bubbles: true }))
  }
  for (const category of categories)
    toolbar.append(button(category, () => {
      const source = Object.values(getFrames()).find(Boolean)
      openDirections({ field, change, source, signal, db, category })
    }))

  function note(message) {
    hint.textContent = message
  }
  if (local && composer) {
    const { choose, assets, upload, supportsPicture, draft } = local
    function canAttach() {
      if (draft.sending || draft.id) return note('Finish or stop the local clip before changing pictures.')
      if (!supportsPicture()) return note('Your local model needs an update to use pictures. Open Local video to check again.')
      return true
    }
    async function attach(src) {
      if (!canAttach() || signal.aborted) return
      note('Opening the picture…')
      const previous = getFrames().start
      await choose(src, 'start')
      if (!getFrames().start || getFrames().start === previous)
        note('The starting picture did not change. Try a different image.')
    }
    toolbar.prepend(
      button('+ Picture', () => { if (canAttach()) assets(attach) }),
      button('Upload', () => { if (canAttach()) upload(attach) }),
    )
    async function importPicture(event) {
      const files = (event.clipboardData || event.dataTransfer).files
      if (!files.length) return
      event.preventDefault()
      event.stopPropagation()
      const [file] = files
      if (files.length !== 1 || !/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 25 * 1024 ** 2)
        return note('Choose one PNG, JPEG or WebP under 25 MB.')
      const url = URL.createObjectURL(file)
      try {
        await attach(url)
      } finally {
        URL.revokeObjectURL(url)
      }
    }
    composer.addEventListener('drop', importPicture, { signal })
    composer.addEventListener('paste', importPicture, { signal })
  }

  const atCaret = () =>
    /(?<![\p{L}\p{N}_.+-])@([\w-]*)$/u.exec(field.value.slice(0, field.selectionStart))
  function insert(key) {
    const text = field.value
    const start = atCaret()?.index ?? field.selectionStart
    const end = field.selectionEnd
    const space = (part) => part && !/\s/.test(part) ? ' ' : ''
    const word = space(text[start - 1]) + '@' + key + (end === text.length ? ' ' : space(text[end]))
    if (text.length + word.length - (end - start) > field.maxLength)
      return note('Shorten the description before adding a picture name.')
    field.setRangeText(word, start, end, 'end')
    field.focus()
    field.dispatchEvent(new Event('input', { bubbles: true }))
  }

  let matches = []
  let position = 0
  const thumbs = new Map()
  function refresh() {
    active.replaceChildren()
    for (const name of tagsFor(field.value)) {
      const cue = cues.find((item) => item.name === name)
      active.append(button(name + ' ×', () => change(withCue(field.value, cue, true))))
    }
    mentions.replaceChildren()
    const frames = getFrames()
    const attached = Object.keys(frames).filter((key) => frames[key])
    for (const key of thumbs.keys()) if (!frames[key]) thumbs.delete(key)
    const token = atCaret()
    matches = token ? attached.filter((key) => key.startsWith(token[1].toLowerCase())) : []
    position = 0
    for (const key of attached) {
      const add = button('@' + key, () => insert(key))
      add.dataset.frame = key
      if (composer) {
        if (thumbs.get(key)?.source !== frames[key]) {
          const thumb = new Image()
          thumb.alt = ''
          thumb.src = frames[key]
          thumbs.set(key, { thumb, source: frames[key] })
        }
        add.prepend(thumbs.get(key).thumb)
      }
      if (matches[0] === key) add.classList.add('cueMatch')
      mentions.append(add)
      if (composer && local) {
        const remove = button('×', () => {
          if (local.draft.id || local.draft.sending)
            return note('Finish or stop the clip before removing a picture.')
          local.setPicture(undefined, key)
        })
        remove.setAttribute('aria-label', 'Remove ' + key + ' picture')
        mentions.append(remove)
      }
    }
    try {
      if (matches.length) return note('Enter adds the highlighted picture name. Arrows change the selection.')
      resolveVideoPrompt(field.value, frames)
      note(attached.length
        ? (composer ? 'ImagineArt can use start and end pictures. Middle pictures require Local video. ' : '') +
          'Type @ or tap a picture name to refer to its subject.'
        : '')
    } catch (error) {
      note(error.message)
    }
  }
  field.addEventListener('keydown', (event) => {
    if (event.isComposing || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return
    if (matches.length && ['ArrowUp', 'ArrowDown'].includes(event.key)) {
      event.preventDefault()
      position = (position + (event.key === 'ArrowUp' ? -1 : 1) + matches.length) % matches.length
      for (const el of mentions.querySelectorAll('[data-frame]'))
        el.classList.toggle('cueMatch', el.dataset.frame === matches[position])
    }
    if (event.key === 'Enter' && (matches.length || onEnter)) {
      event.preventDefault()
      if (matches.length) insert(matches[position])
      else onEnter()
    }
  }, { signal })
  for (const event of ['input', 'click', 'selectionchange'])
    field.addEventListener(event, refresh, { signal })
  refresh()
  return refresh
}

export function mountVideoDirection(options) {
  const { getFrames, prompt, dialog, menu, db, signal, open, draft } = options
  const shared = { db, signal, getFrames }
  const inner = dialog.querySelector('textarea[name=prompt]')
  const refreshPanel = controls({ ...shared, field: inner })
  const refreshDraft = menu
    ? controls({ ...shared, field: prompt, onEnter: open, local: options })
    : () => {}
  dialog.addEventListener('close', refreshDraft, { signal })
  return {
    changed() {
      refreshPanel()
      refreshDraft()
    },
    resolve(text) {
      const resolved = resolveVideoPrompt(text, getFrames())
      draft.pendingDirection = snapshot(text)
      return resolved
    },
  }
}

export function mountPaidDirection({ prompt, db, signal, getFrame, image }) {
  const getFrames = () => image ? { start: getFrame() } : {}
  const refresh = controls({ field: prompt, db, signal, getFrames })
  const picture = prompt.form.querySelector('#mediaThumb')
  if (picture) {
    const observer = new MutationObserver(refresh)
    observer.observe(picture, { attributes: true, attributeFilter: ['src'] })
    signal.addEventListener('abort', () => observer.disconnect(), { once: true })
  }
  let submitted
  return {
    resolve(text) {
      const resolved = resolveVideoPrompt(text || '', getFrames())
      submitted = snapshot(text || '')
      return resolved
    },
    snapshot: () => submitted,
  }
}
