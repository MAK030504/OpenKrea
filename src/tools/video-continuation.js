import { canFinish, planShots, shotRatios } from '../../runtime/adapters/shot-plan.mjs'
import { lastPicture, endingVideo } from './video-ending.js'
import { keepClip, listClips, shotHistory } from './shot-history.js'
import { imagineChoice } from './video-provider.js'

function shotList(root, first) {
  const list = root.querySelector('[data-shots]')
  const add = root.querySelector('[data-add]')
  const values = () => Array.from(list.children, row => ({
    text: row.querySelector('textarea').value,
    seconds: row.querySelector('input').valueAsNumber,
  }))
  function count() {
    const duration = values().reduce((total, shot) => total + (shot.seconds || 0), 0)
    root.querySelector('output').textContent = duration + ' of 30 seconds'
    add.disabled = duration >= 30 || list.children.length >= 30
    Array.from(list.children).forEach((row, i) => {
      row.querySelector('span').textContent = 'Shot ' + (i + 1)
      row.querySelector('button').hidden = list.children.length === 1
    })
  }
  function append(text, seconds) {
    const row = document.createElement('div')
    row.innerHTML = '<label><span></span><textarea rows="2" required maxlength="2000" placeholder="A kingfisher dives beneath the river surface"></textarea></label><label>Seconds<input type="number" required min="1" max="30"></label><button type="button">Remove</button>'
    row.querySelector('textarea').value = text
    row.querySelector('input').value = seconds
    row.querySelector('button').onclick = () => { row.remove(); count() }
    list.append(row)
    count()
  }
  append(first, 5)
  list.oninput = count
  add.onclick = () => {
    const total = values().reduce((t, x) => t + (x.seconds || 0), 0)
    append('', Math.min(4, 30 - total))
    list.lastElementChild.querySelector('textarea').focus()
  }
  root.querySelector('[data-example]').onclick = () => {
    if (values().some(x => x.text.trim()) && !confirm('Replace the current shot descriptions with an example?')) return
    list.replaceChildren()
    append('Wide shot at sunrise. A blue kingfisher watches the river from a reed.', 4)
    append('Underwater close-up as the same bird dives past a silver fish.', 3)
  }
  return values
}

export function videoContinuation(context, { menu, prompt, result, draft, dialog, chooseStart, supportsKeyframes }) {
  const { $, signal } = context
  const local = document.createElement('button')
  local.type = 'button'
  local.textContent = 'Save & continue from last frame'
  local.hidden = true
  const paid = document.createElement('button')
  paid.type = 'button'
  paid.textContent = 'Extend with fal · Paid'
  const imagine = imagineChoice(context, 'video', 'Use last frame in ImagineArt', async () => {
    const clip = draft.clip
    if (!clip || draft.id || draft.sending) throw Error('Wait for the local clip to finish.')
    const source = await lastPicture(clip, signal)
    if (!dialog.open || draft.clip !== clip || draft.id || draft.sending) return
    return { source, ratio: draft.ratio, seconds: +draft.seconds }
  })
  result.querySelector('.row').append(imagine, local, paid)
  const sync = () => {
    const visible = dialog.open && !result.hidden && !draft.id && !draft.sending && supportsKeyframes()
    if (local.hidden === visible) local.hidden = !visible
  }
  const watch = new MutationObserver(sync)
  watch.observe(dialog, { subtree: true, attributes: true, attributeFilter: ['hidden', 'disabled', 'open'] })
  signal.addEventListener('abort', () => watch.disconnect(), { once: true })
  local.onclick = async () => {
    local.disabled = true
    const clip = draft.clip
    try {
      const frame = await lastPicture(clip, signal)
      if (!dialog.open || clip !== draft.clip || draft.id || draft.sending) return
      const save = result.querySelector('[data-save]')
      if (!draft.saved && !save.disabled) await save.onclick()
      if (dialog.open && clip === draft.clip && draft.saved && !draft.id && !draft.sending) {
        await chooseStart(frame)
        dialog.querySelector('textarea[name=prompt]').focus()
      }
    } catch {
      dialog.querySelector('[role=status]').textContent = 'Could not read the last frame. Try a different clip.'
    } finally {
      local.disabled = false
    }
  }
  let panel
  function open(clip) {
    menu?.close()
    dialog.close()
    panel ??= createPlanner(context, prompt.value)
    panel(clip)
  }
  paid.onclick = () => open({ id: draft.savedId || crypto.randomUUID(), name: draft.name, blob: draft.clip })
  if (menu) {
    const option = document.createElement('button')
    option.innerHTML = '<b>Seedance 2.5</b><small>Plan shots or extend a clip · fal key · Paid</small>'
    option.onclick = () => open()
    menu.append(option)
    const link = document.createElement('button')
    link.textContent = 'Shots & extensions · Paid fal'
    link.onclick = () => open()
    link.dataset.shotPlanner = ''
    const composer = $('localVideo').closest('.videoComposer')
    const links = composer.querySelector('.relatedTools') || composer.lastElementChild
    links.append(link)
  }
}

