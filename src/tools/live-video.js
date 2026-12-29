import { saveRecording } from './audio-files.js'
import { recordClip, startSession } from './live-session.js'
import { pictureFile } from './references.js'

export function director(ctx, stopCapture) {
  const { $, runner, signal, save, toast, flatten } = ctx
  const dialog = document.createElement('dialog')
  dialog.className = 'liveDirector'
  dialog.setAttribute('aria-label', 'Live video')
  dialog.innerHTML = `
    <div class="row"><h2>Live video</h2><span class="space"></span>
      <button data-close>Close</button></div>
    <p>Describe a scene, then steer the same shot with new directions as it plays.</p>
    <section data-setup hidden>
      <b>Use your own Odyssey key</b>
      <p>Open <strong>Start with provider</strong> in your downloaded studio. Choose Odyssey, enter your key in the launcher and open Realtime → Live video in that window.</p>
      <div class="row"><button data-pair>Open connection settings</button><button data-check>Check again</button></div>
    </section>
    <form data-config hidden>
      <label>First shot<textarea maxlength="1200" required rows="3">A blue paper boat drifts under a garden bridge. Follow it just above the water.</textarea></label>
      <div class="row">
        <label>Start from<select data-source>
          <option value="text">Text only</option><option value="draw">Current drawing</option>
          <option value="file">Upload a picture</option>
        </select></label>
        <label>Frame<select data-orientation><option>Landscape</option><option>Portrait</option></select></label>
        <label>Stop after<select data-limit><option value="10">10 s</option><option value="20">20 s</option><option value="30">30 s</option></select></label>
      </div>
      <input type="file" hidden accept="image/png,image/jpeg,image/webp" aria-label="Starting picture">
      <img hidden alt="First frame to send">
      <p>Odyssey receives your words and any chosen picture. The service may retain recordings.
        Your silent clip also saves to Files when you stop. Check your plan before starting.</p>
      <label class="liveConsent"><input type="checkbox" required> I approve this paid session and have permission to use the input.</label>
      <button class="primary" data-start>Start paid session</button>
    </form>
    <video hidden muted playsinline autoplay></video>
    <form data-steer hidden>
      <label>Next direction<input required maxlength="1200" placeholder="Turn left and follow the ripples"></label>
      <button class="primary">Send direction</button>
    </form>
    <div class="row"><output data-time></output><button data-stop hidden>Cancel</button>
      <button data-download hidden>Download clip</button></div>
    <p role="status"></p><p role="alert" data-warning hidden></p>`
  document.body.append(dialog)
  const el = (selector) => dialog.querySelector(selector)
  const config = el('[data-config]')
  const steer = el('[data-steer]')
  const video = el('video')
  const picker = el('[type=file]')
  const frame = el('img')
  const source = el('[data-source]')
  const consent = el('[type=checkbox]')
  const stop = el('[data-stop]')
  const download = el('[data-download]')
  const status = (message) => { el('[role=status]').textContent = message }
  const warning = el('[data-warning]')
  function warn(message) {
    if (signal.aborted) return
    if (!dialog.open) return toast(message)
    warning.hidden = false
    warning.textContent = message
  }
  let take, clip, frameURL, clipURL, check
  function clearFrame() {
    consent.checked = false
    if (frameURL) URL.revokeObjectURL(frameURL)
    frameURL = null
    frame.hidden = true
    frame.removeAttribute('src')
  }
  function previewFrame() {
    clearFrame()
    picker.hidden = source.value !== 'file'
    if (source.value === 'draw') frame.src = flatten().toDataURL()
    else if (source.value === 'file' && picker.files[0]) {
      const file = picker.files[0]
      if (file.size > 25 * 1024 ** 2 || !/^image\/(png|webp|jpeg)$/.test(file.type)) {
        picker.value = ''
        return status('Choose a PNG, JPEG or WebP up to 25 MB.')
      }
      frame.src = frameURL = URL.createObjectURL(file)
    } else return
    frame.hidden = false
  }
  source.onchange = () => {
    picker.value = ''
    previewFrame()
  }
  picker.onchange = previewFrame
  config.oninput = (event) => {
    if (event.target !== consent) consent.checked = false
  }
  function clearVideo() {
    video.pause()
    video.srcObject = null
    video.removeAttribute('src')
    video.hidden = true
    if (clipURL) URL.revokeObjectURL(clipURL)
    clipURL = null
  }
  async function inspect() {
    if (take?.ending) return
    check?.abort()
    const request = (check = new AbortController())
    config.hidden = el('[data-setup]').hidden = true
    status('Checking your local connection…')
    try {
      const { configured } = await runner.liveVideo(false, request.signal)
      if (request.signal.aborted) return
      if (configured && window.MediaRecorder && window.RTCPeerConnection &&
        ['video/webm;codecs=vp8', 'video/webm', 'video/mp4'].some((type) => MediaRecorder.isTypeSupported(type))) {
        config.hidden = false
        previewFrame()
        status('Odyssey connected through your launcher. No session has started.')
      } else if (configured) status('Use a browser with live video recording, such as Chrome.')
      else {
        el('[data-setup]').hidden = false
        status('No Odyssey key found. No media has been sent.')
      }
    } catch {
      if (request.signal.aborted) return
      el('[data-setup]').hidden = false
      status('Reopen the local app and check the connection.')
    }
  }
  function finish(reason = 'Stopped.') {
    const run = take
    if (!run || run.ending) return
    run.ending = true
    clearInterval(run.clock)
    clearTimeout(run.timeout)
    stop.hidden = steer.hidden = true
    const bytes = run.stopRecording?.()
    run.controller.abort()
    clearVideo()
    consent.checked = false
    async function ready() {
      await run.session?.closed
      take = null
      config.hidden = false
      download.hidden = !clip
    }
    if (!bytes) {
      status(reason)
      return ready()
    }
    status('Saving your clip…')
    bytes.then(async (blob) => {
      if (!blob.size) return status(reason + ' No frames were recorded. Try a longer session.')
      const name = 'live-' + new Date().toISOString().replace(/[:.]/g, '-') +
        (blob.type === 'video/mp4' ? '.mp4' : '.webm')
      clip = { blob, name }
      download.textContent = 'Download clip'
      download.hidden = false
      if (dialog.open) {
        video.hidden = false
        video.controls = true
        video.autoplay = false
        video.src = clipURL = URL.createObjectURL(blob)
      }
      try {
        await ctx.filesReady
        await saveRecording(ctx, blob, name)
        status(reason + ' Clip saved to Files.')
      } catch {
        const message = 'Files could not save the video. Download the clip before leaving Live video.'
        if (dialog.open) status(message)
        else if (!signal.aborted) toast('Files could not save the video. Reopen Live video to download the clip.')
      }
    }).catch(() => {
      const message = 'The recording could not be completed. Check your Odyssey account for a copy.'
      status(message)
      if (!dialog.open && !signal.aborted) toast(message)
    }).finally(ready)
  }
  config.onsubmit = async (event) => {
    event.preventDefault()
    if (take || !consent.checked) return
    const prompt = el('textarea').value.trim()
    const portrait = el('[data-orientation]').value === 'Portrait'
    const seconds = +el('[data-limit]').value
    if (!prompt) return status('Describe the first shot.')
    if (source.value !== 'text' && (!frame.complete || !frame.naturalWidth || frame.hidden))
      return status('Choose a starting picture and wait for its preview.')
    const controller = new AbortController()
    const run = (take = { controller })
    const active = () => !controller.signal.aborted && take === run
    config.hidden = download.hidden = true
    warning.hidden = true
    download.textContent = 'Download previous clip'
    clearVideo()
    el('[data-time]').textContent = ''
    stop.hidden = false
    stop.textContent = 'Cancel'
    status('Connecting to Odyssey…')
    run.timeout = setTimeout(() => finish('Connection timed out. Check your plan before retrying.'), 90000)
    try {
      const image = source.value === 'file' ? picker.files[0] :
        source.value === 'draw' ? await pictureFile(frame.src) : undefined
      controller.signal.throwIfAborted()
      run.session = await startSession({
        signal: controller.signal, request: runner.liveVideo, prompt, portrait, image,
        status, end: finish, warn,
      })
      if (!active()) return
      const { stream } = run.session
      clearTimeout(run.timeout)
      video.autoplay = true
      video.controls = false
      video.hidden = false
      video.srcObject = stream
      run.stopRecording = recordClip(stream, finish)
      const start = performance.now()
      stop.textContent = 'Stop and save'
      steer.hidden = false
      steer.reset()
      el('[data-steer] button').disabled = false
      status('Recording. Send a direction to change the shot.')
      run.clock = setInterval(() => {
        el('[data-time]').textContent = ((performance.now() - start) / 1000).toFixed(1) + ' / ' + seconds + ' s'
      }, 100)
      run.timeout = setTimeout(() => finish('Time limit reached.'), seconds * 1000)
      await video.play()
      if (active()) el('[data-steer] input').focus()
    } catch (error) {
      if (!active()) return
      const message = error?.message?.startsWith('This session cannot use') ? error.message :
        'Live video failed. Check your Odyssey account and connection before retrying.'
      finish(message)
    }
  }
  steer.onsubmit = async (event) => {
    event.preventDefault()
    const run = take
    const input = el('[data-steer] input')
    const sender = el('[data-steer] button')
    const text = input.value.trim()
    if (!run?.session || !text || sender.disabled) return
    sender.disabled = true
    status('Sending direction…')
    try {
      await run.session.direct(text)
      if (run.controller.signal.aborted) return
      if (input.value.trim() === text) input.value = ''
      status('Direction received. Recording continues.')
    } catch {
      if (!run.controller.signal.aborted) status('Direction failed. Try again or stop to save.')
    } finally {
      if (!run.controller.signal.aborted) sender.disabled = false
    }
  }
  $('liveVideo').onclick = () => {
    stopCapture()
    dialog.showModal()
    inspect()
  }
  stop.onclick = () => finish()
  download.onclick = () => save(clip.blob, clip.name)
  el('[data-check]').onclick = inspect
  el('[data-close]').onclick = () => dialog.close()
  el('[data-pair]').onclick = () => {
    dialog.close()
    runner.pair()
  }
  function close() {
    check?.abort()
    finish()
    clearVideo()
    clearFrame()
    picker.value = ''
    source.value = 'text'
  }
  dialog.onclose = close
  window.addEventListener('pagehide', close, { signal })
  signal.addEventListener('abort', () => {
    close()
    dialog.remove()
  }, { once: true })
}
