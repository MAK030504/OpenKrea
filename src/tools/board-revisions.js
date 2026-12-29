// Same bounded undo/redo approach as Motion Studio. A revision stores ordered
// references, never the pixels themselves. idb-keyval commits it with the board.
import { getMany, setMany } from 'idb-keyval'
const keys = ['moodboards-v1', 'moodboards-cursor-v1']
export async function revisions(db) {
  const [boards = [], cursor = {}] = await getMany(keys, db)
  const past = cursor.past || [], future = cursor.future || []
  let current = { boards: structuredClone(boards), id: cursor.id }
  return {
    boards,
    get activeId() { return current.id },
    get canUndo() { return !!past.length },
    get canRedo() { return !!future.length },
    step(back) {
      const entry = (back ? past : future).pop()
      if (!entry) return
      const stack = back ? future : past
      stack.push(current)
      current = entry
      boards.splice(0, boards.length, ...structuredClone(entry.boards))
      return current.id
    },
    changes(id, edit = true) {
      if (edit) {
        past.push(current)
        if (past.length > 24) past.shift()
        future.length = 0
      }
      current = { boards: structuredClone(boards), id }
      return [[keys[0], boards], [keys[1], { id, past, future }]]
    },
    save(id, edit = true) {
      return setMany(this.changes(id, edit), db)
    },
  }
}
