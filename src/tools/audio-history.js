import UndoManager from '../local/vendor/undo-manager/index.js'
import { get, set } from 'idb-keyval'

// Sessions save only on request. Keep blobs and immutable track data shared
// between edits in memory, without serializing media on every slider step.
export function audioHistory({ host, db, signal, key, note, read, apply, limit = 64 }) {
  const manager = new UndoManager()
  manager.setLimit(limit)
  const toolbar = document.createElement('div')
  toolbar.className = 'row audioDraft'
  toolbar.innerHTML = `<button type="button" disabled>Undo</button><button type="button" disabled>Redo</button>
    <button type="button">Save draft</button><button type="button">Reopen draft</button>`
  host.append(toolbar)
  const [undo, redo, save, open] = toolbar.children
  const sync = () => {
    undo.disabled = !manager.hasUndo()
    redo.disabled = !manager.hasRedo()
  }
  manager.setCallback(sync)
  let previous = read(), pending
  function restore(state) {
    previous = state
    pending = apply(state)
  }
  function change() {
    const before = previous, next = read()
    if (!next) return
    previous = next
    if (before && !Object.keys(next).every((key) => before[key] === next[key])) {
      manager.add({undo: () => restore(before), redo: () => restore(next)})
    }
  }
  const action = (fn) => async () => {
    host.inert = true
    try {
      await fn()
      await pending
    } catch (error) {
      if (!signal.aborted) note(error.message || 'Check your browser storage and try again.')
    } finally {
      pending = undefined
      host.inert = false
    }
  }
  undo.onclick = action(() => manager.undo())
  redo.onclick = action(() => manager.redo())
  save.onclick = action(async () => {
    const state = read()
    if (!state) return note('Open a recording first.')
    await set(key, state, db)
    if (!signal.aborted) note('Saved draft on this device.')
  })
  open.onclick = action(async () => {
    const state = await get(key, db)
    if (signal.aborted) return
    if (!state) return note('Save a draft first.')
    await apply(state)
    if (signal.aborted) return
    change()
    note('Reopened your draft.')
  })
  return {change, toolbar}
}
