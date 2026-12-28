import {
  ALL_FORMATS,
  BlobSource,
  BufferTarget,
  Conversion,
  Input,
  Output,
  WebMOutputFormat,
  Mp4OutputFormat,
} from 'mediabunny'
import { get, update } from 'idb-keyval'
import './movie.css'

const shelf = 'video-library-v1'
const maxEdge = 2160
const even = (n) => Math.max(2, Math.round(n / 2) * 2)
export function frameSize(width, height, scale, ratio) {
  const aspect = ratio === 'source' ? width / height : Number(ratio)
  const w = Math.min(width, height * aspect),
    h = w / aspect
  const factor = Math.min(scale, maxEdge / Math.max(w, h))
  return { width: even(w * factor), height: even(h * factor) }
}

function render(source, settings, canvas) {
  const { width, height } = canvas,
    ctx = canvas.getContext('2d')
  ctx.save()
  ctx.filter = settings.filter
  ctx.imageSmoothingQuality = 'high'
  if (source instanceof HTMLVideoElement) {
    const w = Math.min(source.videoWidth, (source.videoHeight * width) / height)
    const h = (w * height) / width
    ctx.drawImage(
      source,
      (source.videoWidth - w) / 2,
      (source.videoHeight - h) / 2,
      w,
      h,
      0,
      0,
      width,
      height,
    )
  } else source.draw(ctx, 0, 0, width, height)
  ctx.restore()
  if (settings.title) {
    ctx.fillStyle = settings.color
    ctx.shadowColor = '#000a'
    ctx.shadowBlur = width * 0.012
    ctx.textAlign = 'center'
    ctx.font = '650 ' + width * 0.05 + 'px "Inter Variable", sans-serif'
    ctx.fillText(settings.title, width / 2, height * 0.86, width * 0.88)
    ctx.shadowBlur = 0
  }
  return canvas
}

export async function convertMovie(file, settings, progress, signal) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  const webm = settings.format === 'webm'
  const output = new Output({
    format: webm ? new WebMOutputFormat() : new Mp4OutputFormat(),
    target: new BufferTarget(),
  })
  const canvas = Object.assign(document.createElement('canvas'), {
    width: settings.width,
    height: settings.height,
  })
  try {
    const conversion = await Conversion.init({
      input,
      output,
      trim: { start: settings.start, end: settings.end },
      video: {
        width: settings.width,
        height: settings.height,
        fit: 'cover',
        codec: webm ? 'vp9' : 'avc',
        process: (sample) => render(sample, settings, canvas),
      },
      audio: settings.mute ? { discard: true } : { codec: webm ? 'opus' : 'aac' },
    })
    if (!conversion.isValid || !conversion.utilizedTracks.some((track) => track.isVideoTrack()))
      throw Error(
        'This browser cannot encode this format. Try a different output format or Chrome.',
      )
    if (
      !settings.mute &&
      (await input.getPrimaryAudioTrack()) &&
      !conversion.utilizedTracks.some((track) => track.isAudioTrack())
    )
      throw Error('Audio conversion unavailable. Try WebM or select Mute.')
    signal.throwIfAborted()
    const cancel = () => void conversion.cancel().catch(() => {})
    signal.addEventListener('abort', cancel, { once: true })
    try {
      conversion.onProgress = progress
      await conversion.execute()
      signal.throwIfAborted()
      return new Blob([output.target.buffer], { type: webm ? 'video/webm' : 'video/mp4' })
    } finally {
      signal.removeEventListener('abort', cancel)
    }
  } finally {
    input.dispose()
  }
}

