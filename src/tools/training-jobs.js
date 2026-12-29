import { getMany, update } from 'idb-keyval'
import { videoPrompt } from './training-video.js'
import { downloadResult, receiptId, resultLink, saveProviderAttachment } from './provider-result.js'
import { rateLabel } from './hosted-images.js'

// Keep the existing image queue key for the style sidebar. Requests are
// resumed by provider ID. A status check never repeats a paid submission.
const keyFor = (kind) => kind === 'train' ? 'jobs-train' : 'jobs-video-styles'
const modelName = (job) => job.kind === 'train' ? 'FLUX' : 'LTX 2.3'
const labels = {
  IN_PROGRESS: 'Running', IN_QUEUE: 'Waiting in line', COMPLETED: 'Ready',
  FAILED: 'Failed', CANCELED: 'Cancelled', CANCELLED: 'Cancelled', EXPIRED: 'Expired',
}
const storeJob = (job, db) => update(keyFor(job.kind), (items = []) => [
  job, ...items.filter((old) => old.requestId !== job.requestId),
], db)

export function trainingJobs(ctx, reopen) {
  const { $, db, signal, runner, openTool, toast } = ctx
  const list = $('mediaJobs')
  let generation = 0
  const checking = new Set()
  const pending = new Map()
  const timer = setInterval(() => {
    if (document.hidden || !runner.hostedReady('fal')) return
    for (const check of pending.values()) void check()
  }, 10_000)
  signal.addEventListener('abort', () => {
    clearInterval(timer)
    pending.clear()
  }, { once: true })
  const guard = (fn) => async (event) => {
    const button = event.currentTarget
    button.disabled = true
    try {
      await fn(button)
    } catch (error) {
      if (!signal.aborted) toast(error.message)
    } finally {
      button.disabled = false
    }
  }

  // Bind the review, transfers and one submission to the same paired runner.
  // A change of account during packing must require a fresh confirmation.
  async function review(kind, summary, seconds) {
    if (!runner.hostedReady('fal')) {
      runner.pair('fal')
      return
    }
    const { send, pricing } = runner.mediaSession()
    const price = pricing ? await send({ kind, action: 'rate' }).catch(() => undefined) : undefined
    const cost = price ? rateLabel(price, seconds) : 'The exact fee is unknown. Check the current price on fal.'
    if (signal.aborted || !confirm(summary + '\n\nThis is a paid request. ' + cost)) return
    return { send, price, cost }
  }

  async function submit(request, recipe, { send, price, cost }) {
    signal.throwIfAborted()
    let receipt
    try {
      receipt = await send({ ...request, action: 'submit', confirmed: true, price })
    } catch (error) {
      throw Error(error.message + ' Check your fal jobs before submitting again.')
    }
    const job = { ...recipe, requestId: receiptId(receipt), cost, status: 'Submitted', kind: request.kind, created: Date.now() }
    try {
      await storeJob(job, db)
      await refresh()
    } catch {
      throw Error('fal accepted job ' + receipt.requestId + '. Save this ID and check fal before retrying.')
    }
    return receipt
  }

  async function saveResult(job) {
    const clip = job.kind === 'style-video'
    const file = await downloadResult(job.kind, job.url, signal)
    if (clip && !['video/mp4', 'application/octet-stream'].includes(file.type))
      throw Error('Open the provider result to download this video.')
    await saveProviderAttachment(ctx, file, {
      title: job.trigger + (clip ? '.mp4' : '.safetensors'),
      mime: clip ? 'video/mp4' : file.type, collection: 'Trained styles',
      provenance: {
        origin: 'fal', model: modelName(job), kind: job.kind, trigger: job.trigger, requestId: job.requestId,
        version: job.version, steps: job.steps, trainer: job.trainer, prompt: job.prompt, styleStrength: job.scale,
      },
      ...(clip && { recipe: { draft: job.prompt, model: modelName(job), provider: 'fal', aspect: job.ratio, format: 'mp4' } }),
    })
    toast('Saved to Files.')
  }

  function jobRow(entry, versions) {
    const job = { kind: 'train', ...entry }
    const cancelling = job.cancelRequested || job.status === 'Cancellation requested'
    const row = document.createElement('div')
    row.className = 'studioPanel trainingVersion'
    const title = document.createElement('h3')
    title.textContent = [job.title, modelName(job), job.trigger, job.steps ? job.steps + ' steps' : job.prompt].filter(Boolean).join(' · ')
    const status = document.createElement('output')
    const position = job.status === 'IN_QUEUE' && Number.isInteger(job.position)
      ? ' · Queue position ' + job.position : ''
    status.textContent = (labels[job.status] || job.status) + position
    const details = document.createElement('details')
    details.innerHTML = '<summary>Job details</summary><output></output>'
    details.lastChild.textContent = [job.status, job.requestId, job.cost].filter(Boolean).join(' · ')
    const actions = document.createElement('div')
    actions.className = 'row'
    row.append(title, status, details, actions)
    function action(label, fn) {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = label
      button.onclick = guard(fn)
      actions.append(button)
    }
    if (job.version && versions.has(job.version)) action('Edit and retrain', () => reopen(job.version))
    if (resultLink(job.kind, job.url)) {
      const link = document.createElement('a')
      link.href = job.url
      link.target = '_blank'
      link.rel = 'noreferrer'
      link.textContent = 'Open provider result ↗'
      row.append(link)
      action('Save to Files', () => saveResult(job))
      action('Refresh link', () => run('status'))
      if (job.kind === 'train') {
        action('Generate with this LoRA', () =>
          openTool('style', { weights: job.url, trigger: job.trigger, trainer: job.requestId, styleJob: job.requestId }))
        if (job.requestId && job.trigger) action('Save to style library', () =>
          ctx.go('workspace?tab=styles&training=' + encodeURIComponent(job.requestId)))
      } else if (job.kind === 'train-video') {
        const prompt = videoPrompt(job, submit, review, guard)
        row.append(prompt)
        action('Generate video with this style', (button) => {
          prompt.hidden = !prompt.hidden
          button.setAttribute('aria-expanded', String(!prompt.hidden))
          if (!prompt.hidden) prompt.querySelector('textarea').focus()
        })
      } else {
        const player = document.createElement('video')
        player.src = job.url
        player.controls = player.playsInline = true
        player.preload = 'none'
        row.append(player)
      }
      return row
    }
    if (['FAILED', 'CANCELED', 'CANCELLED', 'EXPIRED'].includes(job.status)) {
      status.textContent += ' · Check this job on fal before training again.'
      return row
    }
    if (cancelling && job.status !== 'Cancellation requested') status.textContent += ' · Cancellation requested'
    async function run(command, automatic = false) {
      if (!runner.hostedReady('fal')) return runner.pair('fal')
      if (checking.has(job.requestId)) return
      checking.add(job.requestId)
      actions.inert = true
      try {
        if (!automatic) status.textContent = (command === 'status' ? 'Checking fal…' : 'Requesting cancellation…') +
          ' · ' + job.requestId
        const result = await runner.media({ action: command, requestId: job.requestId, kind: job.kind },
          command === 'status' ? signal : undefined)
        if (automatic && job.status === result.status && job.position === result.position && !result.url) return
        const next = {
          ...job, ...result, url: result.url, position: result.position,
          cancelRequested: cancelling || command === 'cancel',
        }
        await storeJob(next, db)
        if (signal.aborted || !row.isConnected) return
        // Updating only this job keeps another job's clip prompt and preview intact.
        pending.delete(job.requestId)
        const updated = jobRow(next, versions)
        updated.querySelector('details').open = details.open
        row.replaceWith(updated)
      } catch (error) {
        if (signal.aborted || !row.isConnected) return
        pending.delete(job.requestId)
        status.textContent = [job.requestId, error.message, 'Check fal before starting again.'].join(' · ')
      } finally {
        actions.inert = false
        checking.delete(job.requestId)
      }
    }
    action('Check status', () => run('status'))
    if (!cancelling) action('Request cancellation', () => run('cancel'))
    pending.set(job.requestId, () => run('status', true))
    return row
  }
  async function refresh() {
    const revision = ++generation
    const [images = [], video = [], saved = []] = await getMany(
      ['jobs-train', 'jobs-video-styles', 'training-versions-v1'], db)
    const versions = new Set(saved.map((entry) => entry.id))
    const jobs = [...images, ...video].sort((a, b) => (b.created || 0) - (a.created || 0))
    if (signal.aborted || generation !== revision) return
    pending.clear()
    list.replaceChildren(...jobs.map((entry) => jobRow(entry, versions)))
    if (!jobs.length) list.textContent = 'Submitted jobs will appear here. Reopen a saved set to train again.'
  }
  return { refresh, review, submit }
}
