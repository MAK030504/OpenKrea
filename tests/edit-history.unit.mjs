import { test } from 'node:test'
import assert from 'node:assert/strict'
import { editHistory } from '../src/tools/edit-history.js'

test('restores the current camera and both directions of history without copying each texture', () => {
  const past = editHistory()
  const picture = { source: 'photo' }
  past.push({ picture, depth: 20, eye: [0, 1, 2] })
  past.push({ picture, depth: 40, eye: [-1, 1, 2] })
  past.push({ picture, depth: 40, eye: [-2, 1, 2] })
  past.undo()
  const saved = structuredClone(past.snapshot())
  const opened = editHistory()
  opened.resume(saved)
  const current = opened.current()
  assert.deepEqual(current.eye, [-1, 1, 2])
  assert.equal(opened.hasUndo(), true)
  assert.equal(opened.hasRedo(), true)
  opened.redo()
  assert.equal(opened.current().picture, current.picture)
  assert.deepEqual(opened.current().eye, [-2, 1, 2])
  opened.undo()
  opened.undo()
  assert.equal(opened.current().depth, 20)
  opened.push({ picture, depth: -10 })
  assert.equal(opened.hasRedo(), false)
  assert.equal(opened.snapshot().states.length, 2)
})

test('saves a bounded history and can reopen an unmodified first frame', () => {
  const project = editHistory(3)
  project.push({ depth: 5 })
  project.resume(project.snapshot())
  assert.equal(project.hasUndo(), false)
  for (let depth = 0; depth < 10; depth++) project.push({ depth })
  assert.deepEqual(project.snapshot().states.map((s) => s.depth), [6, 7, 8, 9])
  project.undo()
  project.undo()
  project.undo()
  project.resume(project.snapshot())
  assert.equal(project.current().depth, 6)
  assert.equal(project.hasUndo(), false)
  assert.equal(project.hasRedo(), true)
})
