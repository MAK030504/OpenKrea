import { JSUndoManager } from '../local/vendor/scene-undo.js'

// A single Drawflow edit may emit several events, for example removing all
// wires before removing a card. Keep media references out of serialized state.
export function graphHistory({ undo, redo, read, restore, signal, busy }) {
  let commands
  let current
  let field
  let scheduled = false
  const sync = () => {
    undo.disabled = !commands.canUndo()
    redo.disabled = !commands.canRedo()
  }
  function record(before, after) {
    commands.record({ before, after, undo: () => apply(before), redo: () => apply(after) })
  }
  function activate(snapshot) {
    field = null
    // Draft validation and Drawflow may normalize field defaults and property
    // order. Compare the next edit to the cards as they were actually opened.
    const live = read()
    current = snapshot ? Object.assign(snapshot, live, { renders: snapshot.renders }) : live
    sync()
  }
  function reset(timeline) {
    commands = new JSUndoManager(32)
    if (!timeline) return activate()
    const states = timeline.states.map(({ sources, renders, view, ...doc }) =>
      ({ document: doc, sources, renders, view }))
    for (let i = 1; i < states.length; i++) record(states[i - 1], states[i])
    commands.sp = timeline.index - 1
    activate(states[timeline.index])
  }
  function apply(snapshot) {
    restore(snapshot)
    activate(snapshot)
  }
  function remember(input, discarded = false) {
    if (signal.aborted || !current) return
    const next = read()
    if (
      !discarded && JSON.stringify(current.document) === JSON.stringify(next.document) &&
      current.sources.size === next.sources.size &&
      [...next.sources].every(([id, value]) => current.sources.get(id) === value)
    ) return
    // Typing in one field and dragging a slider are one edit until change/blur.
    if (input && field === input) {
      Object.assign(current, next)
      return
    }
    const before = current
    current = next
    field = input
    record(before, next)
    sync()
  }
  undo.onclick = () => { if (!signal.aborted && !busy()) commands.undo() }
  redo.onclick = () => { if (!signal.aborted && !busy()) commands.redo() }
  return {
    reset,
    discardResult: () => remember(null, true),
    rendered(renders) {
      current.renders = renders
    },
    snapshot() {
      const states = [commands.stack[0]?.before ?? current, ...commands.stack.map((c) => c.after)]
      return {
        index: commands.sp + 1,
        states: states.map(({ document: doc, ...session }) => ({ ...doc, ...session })),
      }
    },
    input: (e) => {
      if (e.target.type !== 'file') remember(e.target)
    },
    commit() {
      field = null
      if (scheduled) return
      scheduled = true
      queueMicrotask(() => {
        scheduled = false
        remember()
      })
    },
  }
}
