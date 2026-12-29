import { X509Certificate } from "node:crypto"
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { rootCertificates } from 'node:tls'
import { Hono } from 'hono'
import { installTeams } from './teams.mjs'
import { installOrganization } from './organization.mjs'
import { installBilling } from './billing.mjs'

function setup(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const origin = 'https://studio.example'
  const api = new Hono()
  const app = new Hono()
  const auth = installTeams(api, db, { origin })
  db.exec(`
    INSERT INTO users(id,name,email) VALUES ('maker','Maker','maker@studio.example');
    INSERT INTO workspaces(id,name) VALUES ('studio','Studio');
    INSERT INTO members VALUES ('maker','studio','owner');
  `)
  auth.session = (_c, options) => auth.member('maker', 'studio', options)
  auth.origin = origin
  auth.billing = installBilling(api, db, auth)
  auth.resolveTxt = async () => []
  installOrganization(api, db, auth)
  app.route('/api', api)
  const request = (path, body, method = body ? 'POST' : 'GET', headers = {}) =>
    app.request(origin + '/api/organization' + path, {
      method, headers: { 'content-type': 'application/json', ...headers },
      body: body ? JSON.stringify(body) : undefined,
    })
  const verify = async () => {
    assert.equal((await request('/domain', { domain: 'https://studio.example/' })).status, 400)
    const { challenge } = await (await request('/domain', { domain: 'Studio.Example' })).json()
    assert.equal((await request('/verify', {})).status, 409)
    auth.resolveTxt = async host => {
      assert.equal(host, '_openkrea.studio.example')
      return [[challenge.slice(0, 5), challenge.slice(5)]]
    }
    assert.equal((await request('/verify', {})).status, 200)
  }
  return { db, request, verify, auth }
}

test('verified domain and SAML redirects, signed-response requirement, archive and tool access', async t => {
  const { db, request, verify, auth } = setup(t)
  assert.equal((await request('/token', { enabled: true })).status, 409)
  await verify()
  const config = { entryPoint: 'https://login.studio.example/sso', idpIssuer: 'https://login.studio.example' }
  assert.equal((await request('/provider', { ...config, idpCert: 'bad' })).status, 400)
  const idpCert = rootCertificates.find(pem => pem.includes('BEGIN CERTIFICATE') &&
    Date.parse(new X509Certificate(pem).validTo) > Date.now())
  assert.equal((await request('/provider', { ...config, idpCert })).status, 200)
  const metadata = await request('/metadata/studio')
  assert.match(await metadata.text(), /https:\/\/studio.example\/api\/organization\/saml\/studio/)
  const login = await request('/sso?domain=studio.example&format=json')
  const redirect = new URL((await login.json()).redirect)
  assert.equal(redirect.origin, 'https://login.studio.example')
  assert.ok(redirect.searchParams.get('SAMLRequest'))
  const cookie = login.headers.get('Set-Cookie').split(';')[0]
  assert.equal((await request('/saml/studio', {}, 'POST', { cookie, 'content-type': 'application/x-www-form-urlencoded' })).status, 400)
  assert.equal((await request('/model', { model: 'workspace-app', enabled: false })).status, 200)
  const me = auth.member('maker','studio')
  assert.throws(() => auth.billing.reserve(me,'workspace-app'), /disabled/)
  await request('/model', { model: 'workspace-app', enabled: true })
  assert.equal(auth.billing.quote(me,'workspace-app').totalUSD, 0)
  await request('/archive', { archived: true })
  assert.equal((await request('/sso?domain=studio.example')).status, 404)
  assert.equal((await (await request('')).json()).archived, true)
  await request('/archive', { archived: false })
  db.exec("UPDATE members SET role='member' WHERE userId='maker'")
  assert.equal((await request('/model', { model: 'workspace-app', enabled: false })).status, 403)
  assert.equal((await request('/token', { enabled: true })).status, 403)
  assert.equal((await request('/archive', { archived: true })).status, 403)
  assert.equal((await (await request('')).json()).provider, undefined)
})

test('SCIM creation, filtering, updates, deactivation, removal and token revocation', async t => {
  const { db, request, verify, auth } = setup(t)
  await verify()
  const { token } = await (await request('/token', { enabled: true })).json()
  const ask = (suffix, method = 'GET', data) => request('/scim/studio' + suffix, data, method,
    { authorization: 'Bearer ' + token, 'content-type': 'application/scim+json' })
  for (const path of ['/Schemas', '/ServiceProviderConfig', '/ResourceTypes']) {
    const reply = await ask(path)
    assert.equal(reply.status, 200, await reply.text())
  }
  const users = '/Users'
  assert.equal((await ask(users, 'POST', { userName: 'guest@other.example' })).status, 400)
  const user = { userName: 'maker@studio.example', active: true, displayName: 'Directory maker', externalId: '42' }
  const created = await ask(users, 'POST', user)
  const person = await created.json()
  assert.equal(created.status, 201, JSON.stringify(person))
  assert.notEqual(person.id, 'maker')
  assert.equal(auth.member(person.id, 'studio').role, 'member')
  assert.equal((await ask(users, 'POST', user)).status, 409)
  const usersFound = await (await ask(users + '?filter=' + encodeURIComponent('userName eq "maker@studio.example"'))).json()
  assert.equal(usersFound.totalResults, 1)
  assert.equal(usersFound.Resources[0].externalId, '42')
  const path = users + '/' + person.id
  db.prepare('INSERT INTO team_sessions VALUES(?,?,?,?)').run('test', person.id, 'studio', Date.now() + 1000)
  const patch = await ask(path, 'PATCH', {
    schemas: ['urn:ietf:params:scim:api:messages:2.0:PatchOp'],
    Operations: [{ op: 'Replace', path: 'active', value: false }],
  })
  assert.equal(patch.status, 200, await patch.text())
  assert.equal((await (await ask(path)).json()).active, false)
  assert.equal(db.prepare('SELECT count(*) as n FROM team_sessions').get().n, 0)
  assert.throws(() => auth.member(person.id, 'studio'))
  assert.equal((await ask(path, 'PUT', user)).status, 200)
  assert.equal(auth.member(person.id, 'studio').sso, true)
  assert.equal((await ask(path, 'DELETE')).status, 204)
  assert.equal((await ask(path)).status, 404)
  await request('/token', { enabled: false })
  assert.equal((await ask(users)).status, 401)
  assert.equal(auth.member('maker', 'studio').role, 'owner')
})
