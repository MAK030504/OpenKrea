// No listeners or external services. Exercise the assembled routes in memory.
import assert from 'node:assert/strict'
import test from 'node:test'
import { DatabaseSync } from 'node:sqlite'
import { workspaceApp } from './server.mjs'

test('the workspace host enforces its origin and rejects anonymous access before loading private data', async t => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const origin = 'http://127.0.0.1:8799'
  const app = workspaceApp(db, origin, { directory: '.' })
  const get = path => app.request(origin + '/api' + path)
  assert.equal((await app.request('https://other.invalid/api/teams/setup')).status, 403)
  const state = await get('/teams/setup')
  assert.equal(state.status, 200)
  assert.deepEqual(await state.json(), { first: true })
  assert.equal(state.headers.get('cache-control'), 'no-store')
  assert.equal(state.headers.get('x-frame-options'), 'DENY')
  for (const path of ['/teams/me','/billing','/teams/members']) {
    const reply = await get(path)
    assert.equal(reply.status, 401, path)
    assert.ok((await reply.json()).error)
  }
  for (const [headers, code] of [[{ origin: 'https://other.invalid' },403], [{},415]]) {
    const reply = await app.request(origin + '/api/teams/logout', { method: 'POST', headers, body:'{}' })
    assert.equal(reply.status, code)
  }
})
