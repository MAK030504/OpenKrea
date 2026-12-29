import { Upload } from 'lucide'
import { photos } from '../photos.js'
import { entryNav } from './asset-entry.js'
import { localVideo } from './local-video.js'
import { videoDraft } from './video-provider.js'
import { drawSequence, shot } from './shot-render.js'
import { loadImage } from './references.js'
import './geometry.css'
import './animate.css'

export function animate(context) {
  const { screen, signal, $, openTool, ico, upload, assets, toast, routeData, state } = context
  const moves = ['Push in', 'Pull back', 'Pan right', 'Tilt up']
  screen.innerHTML = `<div class="assetEntry animateEntry">
    <div class="reliefLayout">
      <section>
        <div class="entryTrail"><a href="#home">OpenKrea</a> / <a href="#apps">Apps</a> / Animate a photo</div>
        <h1>Animate <br>a photo</h1>
        <p>Choose a picture and preview a camera move. Export a clip in the browser, or describe the motion for a local video model. The preview moves the camera across a still image.</p>
      </section>
      <div>
        <div class="entryDemo">
          <img id="motionPhoto" class="entryBefore" alt="Source image">
          <canvas id="motionPreview" width="784" height="441" aria-label="Camera preview"></canvas>
          <span id="motionSource">Example</span><button id="motionPause"></button>
          <input id="motionCompare" aria-label="Compare camera move" type="range" value="50">
          <button id="motionUpload">${ico(Upload)} Drop a photo here or browse</button>
        </div>
        <div class="motionBrief">
          <div class="motionOptions">
            <label for="motionText">Movement</label>
            <textarea id="motionText" maxlength="2000" rows="1" placeholder="Describe how the scene should move…"></textarea>
            <div class="motionMoves">${moves.map((m) => '<button>' + m + '</button>').join('')}</div>
          </div>
          <div class="motionTools">
            <button id="motionPick">Files</button>
            <select id="motionModel" aria-label="Video method">
              <option value="imagineart">ImagineArt · Paid</option>
              <option value="local" selected>Wan 2.1 · Local</option><option value="camera">Camera · Browser</option><option value="paid">Wan 2.2 · Paid</option>
            </select>
            <button id="motionAction"></button>
          </div>
        </div>
        <p id="motionNote"><span></span> <a href="#rates?kind=video" target="_blank" rel="noopener noreferrer">Compare rates ↗</a></p>
      </div>
    </div>
    <section class="entryTips">
      <h2>Make a clip from one picture</h2>
      <div><button id="pickAnimate">Choose from Files</button> <button id="useMotionExample">Use example photo</button><p>Use a PNG, JPEG or WebP. Try the camera buttons to see a three-second preview. Choose Camera to adjust the shot, add sound and export in Video.</p>
      <p>Choose ImagineArt or Wan to describe the action. Compatible local setups let you add timed pictures and sound. Both paid options ask before your picture leaves this device.</p><button id="motionJobs">Review saved fal jobs ↗</button></div>
    </section>
  </div>`
  entryNav(screen.querySelector('.assetEntry'), ico)
  const action = $('motionAction'),
    image = $('motionPhoto'),
    canvas = $('motionPreview')
  const pause = $('motionPause'),
    method = $('motionModel'),
    prompt = $('motionText'),
    compare = $('motionCompare')
  const reviewLocal = localVideo(context, { prompt })
  const motionButtons = [...screen.querySelectorAll('.motionMoves button')]
  let move = state.previewMove || moves[0],
    frame,
    version = 0,
    start = performance.now(),
    previous = 0
  const images = new Map()
  const scene = [shot('pic', move)]
  const dialog = screen.querySelector('dialog.localClip')
  let paused = matchMedia('(prefers-reduced-motion: reduce)').matches,
    timer
  prompt.value = routeData?.motion ?? state.videoPrompt ?? ''
  prompt.oninput = () => (state.videoPrompt = prompt.value)
  function draw(time) {
    if (!images.size) return
    drawSequence(canvas, scene, images, time)
  }
  function refresh(t) {
    if (signal.aborted || paused) return
    if (t - previous > 40 && !document.hidden && !dialog.open) {
      previous = t
      draw(((t - start) % 3200) / 1000)
    }
    timer = requestAnimationFrame(refresh)
  }
  function playback() {
    cancelAnimationFrame(timer)
    pause.textContent = paused ? 'Play preview' : 'Pause preview'
    if (!paused) timer = requestAnimationFrame(refresh)
  }
  playback()
  signal.addEventListener('abort', () => cancelAnimationFrame(timer), { once: true })
  pause.onclick = () => {
    paused = !paused
    playback()
  }
  compare.oninput = () => {
    image.style.clipPath = 'inset(0 ' + (100 - compare.value) + '% 0 0)'
    canvas.parentElement.style.setProperty('--divider', compare.value + '%')
  }
  compare.oninput()
  function change() {
    screen.querySelector('.assetEntry').classList.toggle('hasPicture', !!frame)
    prompt.disabled = method.value === 'camera'
    $('useMotionExample').hidden = !!frame
    $('motionSource').textContent = !frame || photos.includes(frame) ? 'Example' : 'Image'
    action.textContent = frame
      ? { imagineart: 'Open ImagineArt', local: 'Review local video', camera: 'Edit camera clip', paid: 'Review paid draft' }[
          method.value
        ]
      : 'Choose a photo'
    $('motionNote').firstElementChild.textContent = {
      imagineart: 'Choose a model and review your picture and description. Sending needs a paid ImagineArt key.',
      local: 'Check the local video options to see how your picture guides the clip.',
      camera: 'Only the selected camera move is used. Choose Wan to use a description.',
      paid: 'Wan 2.2 needs your paid fal key. Review the picture and description before sending.',
    }[method.value]
    $('motionNote').lastElementChild.hidden = !['paid', 'imagineart'].includes(method.value)
    for (const btn of motionButtons) btn.setAttribute('aria-pressed', btn.textContent === move)
  }
  for (const [i, btn] of motionButtons.entries())
    btn.onclick = () => {
      const suggested = (name) => name + ' with a smooth camera move.'
      if (!prompt.disabled && (!prompt.value.trim() || prompt.value === suggested(move))) {
        prompt.value = suggested(moves[i])
        prompt.oninput()
      }
      move = state.previewMove = moves[i]
      scene[0] = shot('pic', move)
      start = performance.now()
      change()
      if (paused) draw(2.4)
    }
  method.onchange = change
  async function show(src, chosen = true) {
    if (signal.aborted) return
    const id = ++version
    action.disabled = true
    try {
      const next = await loadImage(src)
      if (signal.aborted || id !== version) return
      image.src = src
      images.set('pic', next)
      frame = chosen ? src : undefined
      start = performance.now()
      draw(paused ? 2.4 : 0)
      change()
    } catch {
      if (!signal.aborted) toast('Choose a readable PNG, JPEG or WebP.')
    } finally {
      if (id === version) action.disabled = false
    }
  }
  const stage = canvas.parentElement
  stage.ondragover = (event) => event.preventDefault()
  stage.ondrop = (event) => {
    event.preventDefault()
    event.stopPropagation()
    const file = event.dataTransfer?.files[0]
    if (file) context.readImage(file, show)
  }
  $('motionUpload').onclick = () => upload(show)
  $('useMotionExample').onclick = () => show(photos[4])
  $('pickAnimate').onclick = $('motionPick').onclick = () => assets(show)
  $('motionJobs').onclick = () => openTool('animate', { compose: true })
  action.onclick = async () => {
    if (!frame) return upload(show)
    if (method.value === 'imagineart') {
      try {
        openTool('imagineart', videoDraft('video', { source: frame, prompt: prompt.value }))
      } catch (error) {
        toast(error.message)
      }
      return
    }
    if (method.value === 'camera') return openTool('video', { frames: [frame], move })
    if (method.value === 'paid')
      return openTool('animate', {
        frame,
        ratio: '16:9',
        seconds: 3,
        prompt: prompt.value,
        compose: true,
      })
    action.disabled = true
    try {
      await reviewLocal(frame)
    } catch {
      toast('Choose a smaller image and try again.')
    } finally {
      action.disabled = false
    }
  }
  change()
  return show(routeData?.preview || photos[4], !!routeData?.preview)
}
