import { modules } from './pipeline.js'
import './run-progress.css'

// The graph and versioned app use the same progress and cancellation rules.
// The toolbar remains interactive when the editor or app form is locked.
export function runProgress(container, signal, retry, node) {
  const panel = document.createElement('section')
  panel.className = 'runProgress'
  panel.setAttribute('aria-label', 'Workflow progress')
  panel.innerHTML = `<details><summary>Steps</summary><ol></ol>
    <div class="runHistory" hidden><b>Recent runs</b><ul></ul></div></details>
    <button type="button" hidden>Stop</button><button type="button" hidden>Retry failed step</button>`
  panel.hidden = true
  container.append(panel)
  const list = panel.querySelector('ol')
  const history = panel.querySelector('.runHistory')
  const records = history.querySelector('ul')
  const summary = panel.querySelector('summary')
  const [stop, again] = panel.querySelectorAll('button')
  let controller
  const rows = new Map()
  function update(id, state) {
    const row = rows.get(id)
    if (!row) return
    row.dataset.step = state
    row.lastChild.textContent = state
    const card = node?.(id)
    if (card) card.dataset.step = state
  }
  function finish(error) {
    if (signal.aborted) return
    const stopped = controller?.signal.aborted
    let completed = 0
    for (const [id, row] of rows) {
      if (['Done', 'Reused'].includes(row.dataset.step)) completed++
      else if (row.dataset.step !== 'Failed') update(id, stopped ? 'Stopped' : 'Skipped')
    }
    summary.textContent =
      (stopped ? 'Stopped · ' : error ? 'Failed · ' : 'Done · ') + completed + ' of ' + rows.size
    const record = document.createElement('li')
    record.textContent = new Date().toLocaleTimeString() + ' · ' + summary.textContent
    records.prepend(record)
    if (records.childElementCount > 6) records.lastChild.remove()
    history.hidden = records.childElementCount < 2
    stop.hidden = true
    again.hidden = !error
    again.textContent = stopped ? 'Resume' : 'Retry failed step'
    controller = null
  }
  function begin(entries) {
    controller = new AbortController()
    rows.clear()
    list.replaceChildren()
    panel.hidden = stop.hidden = stop.disabled = false
    again.hidden = true
    stop.textContent = 'Stop'
    summary.textContent = 'Checking ' + entries.length + ' steps'
    for (const n of entries) {
      const item = document.createElement('li')
      item.append(modules[n.type].label + ' #' + n.id, document.createElement('span'))
      rows.set(n.id, item)
      list.append(item)
      update(n.id, 'Waiting')
    }
    return AbortSignal.any([controller.signal, signal])
  }
  function step(n, state, index, total) {
    if (signal.aborted) return
    if (state === 'Running') summary.textContent = 'Step ' + index + ' of ' + total
    update(n.id, state)
  }
  function clear(reset) {
    if (controller) return
    panel.hidden = true
    for (const id of rows.keys()) {
      const card = node?.(id)
      if (card) delete card.dataset.step
    }
    rows.clear()
    if (reset) {
      records.replaceChildren()
      history.hidden = true
    }
  }
  stop.onclick = () => {
    stop.disabled = true
    stop.textContent = 'Stopping…'
    controller?.abort()
  }
  again.onclick = retry
  return { begin, step, finish, clear }
}
