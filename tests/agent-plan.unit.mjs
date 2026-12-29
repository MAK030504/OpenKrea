import test from 'node:test'
import assert from 'node:assert/strict'
import { initial } from '../src/tools/agent-space.js'
import { checkPlan, makeRecipe, parseSuggestion, outputs, recommendation } from '../src/tools/agent-recipes.js'
import { order } from '../src/tools/pipeline.js'

test('every agent recipe is a valid reusable typed graph, only selected local tools permitted', () => {
  const data = initial()
  for (const [action] of outputs) {
    const entries = makeRecipe(action, 'Tulips on a dark desk', true, 256)
    assert.equal(order(entries).length, entries.length)
    assert.ok(checkPlan(data, entries, 3).every(t => t.ask && t.title))
    assert.ok(!entries.some(n => n.provider))
  }
  assert.equal(recommendation('Cut out my plant', true), 'cutout')
  assert.equal(recommendation('Pan right', true), 'clip')
  assert.equal(recommendation('Speech', false), 'speech')
  assert.throws(() => makeRecipe('clip', 'Pan', false, 128))
  assert.throws(() => makeRecipe('hosted', 'Pan', true, 128))
  assert.throws(() => parseSuggestion('hosted\nInvalid', 'auto'))
  assert.throws(() => parseSuggestion('picture\nOverridden', 'icon'))
  assert.deepEqual(parseSuggestion('poster\nLove', 'auto'), { action: 'poster', instruction: 'Love' })
})

test('plans require the approved steps and recheck permissions and budget on retry', () => {
  const data = initial()
  const steps = makeRecipe('poster', 'Studio', true, 256)
  const tools = checkPlan(data, steps, 2)
  assert.equal(tools.length, 2)
  assert.throws(() => checkPlan(data, steps, 1))
  assert.throws(() => checkPlan(data, steps, 2, new Set()), /Approve/)
  data.permissions.print = 'Allow'
  assert.doesNotThrow(() => checkPlan(data, steps, 2, new Set([tools[1].id])))
  data.permissions.print = 'Block'
  assert.throws(() => checkPlan(data, steps, 2, new Set(tools.map(t => t.id))), /blocked/)
})
