import { get, update } from 'idb-keyval'
import { dataURL } from './media.js'
import { checkClip } from './training-video.js'

const key = 'jobs-imagineart'
const states = {
  IN_QUEUE: 'Waiting in line', IN_PROGRESS: 'Creating', COMPLETED: 'Complete', FAILED: 'Failed. ImagineArt refunds failed generations.',
}
const extensions = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/avif': 'avif',
  'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm',
}

async function saveResult(ctx, job, blob, index, name, signal) {
  const id = job.id + '-' + index
  const provenance = { origin: 'ImagineArt', model: job.model, requestId: job.requestId }
  const item = { id, provenance, prompt: job.prompt, created: Date.now(), size: blob.size, mime: blob.type }
  if (job.type === 'video') {
    await checkClip(blob, signal)
    signal.throwIfAborted()
    await update('video-library-v1', (list = []) =>
      list.some(entry => entry.id === id) ? list : [{ ...item, name, blob }, ...list], ctx.db)
    return
  }
  await ctx.filesReady
  const image = await createImageBitmap(blob)
  provenance.width = image.width
  provenance.height = image.height
  image.close()
  // Files can reopen PNG, JPEG and WebP as editable images. Keep other originals intact.
  const attachment = blob.type === 'image/avif'
  const content = attachment
    ? { title: name, kind: 'attachment', blobKey: 'attachment-' + id }
    : { title: job.prompt || job.title, kind: 'image', src: await dataURL(blob) }
  signal.throwIfAborted()
  if (!ctx.allFiles().some(entry => entry.id === id))
    await ctx.storeFiles([{ ...item, ...content }, ...ctx.allFiles()],
      attachment ? [[content.blobKey, blob]] : [])
}

function button(text, click) {
  const node = document.createElement('button')
  node.textContent = text
  node.type = 'button'
  node.onclick = click
  return node
}

