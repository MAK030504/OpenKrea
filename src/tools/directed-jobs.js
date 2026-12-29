import { get, update } from 'idb-keyval'
import { rateLabel } from './hosted-images.js'

const resultHost = /^https:\/\/(?:[\w-]+\.)*fal\.media\//i
const states = { IN_QUEUE: 'Queued', IN_PROGRESS: 'Rendering', COMPLETED: 'Ready' }

export function directedJobs({ id, db, runner, signal, toast, keep, save, openVideo, dataURL }, list) {
  const key = 'jobs-' + id
  const picture = id === 'style'
  const waiting = new Map()
  const pending = new Map()
  let revision = 0
  const store = job => update(key, (rows = []) =>
    [job, ...rows.filter(r => r.requestId !== job.requestId)], db)
  const notice = (error) => { if (!signal.aborted) toast(error.message) }
  signal.addEventListener('abort', () => pending.forEach(clearTimeout), { once: true })

  async function refresh() {
    const token = ++revision
    const jobs = await get(key, db) || []
    if (signal.aborted || token !== revision) return
    list.replaceChildren(...jobs.map(render))
    if (!jobs.length) list.textContent = 'Your submitted jobs will appear here.'
  }

  function render(job) {
    const row = document.createElement('article')
    row.className = 'studioPanel'
    const status = document.createElement('output')
    const label = job.model || (picture ? 'Image' : 'Video')
    status.textContent = label + ' · ' + (states[job.status] || job.status)
    const receipt = document.createElement('small')
    receipt.textContent = 'fal · ' + job.requestId
    row.append(status, receipt)
    const actions = document.createElement('div')
    actions.className = 'row'
    const button = (text, fn) => {
      const el = document.createElement('button')
      el.textContent = text
      el.onclick = async () => {
        el.disabled = true
        try { await fn() } catch (e) { notice(e) } finally { el.disabled = false }
      }
      actions.append(el)
    }
    if (job.url) {
      if (!resultHost.test(job.url)) {
        status.textContent = 'Open fal to check this result address.'
        return row
      }
      const view = document.createElement(picture ? 'img' : 'video')
      view.src = job.url
      view.controls = true
      view.playsInline = true
      view.alt = label
      view.referrerPolicy = 'no-referrer'
      row.append(view)
      const link = document.createElement('a')
      link.target = '_blank'
      link.rel = 'noreferrer'
      link.href = job.url
      link.textContent = 'Open original ↗'
      actions.append(link)
      const file = async () => {
        const response = await fetch(job.url, { credentials: 'omit', redirect: 'error', signal })
        const blob = await response.blob()
        const valid = picture ? /^image\/(png|jpeg|webp)$/ : /^video\/(mp4|webm|quicktime)$/
        if (!response.ok || !blob.size || !valid.test(blob.type))
          throw Error('Could not read the result. Open the original or check fal.')
        const ext = blob.type === 'video/quicktime' ? 'mov' : blob.type.split('/')[1]
        return { blob, name: id + '-' + job.requestId + '.' + ext }
      }
      button('Download', async () => {
        const { blob, name } = await file()
        save(blob, name)
      })
      button('Save to Files', async () => {
        const { blob, name } = await file()
        if (picture) {
          const image = await createImageBitmap(blob)
          const provenance = {
            origin: 'fal', requestId: job.requestId, model: label,
            width: image.width, height: image.height,
            ...(job.styleJob && { styleJob: job.styleJob, styleStrength: job.scale }),
          }
          image.close()
          keep(await dataURL(blob), name, 'image', undefined, undefined, provenance)
        } else {
          const clip = { id: crypto.randomUUID(), name, blob, requestId: job.requestId }
          await update('video-library-v1', (rows = []) => [clip, ...rows], db)
          toast('Saved to Files → Videos.')
        }
      })
      if (!picture) button('Edit video', async () => openVideo((await file()).blob))
    } else {
      button('Check status', () => check(job, 'status', false))
      button('Request cancellation', () => check(job, 'cancel', false))
    }
    row.append(actions)
    return row
  }

  function schedule(job) {
    clearTimeout(pending.get(job.requestId))
    if (!signal.aborted) pending.set(job.requestId, setTimeout(() =>
      check(job, 'status', true).catch(notice), 3500))
  }
  async function check(job, action, auto) {
    const { requestId } = job
    if (!runner.hostedReady('fal')) {
      if (!auto) runner.pair('fal')
      return
    }
    clearTimeout(pending.get(requestId))
    pending.delete(requestId)
    if (waiting.has(requestId) && action !== 'cancel') return
    const call = Symbol()
    waiting.set(requestId, call)
    try {
      const result = await runner.media({ kind: job.kind || id, action, requestId })
      if (waiting.get(requestId) !== call) return
      const next = { ...job, ...result }
      await store(next)
      await refresh()
      if (['IN_PROGRESS', 'IN_QUEUE'].includes(result.status)) schedule(next)
    } catch (error) {
      throw Error(error.message + ' Check this job on fal before submitting again.')
    } finally {
      if (waiting.get(requestId) === call) waiting.delete(requestId)
    }
  }

  async function submit(body, details, summary, seconds) {
    const send = runner.graphSession()
    let price = 'Check your fal plan for the current fee.'
    try {
      const rate = await send({ kind: body.kind, action: 'rate' })
      price = rateLabel(rate, seconds)
    } catch { /* Some endpoints do not publish a rate. */ }
    if (signal.aborted || !confirm('Send to fal using your account? This is a paid request.\n\n' +
      details.model + '\n' + summary + '\n\n' + price)) return
    const result = await send({ ...body, action: 'submit', confirmed: true })
      .catch(e => { throw Error(e.message + ' Check your fal queue before retrying.') })
    if (!/^[\w-]{1,128}$/.test(result.requestId))
      throw Error('No job number came back. Check fal before resubmitting.')
    const job = { ...details, kind: body.kind, requestId: result.requestId, status: 'Submitted' }
    try { await store(job) } catch {
      throw Error('Save this fal job number before closing. ' + result.requestId)
    }
    await refresh()
    schedule(job)
    return job.requestId
  }
  refresh().catch(notice)
  return submit
}