export function movie({ screen, id, db, signal, save, keep, toast, go, sourceVideo, openTool }) {
  const enhance = id === 'video-enhancer'
  screen.innerHTML = `<div class="movieDesk">
 <div class="movieTop"><a href="#video">← Video</a><strong>${enhance ? 'Video Enhancer' : 'Video Editor'}</strong><span></span><a href="#lipsync">Lip sync ↗</a><a href="#recast">Recast ↗</a></div>
 <div class="movieMain">
 <div class="movieWork"><label class="movieEmpty"><span>＋</span><b>Choose a video</b><small>MP4, MOV or WebM · Up to 250 MB</small>
 <input type="file" accept="video/webm,video/mp4,video/quicktime" aria-label="Choose video"></label>
 <video hidden playsinline></video><canvas hidden></canvas>
 <div class="movieTransport" hidden><button data-play>Play</button><input type="range" min="0" max="1" step=".01" value="0" aria-label="Playhead"><output></output><button data-still>Save frame</button><button data-sequence>Start sequence</button></div>
 <div class="movieTimeline" hidden><button data-in>Set in</button><div><i></i></div><button data-out>Set out</button></div>
 </div>
 <section class="movieProps">
 <h2>Clip</h2><button data-replace>Choose video</button>
 <select aria-label="Saved video"><option value="">Saved videos</option></select>
 <fieldset disabled>
 <div><label>Start (s)<input name="start" type="number" step=".01" min="0" value="0"></label><label>End (s)<input name="end" type="number" step=".01" min="0"></label></div>
 <label>Frame<select name="ratio"><option value="source">Original</option><option value="1">Square · 1:1</option><option value="1.777777778">Landscape · 16:9</option><option value="0.5625">Portrait · 9:16</option></select></label>
 <label>Resize<select name="scale"><option value="1">1×</option><option value="2" ${enhance ? 'selected' : ''}>2×</option><option value="4">4×</option><option value=".5">½×</option></select></label>
 <small data-size></small><h2>Adjustments</h2>
 ${['Brightness', 'Contrast', 'Saturation'].map((name, i) => `<label>${name}<input aria-label="${name}" name="${name}" type="range" min="0" max="200" value="${enhance && i === 1 ? 113 : 100}"></label>`).join('')}
 <div><input aria-label="Title" name="title" placeholder="Add a title" maxlength="100"><input aria-label="Title color" type="color" name="color" value="#ffffff"></div>
 <label>Mute audio<input type="checkbox" name="mute"></label>
 <label>Export<select name="format"><option value="webm">WebM · VP9</option><option value="mp4">MP4 · H.264</option></select></label>
 <button data-export class="primary">Render video</button>
 </fieldset>
 <button data-cancel hidden>Cancel render</button>
 <small role="status">Runs on this device. Resizing uses browser interpolation.</small>
 <div class="movieActions" hidden><button data-download>Download</button><button data-keep>Save video</button></div>
 </section></div></div>`
  const $ = (s) => screen.querySelector(s),
    video = $('video'),
    canvas = $('canvas'),
    input = $('[type=file]'),
    playhead = $('.movieTransport input'),
    saved = $('[aria-label="Saved video"]')
  const field = (name) => $('[name="' + name + '"]')
  let url,
    file,
    animation,
    rendering,
    result,
    seconds = 0,
    opened = 0,
    latest
  const note = (text) => {
    if (!signal.aborted) $('[role=status]').textContent = text
  }
  const refresh = async () => {
    const clips = (await get(shelf, db)) || []
    if (signal.aborted) return
    saved.length = 1
    for (const item of clips) saved.add(new Option(item.name, item.id))
    saved.onchange = () => {
      const item = clips.find((c) => c.id === saved.value)
      if (item) load(item.blob)
    }
  }
  function options() {
    const value = (n) => field(n).value
    return {
      ...frameSize(video.videoWidth, video.videoHeight, +value('scale'), value('ratio')),
      start: +value('start'),
      end: +value('end'),
      format: value('format'),
      mute: field('mute').checked,
      title: value('title'),
      color: value('color'),
      filter:
        'brightness(' +
        value('Brightness') +
        '%) contrast(' +
        value('Contrast') +
        '%) saturate(' +
        value('Saturation') +
        '%)',
    }
  }
  function draw() {
    if (signal.aborted || !file || video.readyState < 2) return
    const settings = options()
    if (canvas.width !== settings.width || canvas.height !== settings.height) {
      canvas.width = settings.width
      canvas.height = settings.height
    }
    render(video, settings, canvas)
    $('[data-size]').textContent = canvas.width + ' × ' + canvas.height + ' · 2160 px maximum edge'
    playhead.value = video.currentTime
    $('output').textContent = video.currentTime.toFixed(2) + ' / ' + seconds.toFixed(2) + ' s'
    $('.movieTimeline i').style.left = (settings.start * 100) / seconds + '%'
    $('.movieTimeline i').style.width = ((settings.end - settings.start) * 100) / seconds + '%'
  }
  function stop() {
    video.pause()
    cancelAnimationFrame(animation)
    $('[data-play]').textContent = 'Play'
  }
  function loop() {
    draw()
    if (video.paused || video.currentTime >= options().end) {
      stop()
      return
    }
    animation = requestAnimationFrame(loop)
  }
  async function load(blob) {
    if (!blob || rendering) return
    const turn = ++opened
    stop()
    note('Reading video…')
    try {
      if (!blob.type.startsWith('video/') || blob.size > 250 * 1024 * 1024)
        throw Error('Choose a video under 250 MB.')
      const probe = new Input({ formats: ALL_FORMATS, source: new BlobSource(blob) })
      let duration
      try {
        duration = await probe.computeDuration()
      } finally {
        probe.dispose()
      }
      if (!Number.isFinite(duration) || duration <= 0)
        throw Error('This video has no readable duration.')
      if (signal.aborted || turn !== opened) return
      if (url) URL.revokeObjectURL(url)
      file = blob
      seconds = duration
      field('start').value = 0
      field('end').value = seconds.toFixed(3)
      playhead.max = seconds
      video.onloadeddata = () => {
        if (signal.aborted) return
        $('.movieEmpty').hidden = true
        canvas.hidden = false
        $('.movieTransport').hidden = $('.movieTimeline').hidden = false
        $('.movieActions').hidden = true
        $('fieldset').disabled = false
        draw()
        note('Ready · Select up to 90 seconds per render.')
      }
      video.onerror = () => note('Your browser cannot play this codec. Try another video.')
      url = URL.createObjectURL(blob)
      video.src = url
    } catch (e) {
      note(e.message)
    }
  }
  input.onchange = () => {
    load(input.files[0])
    input.value = ''
  }
  $('[data-replace]').onclick = () => input.click()
  video.onseeked = draw
  $('[data-play]').onclick = async () => {
    if (!video.paused) return stop()
    const { start, end } = options()
    if (end <= start) return note('End must be after start.')
    if (video.currentTime >= end || video.currentTime < start) video.currentTime = start
    try {
      await video.play()
      $('[data-play]').textContent = 'Pause'
      loop()
    } catch (e) {
      note(e.message)
    }
  }
  playhead.oninput = () => (video.currentTime = +playhead.value)
  const invalidate = () => {
    $('.movieActions').hidden = true
    result = null
    draw()
  }
  $('fieldset').oninput = () => {
    video.muted = field('mute').checked
    invalidate()
  }
  $('[data-in]').onclick = () => {
    field('start').value = video.currentTime.toFixed(2)
    invalidate()
  }
  $('[data-out]').onclick = () => {
    field('end').value = video.currentTime.toFixed(2)
    invalidate()
  }
  $('[data-sequence]').onclick = () => {
    stop()
    draw()
    openTool('video', { frames: [canvas.toDataURL()] })
  }
  $('[data-still]').onclick = () => {
    draw()
    keep(canvas.toDataURL(), 'Video frame · ' + video.currentTime.toFixed(2) + 's')
    toast('Frame saved to Files.')
  }
  $('[data-export]').onclick = async () => {
    stop()
    const settings = options()
    if (
      settings.start < 0 ||
      settings.end > seconds + 0.01 ||
      settings.end <= settings.start ||
      settings.end - settings.start > 90
    )
      return note('Choose a valid interval of up to 90 seconds.')
    rendering = new AbortController()
    $('fieldset').disabled = saved.disabled = $('[data-replace]').disabled = true
    $('.movieActions').hidden = true
    $('[data-cancel]').hidden = false
    note('Preparing render…')
    try {
      result = await convertMovie(
        file,
        settings,
        (n) => note('Rendering · ' + Math.round(n * 100) + '%'),
        rendering.signal,
      )
      if (signal.aborted) return
      latest =
        'OpenKrea-' +
        new Date().toISOString().slice(0, 19).replaceAll(':', '-') +
        '.' +
        settings.format
      note('Ready · ' + (result.size / 1024 / 1024).toFixed(2) + ' MB')
      $('.movieActions').hidden = false
      $('[data-keep]').disabled = false
    } catch (e) {
      note(rendering.signal.aborted ? 'Render cancelled.' : e.message)
    } finally {
      rendering = null
      if (!signal.aborted) {
        $('fieldset').disabled = saved.disabled = $('[data-replace]').disabled = false
        $('[data-cancel]').hidden = true
      }
    }
  }
  $('[data-cancel]').onclick = () => rendering?.abort()
  $('[data-download]').onclick = () => save(result, latest)
  $('[data-keep]').onclick = async () => {
    const item = { id: crypto.randomUUID(), name: latest, blob: result }
    try {
      await update(shelf, (clips = []) => [item, ...clips], db)
      await refresh()
      if (!signal.aborted) {
        $('[data-keep]').disabled = true
        note('Saved in Files → Videos.')
      }
    } catch {
      note('Storage full. Download the rendered file.')
    }
  }
  signal.addEventListener(
    'abort',
    () => {
      opened++
      cancelAnimationFrame(animation)
      rendering?.abort()
      video.pause()
      video.removeAttribute('src')
      video.load()
      if (url) URL.revokeObjectURL(url)
    },
    { once: true },
  )
  refresh().catch((e) => note(e.message))
  if (sourceVideo) load(sourceVideo)
}
