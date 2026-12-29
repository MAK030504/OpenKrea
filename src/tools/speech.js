import { speak } from '../local/voice/client.ts'
import { media } from './media.js'
import './speech.css'

export function speech(ctx) {
  const { $, screen, signal, save, state, params, openTool, runner } = ctx
  if (params.get('provider') === 'fal') {
    media(ctx)
    const back = document.createElement('a')
    back.href = '#speech'
    back.textContent = '← Use free speech on this device'
    screen.firstElementChild.prepend(back)
    return
  }
  screen.innerHTML = `<div class="library speechView">
    <form id="voiceForm" class="studioPanel">
      <div class="row"><span class="voiceBadge">Free on this device</span>
      <span class="space"></span><a href="#speech?provider=fal">Use fal · Paid</a></div>
      <h1>Text to speech</h1>
      <label class="voiceScript">English script
        <textarea id="voiceText" required maxlength="1200" rows="6" placeholder="Write a line of narration…"></textarea>
      </label>
      <div class="row">
        <label>Voice<select id="localVoice">
          <option value="af_heart">Heart</option><option value="af_bella">Bella</option>
          <option value="am_michael">Michael</option><option value="am_adam">Adam</option>
        </select></label>
        <label>Speed<input type="range" id="voiceSpeed" min="0.6" max="1.6" step="0.05" value="1">
          <output id="speedNote" for="voiceSpeed">1×</output></label>
      </div>
      <small>Kokoro processes your text here. The first time you use it, your browser may download up to 117 MB of model and speech tools. Your script stays on this device.</small>
      <div class="row">
        <button type="submit" class="primary" id="makeSpeech">Generate speech</button>
        <button type="button" hidden id="stopSpeech">Stop</button>
        <span id="voiceProgress" role="status"></span>
      </div>
      <div class="voiceResult" hidden>
        <audio id="voicePlayer" aria-label="Speech preview" controls></audio>
        <div class="row">
          <button type="button" id="downloadSpeech">Download WAV</button>
          <button type="button" id="trimSpeech">Edit audio</button>
          <button type="button" id="motionSpeech">Use in Motion Studio</button>
        </div>
      </div>
    </form>
  </div>`
  const form = $('voiceForm'),
    script = $('voiceText'),
    voice = $('localVoice'),
    speed = $('voiceSpeed')
  const run = $('makeSpeech'),
    stop = $('stopSpeech'),
    status = $('voiceProgress')
  const player = $('voicePlayer'),
    output = player.parentElement
  let active = null,
    audio,
    url
  script.value = state.voiceText || ''
  speed.value = state.speed || '1'
  voice.value = state.voice || 'af_heart'
  const update = () => {
    state.voiceText = script.value
    state.speed = speed.value
    state.voice = voice.value
    $('speedNote').textContent = Number(speed.value).toFixed(2) + '×'
  }
  form.oninput = update
  update()
  function release() {
    player.pause()
    player.removeAttribute('src')
    if (url) URL.revokeObjectURL(url)
    url = undefined
  }
  function working(value) {
    for (const el of [script, voice, speed, run]) el.disabled = value
    stop.hidden = !value
  }
  signal.addEventListener(
    'abort',
    () => {
      active?.abort()
      release()
    },
    { once: true },
  )
  stop.onclick = () => active?.abort()
  $('downloadSpeech').onclick = () => save(audio, 'openkrea-speech.wav')
  $('trimSpeech').onclick = () => openTool('audio', { audio })
  $('motionSpeech').onclick = () => openTool('motion-studio', { audio })
  player.onloadedmetadata = () => {
    $('motionSpeech').disabled = player.duration > 45
    if (player.duration > 45) status.textContent = 'Trim to 45 seconds or less for Motion Studio.'
  }
  form.onsubmit = async (event) => {
    event.preventDefault()
    if (active || signal.aborted) return
    const text = script.value.trim()
    if (!/[a-z0-9]/i.test(text.normalize('NFKD'))) {
      status.textContent = 'Enter English words or numbers.'
      script.focus()
      return
    }
    const controller = (active = new AbortController())
    player.pause()
    working(true)
    try {
      const next = await speak({
        text,
        voice: voice.value,
        speed: Number(speed.value),
        signal: controller.signal,
        localFiles: runner.launched(),
        onStatus: (message) => {
          if (!controller.signal.aborted) status.textContent = message
        },
      })
      controller.signal.throwIfAborted()
      release()
      audio = next
      url = URL.createObjectURL(audio)
      player.src = url
      output.hidden = false
      status.textContent = 'Ready to play'
    } catch (error) {
      status.textContent = controller.signal.aborted ? 'Stopped. You can try again.' : error.message
    } finally {
      active = null
      working(false)
    }
  }
}
