import { JSUndoManager } from '../local/vendor/scene-undo.js'

// Record already-applied changes. Images are immutable URLs, kept by reference.
export function sceneHistory({ undo, redo, read, restore, signal }) {
  const manager = new JSUndoManager(32)
  let last = read()
  function sync() {
    undo.disabled = !manager.canUndo()
    redo.disabled = !manager.canRedo()
  }
  function apply(state) {
    last = state
    restore(state)
    sync()
  }
  undo.onclick = () => manager.undo()
  redo.onclick = () => manager.redo()
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.defaultPrevented ||
        e.target.matches('input,textarea,select,[contenteditable]') || document.querySelector('dialog[open]')) return
    const key = e.key.toLowerCase()
    if (key !== 'z' && key !== 'y') return
    const action = key === 'y' || e.shiftKey ? redo : undo
    if (!action.isConnected || action.closest('[inert]')) return
    e.preventDefault()
    action.click()
  }, { signal })
  sync()
  return {
    remember() {
      const previous = last
      const next = read()
      manager.record({ undo: () => apply(previous), redo: () => apply(next) })
      last = next
      sync()
    },
    // Keep changes of selection and playhead out of the command stack.
    cursor() { last = read() },
  }
}