// Only request receipts are kept here. No keys, uploaded files or expiring URLs.
// Checking a receipt can never submit a new job or pay for a second generation.
export function imagineJobs(ctx, list) {
  const { db, signal, runner, toast } = ctx
  const storageError = () => toast('History could not be saved. Keep the request ID to find it at ImagineArt.')
  const record = job => update(key, (items = []) =>
    [job, ...items.filter(item => item.requestId !== job.requestId)], db).catch(storageError)

  function show(job, start = false) {
    if (signal.aborted) return
    const row = document.createElement('article')
    row.className = 'studioPanel'
    row.innerHTML = `<b></b><small></small><details><summary>Request details</summary>
      <p></p><code></code></details><div class="iaResults"></div>
      <span role="status"></span><div class="row"></div>`
    row.querySelector('b').textContent = job.title
    row.querySelector('small').textContent = new Date(job.startedAt).toLocaleString() + ' · ' + job.estimate
    row.querySelector('p').textContent = job.prompt || job.model
    row.querySelector('code').textContent = job.requestId
    const note = row.querySelector('[role=status]')
    const actions = row.lastElementChild
    const results = row.querySelector('.iaResults')
    const previews = new Set()
    let controller, timer
    const release = () => {
      for (const url of previews) URL.revokeObjectURL(url)
      previews.clear()
    }
    const stop = () => {
      clearTimeout(timer)
      controller?.abort()
      controller = null
    }
    signal.addEventListener('abort', () => {
      stop()
      release()
    }, { once: true })
    function idle(message) {
      stop()
      note.textContent = message
      actions.replaceChildren()
      if (job.status !== 'FAILED')
        actions.append(button(job.status === 'COMPLETED' ? 'Retrieve again' : 'Check status', check))
      if (job.saved) {
        actions.append(button('Open Files', () => ctx.go('files')))
        if (job.finishModel)
          actions.append(button('Review final render', () => ctx.openTool('imagineart', {
            kind: 'video', model: job.finishModel, draftId: job.requestId, seconds: job.duration,
          })))
      }
      actions.append(button('Remove from history', async () => {
        if (!confirm('Remove this receipt? Saved files and the request at ImagineArt will stay.')) return
        actions.inert = true
        try {
          await update(key, (items = []) => items.filter(item => item.requestId !== job.requestId), db)
          release()
          row.remove()
        } catch {
          toast('Could not remove the receipt. Check browser storage and try again.')
          actions.inert = false
        }
      }))
    }
    async function retrieve(count, running) {
      if (!Number.isSafeInteger(count) || count < 1) throw Error('No output found. Check your ImagineArt requests.')
      release()
      results.replaceChildren()
      let saved = true
      for (let index = 0; index < count; index++) {
        note.textContent = 'Retrieving file ' + (index + 1) + ' of ' + count + '…'
        const blob = await runner.media({
          provider: 'imagineart', action: 'result', binary: true, requestId: job.requestId, index,
        }, running)
        running.throwIfAborted()
        if (!blob?.size || !blob.type.startsWith(job.type + '/') || !extensions[blob.type])
          throw Error('Could not open this result. Check the original at ImagineArt.')
        const name = job.model + '-' + job.id.slice(0, 8) + '-' + (index + 1) + '.' + extensions[blob.type]
        const preview = document.createElement(job.type === 'video' ? 'video' : 'img')
        if (job.type === 'video') preview.playsInline = preview.controls = true
        else preview.alt = job.prompt || job.title
        preview.src = URL.createObjectURL(blob)
        previews.add(preview.src)
        const buttons = document.createElement('div')
        buttons.className = 'row'
        buttons.append(button('Download ' + extensions[blob.type].toUpperCase(), () => ctx.save(blob, name)))
        if (job.type === 'video') buttons.append(button('Edit video', () => ctx.openVideo(blob)))
        else buttons.append(button('Edit image', async () => {
          try {
            const src = await dataURL(blob)
            if (!signal.aborted) ctx.openAsset('edit', src)
          } catch { toast('Download your image and open the file in Edit.') }
        }))
        results.append(preview, buttons)
        note.textContent = 'Saving to Files…'
        try {
          await saveResult(ctx, job, blob, index, name, running)
        } catch {
          running.throwIfAborted()
          saved = false
        }
      }
      running.throwIfAborted()
      job.saved = saved
      await record(job)
      if (!running.aborted) idle(saved ? 'Saved to Files.' : 'Could not save every file. Download the originals before leaving.')
    }
    function check() {
      if (signal.aborted || controller) return
      if (!runner.hostedReady('imagineart')) return runner.pair('imagineart')
      controller = new AbortController()
      const running = controller.signal
      const started = Date.now()
      const pause = button('Stop waiting', () => idle(job.status === 'COMPLETED'
        ? 'Download stopped. Retrieve the same request again to finish.'
        : 'Stopped checking. ImagineArt may still finish and charge for this request.'))
      actions.replaceChildren(pause)
      note.textContent = 'Checking with ImagineArt…'
      async function poll() {
        try {
          const { status, error, count } = await runner.media({
            provider: 'imagineart', action: 'status', requestId: job.requestId,
          }, running)
          running.throwIfAborted()
          if (!Object.hasOwn(states, status)) throw Error('Unknown request status. Check your ImagineArt history.')
          if (status !== job.status) {
            job.status = status
            await record(job)
            running.throwIfAborted()
          }
          if (status === 'FAILED') return idle(error?.includes('refund') ? error : states.FAILED)
          if (status === 'COMPLETED') {
            pause.textContent = 'Stop download'
            return await retrieve(count, running)
          }
          if (Date.now() - started > 600000)
            return idle('Still processing. Check this request later to avoid a second charge.')
          note.textContent = states[status] + ' at ImagineArt…'
          timer = setTimeout(poll, job.type === 'video' ? 5000 : 3000)
        } catch (error) {
          if (!running.aborted) idle(error.message + ' Check this request again before submitting another.')
        }
      }
      void poll()
    }

    if (start) {
      list.prepend(row)
      check()
    } else {
      list.append(row)
      idle(job.saved ? 'Saved to Files.' : states[job.status] || 'Submitted')
    }
  }

  const ready = get(key, db)
    .then((jobs = []) => { for (const job of jobs) show(job) })
    .catch(() => toast('Could not open history. Check your requests at ImagineArt.'))
  return async job => {
    await ready
    await record(job)
    show(job, true)
  }
}
