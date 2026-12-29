import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, botCard, addBot, briefFor, reserve, remember, permission } from '../src/tools/agent-space.js'
const card = { name: 'Art editor', category: 'Design', role: 'Design carefully', effort: 128, limit: 3 }

test('local jobs use explicit delegation, checked context and project budgets', () => {
  const data = initial()
  const bot = addBot(data, { ...card, memory: 'not allowed', used: -9, permissions: { chat: 'Allow' } })
  const other = addBot(data, card)
  assert.notEqual(bot.handle, other.handle)
  assert.deepEqual(botCard(bot), card)
  assert.equal(bot.memory, '')
  data.projects.push({ id: 'abc', name: 'Team launch', notes: 'Include a price', limit: 2, used: 0 })
  data.project = 'abc'
  data.notes = [{ name: 'brief', text: 'Lamp', active: true, kind: 'Note' }, { text: 'private' }]
  const scope = briefFor(data, '@art-editor Warm light')
  assert.equal(scope.bot, bot.id)
  assert.match(scope.content, /Include a price/)
  assert.match(scope.content, /Lamp/)
  assert.doesNotMatch(scope.content, /private/)
  assert.throws(() => briefFor(data, '@nobody Hi'), /Unknown/)
  reserve(data, scope, 2)
  assert.throws(() => reserve(data, scope, 1), /few/)
  assert.equal(bot.used, 2)
  assert.equal(other.used, 0)
  assert.throws(() => reserve(data, scope, -1))
  assert.equal(data.projects[0].used, 2)
})

test('frozen memory cannot change, team notes stay out of bot memory, permissions fail closed', () => {
  const data = initial()
  const bot = addBot(data, card)
  remember(data, briefFor(data, 'Hi'), 'First concept')
  remember(data, briefFor(data, 'Hi', { name: 'Review', notes: 'Project draft' }), 'Private')
  bot.frozen = true
  const scope = briefFor(data, 'Edit')
  remember(data, scope, 'More')
  bot.frozen = false
  remember(data, scope, 'Late arrival')
  assert.equal(bot.memory, 'First concept')
  assert.equal(permission(data, 'chat'), 'Ask')
  data.permissions.chat = 'Block'
  assert.throws(() => permission(data, 'chat'), /blocked/)
  assert.throws(() => permission(data, 'constructor'))
  assert.throws(() => botCard({ ...card, role: '' }))
})
