import { get, update } from 'idb-keyval'
import { canFinish, draftLifetime } from '../../runtime/adapters/shot-plan.mjs'
import { downloadResult } from './provider-result.js'

const shelf = 'video-library-v1'
const jobs = 'seedance-shots-v1'
class TrashedClip extends Error {}
export const listClips = async db => ((await get(shelf, db)) || []).filter(item => !item.deletedAt)
export function keepClip(db, item) {
  return update(shelf, (items = []) => {
    const existing = items.find(x => x.id === item.id)
    if (existing?.deletedAt) throw new TrashedClip('This clip is in Trash. Restore it in Files first.')
    return existing ? items : [{ ...item, created: Date.now() }, ...items]
  }, db)
}

function button(label, fn) {
  const el = document.createElement('button')
  el.type = 'button'
  el.textContent = label
  el.onclick = fn
  return el
}

// Keep request handles, prompts and lineage separately from the actual media.
// Reopening or retrying a download only checks an existing request.
export function shotHistory({ db, runner, signal, openVideo, save }, { panel, extend, finish, changed, note }) {
  const list = panel.querySelector('[data-history]')
  const active = new Map()
  const urls = []
  let version = 0
  function close() {
    version++
    for (const controller of active.values()) controller.abort()
    active.clear()
    for (const url of urls.splice(0)) URL.revokeObjectURL(url)
    list.replaceChildren()
  }
  signal.addEventListener('abort', close, { once: true })

  const store = job => update(jobs, (items = []) => [
    job, ...items.filter(x => x.requestId !== job.requestId),
  ], db)
  // A failed receipt write does not undo a completed download or provider action.
  const rememberStatus = job => store(job).then(() => true, () => false)

  function draw(job, files, prepend = false) {
    const controller = new AbortController()
    const { signal: stopped } = controller
    active.get(job.requestId)?.abort()
    active.set(job.requestId, controller)
    const row = document.createElement('article')
    row.innerHTML = '<b></b><small></small><div data-play></div><p role="status"></p><div class="row"></div><details><summary>Advanced</summary><small></small></details>'
    const controls = row.querySelector('.row')
    const status = row.querySelector('p')
    const title = job.kind === 'shot-extend' ? 'Next scene' : job.kind === 'shot-finish' ? 'Final render' : 'New scene'
    row.querySelector('b').textContent = title + ' · ' + (job.resolution === 'draft' ? '480p draft' : job.resolution) +
      ' · ' + new Date(job.startedAt).toLocaleString()
    row.querySelector('small').textContent = job.summary +
      (job.sourceName ? ' · From ' + job.sourceName : '')
    row.querySelector('details small').textContent = 'fal request ' + job.requestId
    if (prepend) list.prepend(row)
    else list.append(row)
    let timer, revision = 0
    stopped.addEventListener('abort', () => clearTimeout(timer), { once: true })

    function show(item) {
      controls.replaceChildren()
      if (item) {
        const video = document.createElement('video')
        video.controls = video.playsInline = true
        video.preload = 'metadata'
        video.src = URL.createObjectURL(item.blob)
        urls.push(video.src)
        row.querySelector('[data-play]').replaceChildren(video)
        status.textContent = 'Saved to Files → Videos.'
        controls.append(
          button('Download MP4', () => save(item.blob, item.name)),
          button('Edit', () => openVideo(item.blob)),
          button('Extend this clip', () => extend(item)),
        )
      } else status.textContent = 'The saved clip is no longer in Files. Restore it from Trash if available.'
      if (job.resolution !== 'draft') return
      if (!job.draftId) {
        status.textContent += ' The provider did not return a draft to finish.'
        return
      }
      const deadline = job.startedAt + draftLifetime
      const expiry = document.createElement('small')
      const finishButtons = ['1080p', '4k'].map(size =>
        button('Finish in ' + size.toUpperCase() + ' · Paid', () => finish(job, size)))
      controls.append(expiry, ...finishButtons)
      function refresh() {
        const allowed = canFinish(job)
        expiry.textContent = allowed
          ? 'Finish before ' + new Date(deadline).toLocaleString() + ' with the same fal account.'
          : 'This draft has expired.' + (item ? ' You can still use the saved video.' : '')
        for (const control of finishButtons) control.hidden = !allowed
        if (allowed) timer = setTimeout(refresh, Math.min(60_000, deadline - Date.now() + 10))
      }
      refresh()
    }

    function retry(message, mayCancel = true) {
      status.textContent = message
      controls.replaceChildren(button('Check again', () => check()))
      if (mayCancel) controls.append(button('Request cancellation', () => check('cancel')))
    }

    async function check(action = 'status') {
      if (stopped.aborted) return
      clearTimeout(timer)
      const current = ++revision
      const stale = () => current !== revision || stopped.aborted
      if (!runner.hostedReady('fal')) {
        status.textContent = 'Connect your fal account to check or stop this video.'
        controls.replaceChildren(button('Set up fal', () => runner.pair('fal')), button('Check again', () => check()))
        return
      }
      const cancel = action === 'cancel'
      controls.replaceChildren()
      if (!cancel) controls.append(button('Request cancellation', () => check('cancel')))
      status.textContent = cancel ? 'Asking fal to stop…' : 'Checking progress…'
      let completed = false
      try {
        const { requestId, kind } = job
        const result = await runner.media({ action, requestId, kind }, cancel ? undefined : stopped)
        if (stale()) return
        if (cancel) {
          job.cancelRequested = true
          const remembered = await rememberStatus(job)
          if (stale()) return
          retry('Cancellation requested. fal may still finish the video or charge for work already started.' +
            (remembered ? '' : ' Could not save the request status. Check your fal history before leaving.'), false)
          return
        }
        if (result.status === 'COMPLETED') {
          completed = true
          controls.replaceChildren()
          status.textContent = 'Downloading and checking the video…'
          const file = await downloadResult(kind, result.url, stopped)
          const blob = file.slice(0, file.size, 'video/mp4')
          if (stale()) return
          const item = { id: 'seedance-' + requestId, name: 'Scene-' + requestId + '.mp4', blob, parentId: job.parentId }
          await keepClip(db, item)
          Object.assign(job, { fileId: item.id, draftId: result.draftId, seed: result.seed })
          const remembered = await rememberStatus(job)
          if (stale()) return
          show(item)
          if (!remembered) status.textContent += ' Could not update job history. Keep the request ID from Advanced.'
          changed(item)
          return
        }
        if (['FAILED', 'CANCELLED', 'CANCELED'].includes(result.status)) {
          job.terminal = result.status === 'FAILED' ? 'The video failed. Check your fal account before retrying.' : 'Cancelled.'
          const remembered = await rememberStatus(job)
          if (stale()) return
          controls.replaceChildren()
          status.textContent = job.terminal + (remembered ? '' : ' Could not save this status. Check fal history before retrying.')
          return
        }
        if (!['IN_QUEUE', 'IN_PROGRESS'].includes(result.status)) return retry('Check this request in fal.')
        status.textContent = result.status === 'IN_QUEUE' ? 'Waiting in the fal queue…' : 'Rendering on fal…'
        timer = setTimeout(() => check(), 4000)
      } catch (error) {
        if (!stale() && error instanceof TrashedClip) {
          controls.replaceChildren()
          status.textContent = error.message
          return
        }
        if (!stale()) retry(completed
          ? 'Could not download, play or save this video. Check free space and try again, or use the request in fal.'
          : 'Could not confirm the request. Check your fal connection or use the request in fal.', !completed)
      }
    }
    if (job.fileId) show(files.find(x => x.id === job.fileId))
    else if (job.terminal) status.textContent = job.terminal
    else if (job.cancelRequested) retry('Cancellation requested. Check the latest status with fal.', false)
    else check()
  }
  return {
    close,
    async load(files) {
      close()
      const current = version
      const records = await get(jobs, db)
      if (current !== version || !panel.open) return
      for (const job of records || []) draw(job, files)
    },
    async record(job) {
      try {
        await store(job)
      } catch {
        note('The request was sent but could not be saved. Keep this fal request ID ' + job.requestId + '.')
      }
      if (panel.open && !signal.aborted) draw(job, [], true)
    },
  }
}
