import PQueue from 'p-queue'

// Keep one encoder active and let it close before the next job starts. Use
// cooperative cancellation so the queue also waits for a provider cancel.
export function renderQueue(signal, notify) {
  const queue = new PQueue({ concurrency: 1 })
  const jobs = []
  const publish = (job, state, detail) => {
    job.state = state
    job.detail = detail
    if (!signal.aborted) notify(job, jobs)
  }
  function schedule(job) {
    const controller = new AbortController()
    job.cancel = () => {
      if (job.state === 'waiting') {
        job.run = null
        publish(job, 'cancelled', 'Render cancelled.')
      } else if (job.state === 'running') {
        publish(job, 'stopping', 'Stopping render…')
      }
      controller.abort()
    }
    publish(job, 'waiting', 'Waiting')
    job.finished = queue.add(async () => {
      const abort = controller.signal
      if (abort.aborted) return
      const progress = (text) => {
        if (!abort.aborted) publish(job, 'running', text)
      }
      progress('Preparing frames…')
      try {
        const result = await job.run(abort, progress)
        abort.throwIfAborted()
        job.result = result
        job.run = null
        publish(job, 'ready', result.message)
      } catch (error) {
        if (abort.aborted) {
          job.run = null
          publish(job, 'cancelled', 'Render cancelled.')
        } else publish(job, 'failed', error.message || 'Could not render this video.')
      }
    })
  }
  const cancelAll = () => {
    for (const job of jobs) if (['waiting', 'running'].includes(job.state)) job.cancel()
  }
  signal.addEventListener('abort', cancelAll, { once: true })
  return {
    jobs,
    add(name, run, version) {
      signal.throwIfAborted()
      if (jobs.length >= 6) throw Error('Remove an old render to make room for a new one.')
      const job = { name, run, version }
      job.retry = () => {
        if (job.state === 'failed' && !signal.aborted) schedule(job)
      }
      job.remove = () => {
        if (['waiting', 'running', 'stopping'].includes(job.state)) return
        const index = jobs.indexOf(job)
        if (index >= 0) jobs.splice(index, 1)
        notify(null, jobs)
      }
      jobs.push(job)
      schedule(job)
      return job
    },
    cancelAll,
  }
}

export function renderList(host, { save, store, edit }) {
  const rows = host.querySelector('section')
  const stop = host.querySelector('button')
  const action = (label, click) => {
    const button = document.createElement('button')
    button.textContent = label
    button.onclick = click
    return button
  }
  const displayed = new Map()
  return (jobs) => {
    for (const [job, row] of displayed) {
      if (!jobs.includes(job)) {
        row.remove()
        displayed.delete(job)
      }
    }
    host.hidden = !jobs.length
    const live = jobs.filter((job) => ['running', 'waiting'].includes(job.state))
    stop.hidden = !live.length
    stop.onclick = () => live.forEach((job) => job.cancel())
    for (const job of jobs) {
      let row = displayed.get(job)
      if (!row) {
        row = document.createElement('div')
        displayed.set(job, row)
        rows.append(row)
        row.append(document.createElement('span'))
      }
      const title = row.firstElementChild
      title.textContent = job.name + ' · ' + job.detail
      const stored = String(Boolean(job.result?.stored))
      if (row.dataset.state === job.state && row.dataset.stored === stored) continue
      row.dataset.state = job.state
      row.dataset.stored = stored
      row.replaceChildren(title)
      if (live.includes(job)) row.append(action('Cancel', job.cancel))
      else if (job.state !== 'stopping') {
        if (job.state === 'failed') row.append(action('Retry', job.retry))
        const output = job.result
        if (output) {
          row.append(action('Download', () => save(output.blob, job.name)))
          if (output.clip) {
            row.append(action('Edit clip', () => edit(output.blob)))
            if (!output.stored) row.append(action('Save video', (e) => store(output, e.currentTarget)))
          }
        }
        row.append(action('Remove', job.remove))
      }
    }
  }
}
