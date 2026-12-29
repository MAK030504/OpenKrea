import test from 'node:test'
import assert from 'node:assert/strict'
import { turns, blend } from '../src/local/voice/design.ts'
import UndoManager from '../src/local/vendor/undo-manager/index.js'

test('Kokoro blends length-indexed style vectors without modifying either original', () => {
  const first = new Float32Array(512).fill(2)
  const second = new Float32Array(512).fill(6)
  second[511] = -2
  const style = blend(first, second, 25)
  assert.equal(style[0], 3)
  assert.equal(style[511], 1)
  assert.equal(first[511], 2)
  assert.equal(second[511], -2)
  assert.throws(() => blend(first,second,NaN), /blend/)
  assert.throws(() => blend(first,second,100), /blend/)
})
test('one dialogue turn can contain several sentences and blank lines do not swap voices', () => {
  assert.deepEqual(turns('Hello! What time is it?\r\n\n Noon.'), ['Hello! What time is it?', 'Noon.'])
  for (const bad of ['Just me.', 'Line\n...', 'Hello\n'.repeat(25)]) assert.throws(() => turns(bad), /lines/)
})
test('undo and redo honor the draft limit and invalidate abandoned edits', () => {
  const manager = new UndoManager()
  manager.setLimit(2)
  let n = 0
  const change = () => {
    n++
    manager.add({undo:() => n--, redo:() => n++})
  }
  change()
  change()
  change()
  manager.undo()
  manager.undo()
  assert.equal(n,1)
  assert.equal(manager.hasUndo(),false)
  manager.redo()
  assert.equal(n,2)
  change()
  assert.equal(manager.hasRedo(),false)
})
