import { speak } from '../local/voice/client.ts'
import { wav } from './wave-file.js'

// Match the Wan graph's 16n+1 frames including the closing picture. Decode
// locally and send only the selected section, never the original audio file.
async function soundtrack(blob, seconds) {
  const context = new OfflineAudioContext(2, (seconds * 16 + 1) * 3000, 48000)
  const source = context.createBufferSource()
  source.buffer = await context.decodeAudioData(await blob.arrayBuffer())
  source.connect(context.destination)
  source.start()
  const audio = await context.startRendering()
  const clip = wav(audio, 0, audio.duration, 1, source.buffer.duration > audio.duration)
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(Error('Cannot open this recording. Choose another audio file.'))
    reader.readAsDataURL(clip)
  })
}

export function clipSound({ host, draft, runner, signal, note, dialog, run }) {
  host.innerHTML = `<summary>Sound <span></span></summary>
    <label>Soundtrack<select data-sound-mode>
      <option value="silent">Silent</option><option value="upload">Audio from this device</option>
      <option value="voice">Read my script aloud</option>
    </select></label>
    <label data-track hidden>Audio file · up to 16 MB<input type="file" accept="audio/*"></label>
    <div data-script hidden>
      <label>English script<input maxlength="120" placeholder="Watch the little boat set sail."></label>
      <label>Voice<select><option value="af_heart">Heart</option><option value="af_bella">Bella</option>
      <option value="am_adam">Adam</option><option value="am_michael">Michael</option></select></label>
      <small>Kokoro reads your words on this device. The first use may download about 124 MB.</small>
      <button type="button" data-speak>Make voiceover</button>
    </div>
    <audio hidden controls preload="metadata" aria-label="Soundtrack preview"></audio>
    <small data-length></small>`
  const mode = host.querySelector('[data-sound-mode]')
  const track = host.querySelector('[data-track]')
  const script = host.querySelector('[data-script]')
  const text = script.querySelector('input')
  const voice = script.querySelector('select')
  const speakButton = host.querySelector('[data-speak]')
  const player = host.querySelector('audio')
  const length = host.querySelector('[data-length]')
  const name = host.querySelector('summary span')
  mode.value = draft.soundMode || 'silent'
  text.value = draft.script || ''
  voice.value = draft.voice || 'af_heart'
  let controller, revision = 0

  function sync() {
    draft.soundMode = mode.value
    track.hidden = mode.value !== 'upload'
    script.hidden = mode.value !== 'voice'
    name.textContent = mode.value === 'silent' ? '· Off' : mode.value === 'voice' ? '· Voiceover' : '· Audio file'
    player.hidden = !draft.track || !draft.soundData
    if (player.hidden) player.removeAttribute('src')
    else if (player.src !== draft.soundData) player.src = draft.soundData
    length.textContent = mode.value === 'silent' ? '' :
      'Listen to the part that will play. Longer recordings stop at the end of the video.'
  }
  function clear() {
    revision++
    controller?.abort()
    player.pause()
    delete draft.track
    delete draft.soundData
    run.disabled = false
    sync()
  }
  async function prepare() {
    const file = draft.track
    if (!file) return
    const current = ++revision
    run.disabled = true
    delete draft.soundData
    sync()
    try {
      const data = await soundtrack(file, +draft.seconds)
      if (current !== revision || signal.aborted) return
      draft.soundData = data
      draft.soundSeconds = draft.seconds
      sync()
      note('Sound is ready. Play the preview before generating.')
    } catch {
      if (current === revision) {
        clear()
        note('This audio could not be read. Try a short WAV or MP3.')
      }
    } finally {
      if (current === revision) run.disabled = false
    }
  }
  mode.onchange = () => {
    track.querySelector('input').value = ''
    clear()
  }
  track.querySelector('input').onchange = (event) => {
    const file = event.target.files[0]
    clear()
    if (!file) return
    if (file.size > 16 * 1024 * 1024) return note('Choose an audio file under 16 MB.')
    draft.track = file
    prepare()
  }
  text.oninput = voice.onchange = () => {
    draft.script = text.value
    draft.voice = voice.value
    clear()
  }
  speakButton.onclick = async () => {
    if (controller) return controller.abort()
    if (!text.value.trim()) return note('Write a short English script first.')
    clear()
    controller = new AbortController()
    const active = AbortSignal.any([signal, controller.signal])
    text.disabled = voice.disabled = run.disabled = mode.disabled = true
    speakButton.textContent = 'Stop voiceover'
    try {
      const recording = await speak({
        text: text.value.trim(), voice: voice.value, speed: 1, signal: active,
        localFiles: runner.launched(), onStatus: note,
      })
      active.throwIfAborted()
      draft.track = recording
      await prepare()
    } catch (error) {
      note(active.aborted ? 'Voiceover stopped.' : error.message)
    } finally {
      controller = undefined
      text.disabled = voice.disabled = run.disabled = mode.disabled = false
      speakButton.textContent = 'Make voiceover'
    }
  }
  dialog.addEventListener('close', () => {
    controller?.abort()
    player.pause()
  })
  signal.addEventListener('abort', () => player.pause(), { once: true })
  sync()
  if (draft.track && (!draft.soundData || draft.soundSeconds !== draft.seconds)) prepare()
  return {
    resize: prepare,
    audio() {
      player.pause()
      if (mode.value === 'silent') return
      if (!draft.soundData || draft.soundSeconds !== draft.seconds) {
        host.open = true
        throw Error(mode.value === 'voice' ? 'Make the voiceover or choose Silent.' : 'Add audio or choose Silent.')
      }
      return draft.soundData
    },
  }
}
