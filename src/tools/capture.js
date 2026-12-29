import { director } from './live-video.js'
import { localDrawing } from './live-stream.js'
import { saveView } from './save-view.js'
import { loadImage, surface } from './references.js'

// One active source per Realtime session. Input changes revoke automatic
// redraw permission, including when a browser display track ends on its own.
export function live(context) {
  const { $, resize, place, toast, signal, runner, openAsset, assets } = context
  resize()
  // Display track handling adapted from webrtc/samples getdisplaymedia
  // (BSD-3-Clause, see public/third-party-notices.txt).
  let stream,
    frame,
    request = 0
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  const feed = $('cameraFeed')
  const controls = {
    draw: 'drawSource',
    camera: 'webcam',
    screen: 'shareScreen',
    text: 'textSource',
  }
  const cloud = () => !['browser', 'comfyui', 'stream'].includes(runner.mode())
  function focus(on) {
    $('live').classList.toggle('solo', on)
    $('soloPreview').setAttribute('aria-pressed', String(on))
    $('soloPreview').textContent = on ? 'Show canvas' : 'Preview only'
    resize()
  }
  function source(mode) {
    const local = runner.mode() === 'comfyui' || runner.mode() === 'stream'
    const active = mode === 'camera' || mode === 'screen'
    $('live').dataset.source = mode
    $('capture').hidden = !active
    $('captureNote').hidden = !active
    $('captureSource').textContent = mode === 'screen' ? 'Screen' : 'Camera'
    $('captureNote').textContent = runner.mode() === 'stream'
      ? 'Generate redraws one frame on this computer. Auto redraw repeats until stopped. Use Save to Files to keep a picture.'
      : local
        ? 'Generate sends a frame to local ComfyUI. Auto redraw sends another after each result. ComfyUI may retain frames.'
        : 'Live browser preview · Add frame returns to drawing. No audio captured.'
    $('sourceNote').textContent = !local
      ? 'Text only · Paid request'
      : (mode === 'text'
          ? 'Text only'
          : mode === 'draw'
            ? 'Canvas + prompt'
            : 'Live frame + prompt') + ' · Local'
    $('strengthWrap').hidden = !local || mode === 'text'
    $('shuffleSeed').hidden = !local
    $('liveAspect').hidden = cloud()
    $('soloPreview').hidden = mode !== 'draw'
    $('textSource').hidden = !local
    for (const [name, id] of Object.entries(controls)) {
      $(id).setAttribute('aria-pressed', String(name === mode))
      if (name !== 'text') $(id).hidden = cloud()
    }
    focus(mode === 'draw' && $('live').classList.contains('solo'))
    runner.sourceChanged()
    feed.dispatchEvent(new Event('sourcechange'))
  }
  function stop(mode = 'draw') {
    request++
    if (frame !== undefined) {
      if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(frame)
      else cancelAnimationFrame(frame)
      frame = undefined
    }
    stream?.getTracks().forEach((track) => track.stop())
    video.srcObject = null
    stream = null
    feed.getContext('2d').clearRect(0, 0, feed.width, feed.height)
    source(mode)
  }
  function draw() {
    if (!stream) return
    const size = Math.min(video.videoWidth, video.videoHeight)
    if (size) {
      feed
        .getContext('2d')
        .drawImage(
          video,
          (video.videoWidth - size) / 2,
          (video.videoHeight - size) / 2,
          size,
          size,
          0,
          0,
          feed.width,
          feed.height,
        )
      feed.dispatchEvent(new Event('liveframe'))
    }
    frame = video.requestVideoFrameCallback
      ? video.requestVideoFrameCallback(draw)
      : requestAnimationFrame(draw)
  }
  async function start(name, mode) {
    if (cloud()) return
    stop()
    const id = request
    $('captureNote').hidden = false
    $('captureNote').textContent = mode === 'screen'
      ? 'Choose a tab or window in the browser. Audio stays off.'
      : 'Allow camera access in your browser. The microphone stays off.'
    try {
      if (!navigator.mediaDevices?.[name])
        throw Error('Capture unavailable. Use a secure browser window with capture permission.')
      const media = await navigator.mediaDevices[name]({ video: true, audio: false })
      if (id !== request || signal.aborted) {
        media.getTracks().forEach((track) => track.stop())
        return
      }
      stream = media
      video.srcObject = media
      const track = media.getVideoTracks()[0]
      if (!track || track.readyState === 'ended') throw Error('Capture ended. Select the input again.')
      track.addEventListener('ended', () => {
        if (id !== request) return
        stop()
        toast('Sharing stopped. Choose an input to start again.')
      }, { once: true })
      await video.play()
      if (id !== request) return
      source(mode)
      draw()
    } catch (e) {
      if (id === request) {
        stop()
        const messages = {
          NotAllowedError: 'Capture was not allowed. Check your browser permissions or use Draw.',
          NotReadableError: 'This input is busy. Close other capture apps and try again.',
          NotFoundError: 'No camera was found. Connect one or choose Share screen.',
          AbortError: 'Sharing was cancelled. Select the input again to retry.',
        }
        toast(messages[e.name] || e.message)
      }
    }
  }
  localDrawing(context)
  director(context, stop)
  $('webcam').onclick = () => start('getUserMedia', 'camera')
  $('shareScreen').onclick = () => start('getDisplayMedia', 'screen')
  $('stopCapture').onclick = $('drawSource').onclick = () => stop()
  $('textSource').onclick = () => stop('text')
  $('soloPreview').onclick = () => focus(!$('live').classList.contains('solo'))
  $('useFrame').onclick = () => {
    const src = feed.toDataURL()
    stop()
    place(src)
  }
  saveView(context, $('saveLive'), $('preview'), () => 'Realtime · ' + new Date().toLocaleTimeString(), false)
  $('enhanceLive').onclick = () => openAsset('enhancer', $('preview').toDataURL())
  $('animateLive').onclick = () => openAsset('animate', $('preview').toDataURL())
  $('assetLive').onclick = () =>
    assets(async (src) => {
      try {
        // Keep projects portable. Bundle the pixels of gallery examples alongside user images.
        if (!src.startsWith('data:')) {
          const image = await loadImage(src)
          const canvas = surface(image.width, image.height)
          canvas.getContext('2d').drawImage(image, 0, 0)
          src = canvas.toDataURL()
        }
        if (!signal.aborted) await place(src)
      } catch {
        toast('Unable to add this image. Choose another file.')
      }
    })
  $('shuffleSeed').onclick = () => {
    $('seed').value = String(crypto.getRandomValues(new Uint32Array(1))[0] % 2147483648)
    $('seed').dispatchEvent(new Event('input'))
    $('seed').dispatchEvent(new Event('change'))
  }
  const release = () => stop()
  signal.addEventListener('abort', release, { once: true })
  window.addEventListener('pagehide', release, { signal })
  window.addEventListener('enginechange', release, { signal })
  source('draw')
}
