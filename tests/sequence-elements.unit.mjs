import assert from 'node:assert/strict'
import { test } from 'node:test'
import { JSUndoManager } from '../src/local/vendor/scene-undo.js'
import { handleFor, findMentions } from '../src/local/vendor/fuobe/elements.js'
import { shotDirections } from '../src/tools/sequence-elements.js'

test('a pinned revision overrides later changes and expands just once', () => {
  const name = 'Ren 森'
  const handle = handleFor(name)
  assert.equal(handle, 'Ren_森')
  const original = { name, handle, id: '1', description: 'warm coat' }
  const revision = { ...original, description: 'white coat' }
  const directions = '@ren_森 enters @Sea. @Ren_森 smiles.'
  const elements = findMentions(directions, [revision, original])
  assert.deepEqual(elements, [original])
  assert.equal(shotDirections({ directions, elements }), 'Ren 森 (warm coat) enters @Sea. Ren 森 smiles.')
})
test('undo truncates the abandoned future and limits retained snapshots', () => {
  const history = new JSUndoManager(2)
  let cursor = 3
  for (const i of [1, 2, 3]) history.record(() => cursor = i, () => cursor = i - 1)
  history.undo().undo().undo()
  assert.equal(cursor, 1)
  history.redo()
  assert.equal(cursor, 2)
  history.record(() => {}, () => {})
  assert.equal(history.canRedo(), false)
})
