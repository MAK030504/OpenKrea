import { readMovie } from './movie-reader.js'
import { inspectTracks } from './transfer-tracks.js'
import { surface } from './references.js'

// Sample matching times. Fast pans and flashes can look like cuts, so keep the
// original available for a human comparison instead of assigning a quality score.
async function observations(reader, file, signal, progress) {
  const { classify } = await import('./restore-frames.js')
  const context = surface(96, 54).getContext('2d', { willReadFrequently: true })
  const count = Math.min(160, Math.ceil(reader.duration * 8))
  const cuts = []
  let previous, moves = 0
  for (let index = 0; index < count; index++) {
    const time = index * reader.duration / count
    const video = await reader.seek(time)
    signal.throwIfAborted()
    context.drawImage(video, 0, 0, 96, 54)
    const pixels = context.getImageData(0, 0, 96, 54).data
    if (previous) {
      const kind = classify(previous, pixels)
      if (kind === 'cut') cuts.push(time)
      if (kind === 'move') moves++
    }
    previous = pixels
    progress(index + 1, count)
  }
  const tracks = file.type === 'video/webm' ? null : await inspectTracks(file).catch(() => null)
  const sound = !tracks ? 'check sound by ear' : tracks.audio ? 'sound track present' : 'no sound track'
  const timing = cuts.length ? cuts.map(t => t.toFixed(2) + 's').join(', ') : 'none detected'
  return reader.duration.toFixed(2) + 's · ' + sound + '\nMovement in ' + moves + ' of ' +
    (count - 1) + ' sampled intervals. Possible cuts — ' + timing
}

function syncPlayback(section, pair, signal) {
  const [source, edit] = pair.map(item => item.video)
  const button = section.querySelector('button')
  const range = section.querySelector('input')
  const sound = section.querySelector('select')
  const time = section.querySelector('span')
  const end = Math.min(source.duration, edit.duration)
  range.max = end
  function show(t) {
    range.value = t
    time.textContent = t.toFixed(2) + ' / ' + end.toFixed(2) + ' s'
  }
  function stop() {
    source.pause()
    edit.pause()
    button.textContent = 'Play together'
  }
  function reset(value) {
    source.currentTime = edit.currentTime = value
    show(value)
  }
  range.oninput = () => {
    stop()
    reset(+range.value)
  }
  sound.onchange = () => {
    source.muted = sound.value !== 'source'
    edit.muted = sound.value !== 'result'
  }
  source.ontimeupdate = () => {
    if (source.paused) return
    if (Math.abs(edit.currentTime - source.currentTime) > 0.08) edit.currentTime = source.currentTime
    show(source.currentTime)
  }
  source.onended = edit.onended = () => {
    stop()
    show(end)
  }
  button.onclick = async () => {
    if (!source.paused) return stop()
    if (+range.value >= end - 0.01) reset(0)
    try {
      await Promise.all([source.play(), edit.play()])
      if (!signal.aborted) button.textContent = 'Pause both'
    } catch {
      stop()
      if (!signal.aborted) time.textContent = 'Playback stopped. Use the slider to compare frames.'
    }
  }
  section.querySelector('[data-source]').replaceChildren(source)
  section.querySelector('[data-edit]').replaceChildren(edit)
  reset(0)
  sound.onchange()
  signal.addEventListener('abort', stop, { once: true })
  section.hidden = false
}

export function transferReview({ row, blob, entry, id, signal, toast, selected }) {
  const panel = document.createElement('details')
  panel.className = 'transferReview'
  panel.innerHTML = `<summary>Compare cuts, motion and sound</summary>
    <div>
      <small>Choose the original for this edit. The comparison stays on this device.</small>
      <label>Original clip<input type="file" accept="video/mp4,video/quicktime,video/webm"></label>
      <button type="button" data-current>Use the video selected above</button>
      <output aria-live="polite"></output>
      <div data-view hidden>
        <section><div>Original<div data-source></div></div><div>Result<div data-edit></div></div></section>
        <input aria-label="Compare at time" type="range" min="0" step="0.01" value="0">
        <div class="row"><button type="button">Play together</button><span></span>
          <label>Listen to<select><option value="result">Result</option><option value="source">Original</option><option value="off">Neither</option></select></label>
        </div>
        <small>Check the shared part of both clips. Flashes and quick pans can resemble cuts. Listen for timing as well as sound.</small>
      </div>
      <button type="button" data-stop hidden>Stop comparison</button>
    </div>`
  row.append(panel)
  const current = panel.querySelector('[data-current]')
  const stop = panel.querySelector('[data-stop]')
  const output = panel.querySelector('output')
  const view = panel.querySelector('[data-view]')
  const picker = panel.querySelector('[type=file]')
  let active
  function release() {
    active?.abort()
    active = null
    output.textContent = ''
    stop.hidden = view.hidden = true
  }
  async function compare(original) {
    release()
    if (!original) return
    const session = new AbortController()
    active = session
    const pair = []
    session.signal.addEventListener('abort', () => pair.forEach(reader => reader.close()), { once: true })
    stop.hidden = false
    try {
      const summaries = []
      for (const [name, clip] of [['Original', original], ['Result', blob]]) {
        output.textContent = 'Reading ' + name.toLowerCase() + '…'
        const reader = await readMovie(clip, session.signal)
        if (session.signal.aborted) return reader.close()
        pair.push(reader)
        const summary = await observations(reader, clip, session.signal, (n, count) => {
          output.textContent = name + ' · checking frame ' + n + ' of ' + count
        })
        session.signal.throwIfAborted()
        summaries.push(name + ' · ' + summary)
      }
      const expected = id === 'lipsync' ? 'Listen for the new speech.' :
        entry.keepSound === false ? 'You chose to remove the original sound.' : 'Check that the original sound matches.'
      output.textContent = summaries.join('\n\n') + '\n\n' + expected
      syncPlayback(view, pair, session.signal)
      stop.hidden = true
    } catch (error) {
      if (session.signal.aborted) return
      release()
      toast(error.message || 'Could not compare these clips. Try a different video.')
    }
  }
  panel.ontoggle = () => {
    current.hidden = !selected()
    if (!panel.open) release()
  }
  stop.onclick = release
  picker.onchange = () => {
    compare(picker.files[0])
    picker.value = ''
  }
  current.onclick = () => {
    if (!selected()) return toast('Choose the original clip first.')
    compare(selected())
  }
  // A refreshed job list replaces old rows without leaving the tool.
  const observer = new MutationObserver(() => {
    if (!row.isConnected) dispose()
  })
  function dispose() {
    release()
    observer.disconnect()
    signal.removeEventListener('abort', dispose)
  }
  if (row.parentNode) observer.observe(row.parentNode, { childList: true })
  else queueMicrotask(() => {
    if (row.parentNode) observer.observe(row.parentNode, { childList: true })
    else dispose()
  })
  signal.addEventListener('abort', dispose, { once: true })
}
