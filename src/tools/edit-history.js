import UndoManager from './vendor/undomanager.js'

// Keep only serializable project data in IndexedDB. Restore the command
// callbacks here so reopening a project also restores its redo branch.
export function editHistory(limit = 24) {
  const history = new UndoManager()
  history.setLimit(limit)
  let current
  function push(next) {
    const before = current
    if (before) {
      history.add({
        before,
        after: next,
        undo: () => (current = before),
        redo: () => (current = next),
      })
    }
    current = next
  }
  function snapshot() {
    const commands = history.getCommands()
    return {
      index: history.getIndex() + 1,
      states: [commands[0]?.before ?? current, ...commands.map((command) => command.after)],
    }
  }
  function resume({ index, states }) {
    if (!Number.isInteger(index) || !states[index] || states.length > limit + 1)
      throw Error('Could not open this version. Try a different project.')
    history.clear()
    current = undefined
    states.forEach(push)
    while (history.getIndex() + 1 > index) history.undo()
  }
  return {
    push,
    snapshot,
    resume,
    current: () => current,
    undo: () => history.undo(),
    redo: () => history.redo(),
    hasUndo: () => history.hasUndo(),
    hasRedo: () => history.hasRedo(),
  }
}
