import { get, set, del, update } from 'idb-keyval'
import { readMovie, readSound } from './movie-reader.js'
import { encodeFrames } from './media-export.js'
import { surface } from './references.js'
import { imagineChoice } from './video-provider.js'

const pendingKey = 'movie-upscale-pending-v1'
const dataURL = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onerror = () => reject(Error('Could not read your render. Try exporting again.'))
  reader.onload = () => resolve(reader.result)
  reader.readAsDataURL(blob)
})

// Real-ESRGAN returns a stitched video. Use our rendered soundtrack and duration,
// including any edits, instead of relying on the service to preserve sound.
async function restoreSound(job, url, signal, note) {
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(240000)]),
    credentials: 'omit', referrerPolicy: 'no-referrer',
  })
  if (!response.ok || +response.headers.get('content-length') > 250000000)
    throw Error('Could not download this result. Open the provider copy.')
  const blob = await response.blob()
  if (!blob.size || blob.size > 250000000) throw Error('Choose a shorter clip or open the provider copy.')
  const restored = await readMovie(blob, signal)
  try {
    const { width, height, total, frameRate, mute } = job
    const { videoWidth, videoHeight } = restored.video
    if (videoWidth !== width * 2 || videoHeight !== height * 2 || Math.abs(restored.duration - total) > 0.12)
      throw Error('The finished clip has a different size or timing. Check the provider copy.')
    const canvas = surface(videoWidth, videoHeight)
    const ctx = canvas.getContext('2d')
    const original = await readMovie(job.render, signal)
    try {
      const audio = await readSound(original.video, job.render, { start: 0, end: total, mute }, signal)
      return await encodeFrames({
        canvas, total, signal, audio, frameRate, format: job.format,
        draw: async (time) => ctx.drawImage(await restored.seek(time), 0, 0),
        progress: (percent) => note('Saving with your edits · ' + percent + '%'),
      })
    } finally {
      original.close()
    }
  } finally {
    restored.close()
  }
}

