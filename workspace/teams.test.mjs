import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { Hono } from 'hono'
import { installTeams } from './teams.mjs'

function client(app) {
  let cookie
  return async (path, body, status = 200, headers = {}) => {
    const response = await app.request('https://studio.example/api/teams/' + path, {
      method: body ? 'POST' : 'GET',
      headers: { ...(cookie && { cookie }), 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    })
    const answer = await response.text()
    assert.equal(response.status, status, path + ' • ' + answer)
    if (response.headers.has('set-cookie')) {
      const value = response.headers.get('set-cookie')
      assert.match(value, /HttpOnly/i)
      assert.match(value, /SameSite=Lax/i)
      assert.match(value, /Secure/i)
      cookie = value.split(';')[0]
    }
    if (status < 300) return JSON.parse(answer)
  }
}

test('single-use invites, live roles, workspace isolation, transfer and immediate revocation', async t => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const app = new Hono()
  const api = new Hono()
  const auth = installTeams(api, db, { origin: 'https://studio.example' })
  const owner = client(app)
  const guest = client(app)
  const otherDevice = client(app)
  const admin = { name: 'Maker', email: 'maker@example.org', password: randomUUID(), workspace: 'Winter' }
  const person = { name: 'Collaborator', email: 'artist@example.org', password: randomUUID() }
  let ssoWorkspace
  api.post('/teams/sso', c => c.json(auth.signIn(c, person.email, ssoWorkspace)))
  app.route('/api', api)

  assert.equal((await owner('setup')).first, true)
  await owner('me', undefined, 401)
  const { workspace } = await owner('register', admin, 201)
  const me = await owner('me')
  assert.equal(me.role, 'owner')
  assert.equal(me.workspace, workspace)
  assert.equal((await owner('setup')).first, false)
  await guest('register', person, 403)
  await guest('login', { email: admin.email, password: randomUUID() }, 401)
  const request = { email: person.email, role: 'member' }
  const cancelled = await owner('invite', request, 201)
  const pending = (await owner('members')).invitations[0]
  await owner('cancel', { id: pending.id })
  await guest('invitation', cancelled, 410)
  const link = await owner('invite', request, 201)
  assert.equal((await guest('invitation', link)).name, 'Winter')
  await guest('register', { ...admin, ...link }, 403)
  await guest('register', { ...person, ...link }, 201)
  await guest('invitation', link, 410)
  const { userId } = await guest('me')
  await guest('invite', request, 403)
  await guest('member', { userId: me.userId, role: 'remove' }, 403)
  await owner('member', { userId, role: 'admin' })
  assert.equal((await guest('me')).role, 'admin')
  await guest('invite', { email: 'new@example.org', role: 'admin' }, 403)
  await guest('invite', { email: 'new@example.org', role: 'member' }, 201)
  await owner('member', { userId, role: 'member' })
  assert.deepEqual((await owner('members')).invitations, [])
  const second = (await owner('create', { name: 'Spring' }, 201)).workspace
  assert.notEqual(second, workspace)
  await owner('members', undefined, 409, { 'x-workspace-id': workspace })
  await guest('switch', { workspace: second }, 403)
  const another = await owner('invite', request, 201)
  await guest('accept', another)
  assert.equal((await guest('list')).workspaces.length, 2)
  await guest('switch', { workspace })
  await owner('switch', { workspace })
  await otherDevice('login', person)
  await otherDevice('switch', { workspace })
  await owner('member', { userId, role: 'remove' })
  await guest('me', undefined, 401)
  await otherDevice('members', undefined, 401)
  assert.throws(() => auth.member(userId, workspace))
  assert.equal(auth.member(userId, second).workspace, second)
  await guest('login', person)
  assert.equal((await guest('me')).workspace, second)
  await owner('switch', { workspace: second })
  await owner('member', { userId, role: 'owner' }, 400)
  await owner('member', { userId, role: 'owner', confirm: true })
  assert.equal((await guest('me')).role, 'owner')
  assert.equal((await owner('me')).role, 'admin')
  db.prepare('UPDATE workspaces SET archived=1 WHERE id=?').run(second)
  await guest('members', undefined, 403)
  assert.equal((await guest('me')).archived, true)
  await owner('switch', { workspace })
  await owner('logout', {})
  await owner('me', undefined, 401)

  ssoWorkspace = workspace
  await otherDevice('sso', {}, 403)
  const identity = auth.provision(workspace, person.email, person.name)
  assert.notEqual(identity, userId)
  await otherDevice('sso', {})
  assert.equal((await otherDevice('me')).userId, identity)
  assert.equal(auth.revoke(identity, workspace), true)
  await otherDevice('me', undefined, 401)
  await otherDevice('sso', {}, 403)
})
