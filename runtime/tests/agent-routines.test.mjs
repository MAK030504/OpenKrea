import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { scheduleSpec, routines } from '../adapters/agent-routines.mjs'

test('runs need consent, a local model, a budget and a valid schedule', async t => {
  const service = routines({ run: async () => ({ models: ['local'] }) }, ':memory:')
  t.after(() => service.close())
  const box = randomUUID()
  const task = {
    repeat: 'weekdays', timezone: 'Asia/Karachi', time: '08:30', name: 'Study',
    model: 'local', runs: 2, prompt: 'Discuss shadows', maxTokens: 64,
  }
  assert.equal(scheduleSpec(task), '30 8 * * 1-5')
  const add = { operation: 'create', box, task, approved: true }
  for (const invalid of [{ runs: 0 }, { runs: 31 }, { model: 'cloud' }, { time: '24:00' }, { repeat: 'once' }])
    await assert.rejects(service.handle({ ...add, task: { ...task, ...invalid } }))
  await assert.rejects(service.handle({ ...add, approved: false }))
  const { jobs } = await service.handle(add)
  assert.equal(jobs.length, 1)
  const id = jobs[0].id
  assert.ok(jobs[0].due > Date.now())
  assert.deepEqual(await service.handle({ operation: 'list', box: randomUUID() }), { jobs: [] })
  await assert.rejects(service.handle({ operation: 'stop', id, box: randomUUID() }))
  assert.equal((await service.handle({ operation: 'stop', id, box })).jobs[0].due, null)
  assert.deepEqual((await service.handle({ operation: 'remove', id, box })).jobs, [])
})

test('a one-time job charges its last allowed attempt and retains the draft', async t => {
  let writes = 0
  const service = routines({ run: async ({ model, messages }) => {
    if (!model) return { models: ['local'] }
    writes++
    return { text: messages[0].content }
  } }, ':memory:')
  t.after(() => service.close())
  const box = randomUUID()
  await service.handle({ box, operation: 'create', approved: true, task: {
    model: 'local', repeat: 'once', at: Date.now() + 180, name: 'Once',
    runs: 1, prompt: 'My instruction', maxTokens: 128,
  } })
  for (let attempt = 0; attempt < 50 && !writes; attempt++)
    await new Promise(resolve => setTimeout(resolve, 30))
  const [done] = (await service.handle({ box, operation: 'list' })).jobs
  assert.equal(done.state, 'Finished')
  assert.equal(done.remaining, 0)
  assert.equal(done.result, 'My instruction')
  assert.equal(writes, 1)
})
