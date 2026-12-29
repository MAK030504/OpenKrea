import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { archiveProject } from '../src/tools/graph-history-file.js'
import { workspaceApp } from './server.mjs'

test('handoff preserves an editable workflow after the original collaborator leaves', async t => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const site = 'http://127.0.0.1:8799'
  const app = workspaceApp(db, site, { directory: '.' })
  function account() {
    let cookie
    return async (path, data, expected) => {
      const response = await app.request(site + '/api/' + path, {
        method: data ? 'POST' : 'GET',
        headers: { 'content-type': 'application/json', origin: site, ...(cookie && { cookie }) },
        body: JSON.stringify(data),
      })
      const result = await response.json()
      if (expected) assert.equal(response.status, expected, path)
      else assert.ok(response.ok, path + ' • ' + result.error)
      if (response.headers.has('set-cookie')) cookie = response.headers.get('set-cookie').split(';')[0]
      return result
    }
  }
  const owner = account()
  const artist = account()
  const register = (name, extras) => ({ name, email: name + '@example.org', password: randomUUID(), ...extras })
  await owner('teams/register', register('owner', { workspace: 'Spring' }))
  const link = await owner('teams/invite', { email: 'artist@example.org', role: 'member' })
  await artist('teams/register', register('artist', link))
  const { userId: studio } = await owner('teams/me')
  const { userId: author } = await artist('teams/me')
  const file = await archiveProject({
    name: 'Ceramic bowl',
    entries: [
      { type: 'text', id: 1, x: 35, y: 45, value: 'Glaze in cobalt blue.', parents: [] },
      { type: 'textOut', id: 2, x: 330, y: 45, parents: [[1]] },
    ],
  })
  const archive = Buffer.from(await file.arrayBuffer()).toString('base64')
  await artist('projects/save', { archive, notes: 'First draft', allowEdits: true })
  const [draft] = (await owner('projects')).projects
  assert.equal(draft.owner, author)
  await owner('projects/transfer', { id: draft.id, userId: studio })
  await artist('projects/transfer', { id: draft.id, userId: author }, 403)
  await owner('teams/member', { userId: author, role: 'remove' })
  await artist('projects', undefined, 401)
  const [kept] = (await owner('projects')).projects
  assert.equal(kept.id, draft.id)
  assert.equal(kept.owner, studio)
  assert.equal(kept.name, 'Ceramic bowl')
  const version = 'projects/' + kept.id + '/file/' + kept.revision
  await artist(version, undefined, 401)
  assert.equal((await owner(version)).archive, archive)
})