export function restoreProvider(ctx, current, refresh) {
  const { screen, runner, signal, db, save, toast } = ctx
  const picker = screen.querySelector('.moviePicker')
  const start = () => {
    picker.close()
    return {}
  }
  const upscale = () => imagineChoice(ctx, 'video-upscale', 'ImagineArt upscale', start)
  screen.querySelector('.movieWelcome .relatedTools').prepend(upscale())
  picker.querySelector('[data-upload]').before(upscale())
  const withEdits = imagineChoice(ctx, 'video-upscale', 'Open render in ImagineArt', () => {
    const clip = current()
    if (!clip?.render) throw Error('Render a clip first.')
    if (clip.total < 1) throw Error('Render at least one second of video for ImagineArt.')
    return { video: clip.render }
  })
  const review = document.createElement('button')
  review.textContent = 'Review 2× with fal · paid'
  const intro = document.createElement('small')
  intro.textContent = 'Optional · Enlarge this edited render with your own paid key. ImagineArt accepts local clips up to 11 MiB. For fal, use up to 11 MB and 1080 px per side.'
  screen.querySelector('.movieActions').append(intro, withEdits, review)
  const resume = document.createElement('button')
  resume.hidden = true
  resume.textContent = 'Check fal upscale'
  const landing = resume.cloneNode(true)
  screen.querySelector('.movieProps').append(resume)
  screen.querySelector('.movieWelcome .relatedTools').append(landing)
  const modal = document.createElement('dialog')
  modal.className = 'moviePicker restoreProvider'
  modal.setAttribute('aria-label', 'Upscale with fal')
  modal.innerHTML = `
    <div class="row"><b>Real-ESRGAN · 2×</b><span class="space"></span><button data-close>Close</button></div>
    <small>Use your own fal key. The cost depends on size and length.</small>
    <button data-setup>Set up fal</button>
    <section data-review>
      <span data-info></span>
      <label><input type="checkbox"> I have permission to send this rendered clip, including its sound, to fal.</label>
      <button class="primary" data-submit disabled>Send paid request</button>
    </section>
    <small role="status"></small>
    <section data-queue hidden>
      <button data-check>Check status</button>
      <button data-stop>Request cancellation</button>
      <a hidden data-link target="_blank" rel="noreferrer">Open provider copy ↗</a>
      <button data-download hidden>Download finished clip</button>
      <button data-dismiss>Forget this request</button>
    </section>`
  screen.append(modal)
  const $ = (s) => modal.querySelector(s)
  const consent = $('input')
  const note = (text) => { $('[role=status]').textContent = text }
  let job, checked, timer, busy = false, saving
  const display = () => {
    resume.hidden = landing.hidden = !job
    $('[data-queue]').hidden = !job
    $('[data-review]').hidden = !!job
    const ready = runner.hostedReady('fal')
    $('[data-setup]').hidden = ready || $('[data-check]').hidden
    $('[data-submit]').disabled = busy || !ready || !consent.checked || !checked
    $('[data-check]').disabled = busy || !ready
    $('[data-stop]').disabled = busy && !saving
    $('[data-stop]').hidden = !ready || job?.stopped || (job?.url && !saving)
    $('[data-stop]').textContent = saving ? 'Stop saving' : 'Request cancellation'
    $('[data-dismiss]').disabled = busy
    $('[data-link]').hidden = !job?.url
    if (job?.url) $('[data-link]').href = job.url
    if (busy) return
    if (job) note(job.message || 'Check the request status to continue.')
    else if (!ready) note('Connect fal first. Nothing is uploaded during setup.')
  }
  async function open() {
    if (busy) return modal.showModal()
    try {
      job ||= await get(pendingKey, db)
      if (signal.aborted) return
      checked = null
      consent.checked = false
      note('')
      if (!job) {
        const clip = current()
        if (!clip?.render) return toast('Render a clip first.')
        if (clip.render.size > 11000000 || Math.max(clip.width, clip.height) > 1080)
          return toast('Choose a smaller render up to 11 MB and 1080 px per side.')
        checked = clip
        $('[data-info]').textContent = 'Send the ' + clip.total.toFixed(2) +
          ' s render for a ' + clip.width * 2 + ' × ' + clip.height * 2 +
          ' video? Only your edited clip will be uploaded.'
      }
      display()
      modal.showModal()
    } catch {
      toast('Could not open your saved request. Check browser storage.')
    }
  }
  review.onclick = resume.onclick = landing.onclick = open
  consent.onchange = display
  $('[data-close]').onclick = () => modal.close()
  modal.onclose = () => clearTimeout(timer)
  $('[data-setup]').onclick = () => {
    modal.close()
    runner.pair('fal')
  }

  const guard = (fn) => async () => {
    if (busy) return
    clearTimeout(timer)
    busy = true
    display()
    try {
      await fn()
    } catch (e) {
      const message = saving?.signal.aborted ? 'Saving stopped. Check status to resume.' :
        (e.message || 'The request failed.') + ' Check your fal history before retrying.'
      if (job) job.message = message
      note(message)
    } finally {
      saving = null
      busy = false
      display()
    }
  }
  const poll = () => {
    if (modal.open && !signal.aborted) timer = setTimeout(check, 3500)
  }
  $('[data-submit]').onclick = guard(async () => {
    if (!consent.checked || !runner.hostedReady('fal') || !checked) return
    if (checked.render !== current()?.render) throw Error('The render changed. Review it again.')
    if (await get(pendingKey, db)) throw Error('Reopen this window to check your earlier request.')
    note('Uploading your edited clip…')
    const video = await dataURL(checked.render)
    signal.throwIfAborted()
    if (!modal.open || !consent.checked) return
    const { requestId } = await runner.media({
      action: 'submit', kind: 'restore', video, rights: true, confirmed: true,
    })
    job = { ...checked, requestId, message: 'Submitted. Waiting for fal…' }
    checked = null
    try {
      await set(pendingKey, job, db)
    } catch {
      throw Error('Could not save the request. Keep this window open. Reference ' + requestId + '.')
    }
    poll()
  })
  const check = guard(async () => {
    if (!job || !runner.hostedReady('fal')) return
    note('Checking your request…')
    const { requestId } = job
    const result = await runner.media({ action: 'status', kind: 'restore', requestId }, signal)
    signal.throwIfAborted()
    if (['FAILED', 'CANCELLED', 'CANCELED', 'EXPIRED'].includes(result.status)) {
      job.stopped = true
      job.message = 'The provider stopped this job. Check your fal history before starting another.'
      await set(pendingKey, job, db)
      return
    }
    if (result.status !== 'COMPLETED') {
      job.message = result.status === 'IN_QUEUE' ? 'Waiting in the fal queue…' : 'Processing at fal…'
      return poll()
    }
    if (!result.url?.startsWith('https://')) throw Error('The provider did not return a clip.')
    job.stopped = false
    job.url = result.url
    note('Downloading the enlarged clip…')
    saving = new AbortController()
    display()
    const blob = await restoreSound(job, result.url, AbortSignal.any([saving.signal, signal]), note)
    const name = 'OpenKrea-2x-' + requestId + '.' + job.format
    $('[data-download]').hidden = false
    $('[data-download]').onclick = () => save(blob, name)
    const id = 'restore-' + requestId
    await update('video-library-v1', (items = []) =>
      [{ id, name, blob, created: Date.now() }, ...items.filter(item => item.id !== id)], db)
    await del(pendingKey, db)
    await refresh()
    job.message = 'Saved in Files → Videos. Download the finished clip here.'
    $('[data-check]').hidden = true
    $('[data-dismiss]').textContent = 'Finish'
    if (!modal.open) toast('Upscaled video saved in Files.')
  })
  $('[data-check]').onclick = check
  const cancel = guard(async () => {
    if (!job || !runner.hostedReady('fal')) return
    const result = await runner.media({ action: 'cancel', kind: 'restore', requestId: job.requestId })
    job.message = result.status + '. Check status before starting another request.'
    await set(pendingKey, job, db)
  })
  $('[data-stop]').onclick = () => saving ? saving.abort() : cancel()
  $('[data-dismiss]').onclick = guard(async () => {
    if (!$('[data-check]').hidden && !confirm('Forget the saved request? This does not stop a paid job at fal.')) {
      poll()
      return
    }
    await del(pendingKey, db)
    job = null
    $('[data-link]').removeAttribute('href')
    $('[data-download]').hidden = true
    $('[data-download]').onclick = null
    $('[data-check]').hidden = false
    $('[data-dismiss]').textContent = 'Forget this request'
    modal.close()
  })
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
  get(pendingKey, db).then(item => {
    if (signal.aborted || busy || modal.open) return
    job = item
    display()
  }).catch(() => toast('Could not check for saved upscale requests.'))
}
