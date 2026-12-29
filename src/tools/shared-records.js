import { get } from 'idb-keyval'

const same = (a, b) =>
  a === b || (a && b && typeof a === 'object' && JSON.stringify(a) === JSON.stringify(b))
const fields = (a, b) =>
  Object.keys({ ...a, ...b }).filter((name) => name !== 'id' && !same(a[name], b[name]))
const byId = (rows) => new Map(rows.map((row) => [row.id, row]))

// Apply what changed between two lists of one tab to the stored list. Records and
// fields that this tab left alone keep the value another tab gave them.
export function mergeRecords(stored, before, after) {
  const old = byId(before)
  const now = byId(after)
  const added = after.filter((row) => !old.has(row.id))
  const kept = stored.filter((row) => (old.has(row.id) ? now.has(row.id) : !now.has(row.id)))
  return [
    ...added,
    ...kept.map((row) => {
      const next = now.get(row.id)
      const changed = next ? fields(old.get(row.id), next) : []
      return changed.length
        ? { ...row, ...Object.fromEntries(changed.map((name) => [name, next[name]])) }
        : row
    }),
  ]
}

// Keep the object of an unchanged record, for code that still holds it.
export function reuseRecords(current, rows) {
  const old = byId(current)
  return rows.map((row) => {
    const item = old.get(row.id)
    return item && !fields(item, row).length ? item : row
  })
}

// One list of records that several tabs can edit. `adopt` receives the stored list
// after a load, after a save and, with `true`, after a change in another tab.
export function sharedRecords(key, db, adopt) {
  let seen = []
  let version = 0
  const copy = (rows) => rows.map((row) => ({ ...row }))
  const take = (rows, remote) => {
    seen = copy(rows)
    adopt(rows, remote)
  }
  async function load(remote = false) {
    const current = version
    const rows = (await get(key, db)) || []
    // A save that started in the meantime reads the newer list itself.
    if (current === version) take(rows, remote)
  }
  const channel = new BroadcastChannel('openkrea-' + key)
  channel.onmessage = () => load(true).catch(() => {})
  async function save(rows, changes = [], prepare = (list) => list) {
    const current = ++version
    const after = copy(rows)
    let merged
    await db(
      'readwrite',
      (store) =>
        new Promise((resolve, reject) => {
          const { transaction } = store
          transaction.oncomplete = () => {
            // A later save of this tab was made from this list, not from the merged one.
            seen = after
            resolve()
          }
          transaction.onabort = () => reject(transaction.error)
          const stored = store.get(key)
          stored.onsuccess = () => {
            try {
              merged = prepare(mergeRecords(stored.result || [], seen, after))
              for (const [name, value] of [[key, merged], ...changes]) store.put(value, name)
            } catch (error) {
              reject(error)
              transaction.abort()
            }
          }
        }),
    )
    if (current === version) take(merged, false)
    channel.postMessage('changed')
  }
  return { load, save, stop: () => (channel.onmessage = null) }
}