function createPlanner(context, first) {
  const { runner, signal, screen, db, $ } = context
  const panel = document.createElement('dialog')
  panel.className = 'shotPlanner'
  panel.setAttribute('aria-label', 'Plan or extend video')
  panel.innerHTML = `<header><h2>Plan or extend video</h2><button aria-label="Close shot planner" data-close>×</button></header>
    <p>Describe a series of shots or upload a clip to continue the action.</p>
    <small>Seedance 2.5 · Paid through your fal account. Each draft and final render costs extra.</small>
    <form><fieldset>
      <div class="row"><button type="button" data-import>Choose a video to extend</button>
      <input type="file" accept="video/mp4,video/webm,video/quicktime" hidden>
      <select aria-label="Video from Files" data-files hidden></select></div>
      <div data-source hidden><video controls playsinline></video>
      <div class="row"><b></b><button type="button" data-clear>Remove video</button></div>
      <small>Use 1.8–120 seconds of video. Only the last 30 seconds or less will be sent, without sound. Your original stays in Files.</small>
      <label class="check"><input type="checkbox" name="rights"> I have permission to share this clip and edit everyone shown.</label></div>
      <div data-shots></div>
      <div class="row"><button type="button" data-add>Add shot</button><button type="button" data-example>Try an example</button><output></output></div>
      <small>Use 4–30 seconds in total. Timings guide the cuts in one video.</small>
      <div class="row"><label>Shape<select name="ratio"></select></label>
      <label>Quality<select name="quality"><option value="draft">480p draft · 14 days to finish</option>
      <option>480p</option><option>720p</option><option>1080p</option><option value="4k">4K</option></select></label>
      <label class="check"><input name="sound" type="checkbox" checked>Generate sound</label></div>
      <button type="submit" class="primary">Review paid video</button>
    </fieldset></form>
    <button type="button" data-pair>Set up fal</button>
    <div class="row"><progress max="100" hidden></progress><button data-stop hidden>Stop preparation</button></div>
    <p role="status" aria-live="polite"></p><div data-history></div>`
  screen.append(panel)
  const q = selector => panel.querySelector(selector)
  const form = q('form')
  const field = name => form.elements.namedItem(name)
  const note = message => { q('[role=status]').textContent = message }
  const shots = shotList(panel, first)
  const progress = q('progress')
  const files = q('[data-files]')
  const sourceVideo = q('[data-source] video')
  for (const ratio of shotRatios) field('ratio').add(new Option(ratio))
  let source, sourceURL, clips = [], preparing, busy = false
  const imagine = imagineChoice({ ...context, toast: note }, 'video', 'Open shots in ImagineArt', async () => {
    const { prompt, duration } = planShots(shots())
    const clip = source
    const frame = clip && await lastPicture(clip.blob, signal)
    if (busy || !panel.open || clip !== source) return
    return { prompt, seconds: +duration, ratio: clip ? undefined : field('ratio').value, source: frame }
  })
  const hint = document.createElement('small')
  hint.textContent = 'ImagineArt uses your shot list and only the last picture of any attached video. Choose sound and quality there.'
  q('[type=submit]').before(imagine, hint)
  function connection() {
    const ready = runner.hostedReady('fal')
    q('[data-pair]').hidden = ready
    q('button[type=submit]').hidden = !ready
  }
  function changed(item) {
    if (item && !clips.some(x => x.id === item.id)) clips.unshift(item)
    files.replaceChildren(new Option('Extend from Files…', ''))
    for (const clip of clips) files.add(new Option(clip.name, clip.id))
    files.hidden = !clips.length
  }
  function extend(item) {
    if (busy) return
    if (sourceURL) URL.revokeObjectURL(sourceURL)
    source = item
    field('rights').checked = false
    field('rights').required = !!item
    field('ratio').parentElement.hidden = !!item
    q('[data-source]').hidden = !item
    if (item) {
      sourceURL = URL.createObjectURL(item.blob)
      q('[data-source] b').textContent = item.name
      sourceVideo.src = sourceURL
      panel.scrollTop = 0
    } else sourceVideo.removeAttribute('src')
    files.value = ''
  }
  const history = shotHistory(context, { panel, extend, finish, changed, note })
  // A launcher may still be reading the provider list when the user opens Video.
  const pairing = new MutationObserver(connection)
  pairing.observe($('connection'), { childList: true, characterData: true, subtree: true })
  signal.addEventListener('abort', () => pairing.disconnect(), { once: true })
  q('[data-import]').onclick = () => q('[type=file]').click()
  q('[type=file]').onchange = event => {
    const clip = event.target.files[0]
    event.target.value = ''
    if (clip) extend({ id: crypto.randomUUID(), name: clip.name, blob: clip })
  }
  files.onchange = () => extend(clips.find(item => item.id === files.value))
  q('[data-clear]').onclick = () => extend()
  q('[data-pair]').onclick = () => runner.pair('fal')
  $('settings').addEventListener('close', connection, { signal })
  q('[data-stop]').onclick = () => preparing?.abort()
  q('[data-close]').onclick = () => panel.close()
  function close() {
    history.close()
    preparing?.abort()
    sourceVideo.pause()
  }
  panel.onclose = close
  signal.addEventListener('abort', () => {
    close()
    if (sourceURL) URL.revokeObjectURL(sourceURL)
  }, { once: true })

  async function submit(payload, detail, parent, summary) {
    if (busy) return note('Wait for the current request to finish sending.')
    if (!runner.hostedReady('fal')) return runner.pair('fal')
    if (!confirm(detail + '\n\nCharge my fal account for this Seedance 2.5 request? The final fee depends on the video and may include input footage.')) return
    busy = q('fieldset').disabled = true
    let sent = false
    try {
      if (payload.kind === 'shot-extend') {
        preparing = new AbortController()
        const cancel = preparing.signal
        q('[data-stop]').hidden = progress.hidden = false
        progress.value = 0
        note('Preparing the ending on this computer…')
        payload.video = await endingVideo(parent.blob, cancel, value => { progress.value = value })
        cancel.throwIfAborted()
        await keepClip(db, parent)
        cancel.throwIfAborted()
        changed(parent)
        preparing = undefined
        q('[data-stop]').hidden = progress.hidden = true
      }
      if (!panel.open || signal.aborted) return
      if (!runner.hostedReady('fal')) throw Error('Reconnect fal before sending.')
      note('Sending your request…')
      sent = true
      const job = await runner.media({ ...payload, confirmed: true, action: 'submit' })
      if (!job.requestId || !job.startedAt) throw Error('Missing request.')
      note('Sent. Your video will be saved in Files after it downloads.')
      await history.record({
        ...job, kind: payload.kind, summary, resolution: payload.resolution,
        parentId: parent?.id, sourceName: parent?.name,
      })
      if (panel.open) q('[data-history]').scrollIntoView({ block: 'nearest' })
    } catch (error) {
      note(sent ? 'Could not confirm submission. Check your fal queue before sending again.'
        : preparing?.signal.aborted ? 'Stopped before sending. No video was uploaded.'
        : error.name === 'QuotaExceededError' ? 'Free up space in Files before extending this clip.'
        : error.message)
    } finally {
      preparing = undefined
      q('[data-stop]').hidden = progress.hidden = true
      busy = q('fieldset').disabled = false
      connection()
    }
  }

  function finish(job, resolution) {
    if (!canFinish(job)) return note('The draft is missing or expired. Make a new preview.')
    submit({
      kind: 'shot-finish', draftId: job.draftId, startedAt: job.startedAt, resolution,
    }, 'Finish the draft from ' + new Date(job.startedAt).toLocaleString() + ' at ' + resolution +
      ' with the same account. This adds a full render charge.', { id: job.fileId, name: '480p draft' }, job.summary)
  }
  form.onsubmit = event => {
    event.preventDefault()
    const values = shots()
    const resolution = field('quality').value
    const sound = field('sound').checked
    const ratio = field('ratio').value
    try {
      const { prompt, duration } = planShots(values, !!source)
      const detail = [
        source ? 'Send the silent ending of ' + source.name + ' and the directions below.' : 'Send these directions.',
        duration + ' s · ' + (source ? 'Match video' : ratio) + ' · ' +
          (resolution === 'draft' ? '480p draft' : resolution) + ' · ' + (sound ? 'With sound' : 'Silent'),
        prompt,
      ].join('\n')
      submit({
        kind: source ? 'shot-extend' : 'shot-plan', shots: values, resolution, sound, ratio,
        rights: field('rights').checked,
      }, detail, source, values.map(shot => shot.text.trim()).join(' → '))
    } catch (error) {
      note(error.message)
    }
  }
  return async clip => {
    connection()
    panel.showModal()
    panel.scrollTop = 0
    if (clip) extend(clip)
    try {
      clips = await listClips(db)
      changed()
      await history.load(clips)
    } catch {
      note('Could not open saved videos. Allow browser storage and reopen this panel.')
    }
  }
}
