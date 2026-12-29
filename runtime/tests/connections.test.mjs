import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { createConnections } from '../connections/service.mjs'
import { connectors } from '../connections/catalog.mjs'

// Offline examples representing each service's documented response envelope.
// These stand-ins never open a socket. Credentials only exist as random test markers.
const name = 'Title <untrusted>'
const rows = [{ name, ignored: 'private extra field' }]
const examples = {
  drive: ['www.googleapis.com/drive/v3/files', { files: rows }],
  docs: ['docs.googleapis.com/v1/documents/123', {
    title: name, body: { content: [{ paragraph: { elements: [{ textRun: { content: 'First line' } }] } }] },
  }],
  sheets: ['sheets.googleapis.com/v4/spreadsheets/123/values/A1:E12', { range: 'Sheet1!A1:E12', values: [[name]] }],
  gmail: ['gmail.googleapis.com/gmail/v1/users/me/labels', { labels: rows }],
  slack: ['slack.com/api/conversations.list', { ok: true, channels: rows }],
  notion: ['api.notion.com/v1/search', {
    results: [{ properties: { Name: { type: 'title', title: [{ plain_text: name }] } } }],
  }],
  linear: ['api.linear.app/graphql', { data: { issues: { nodes: [{ identifier: 'A-1', title: name }] } } }],
  airtable: ['api.airtable.com/v0/meta/bases', { bases: rows }],
  webflow: ['api.webflow.com/v2/sites', { sites: [{ displayName: name }] }],
  pinterest: ['api.pinterest.com/v5/boards', { items: rows }],
  'meta-ads': ['graph.facebook.com/v25.0/me/adaccounts', { data: rows }],
  dropbox: ['api.dropboxapi.com/2/files/list_folder', { entries: rows }],
  onedrive: ['graph.microsoft.com/v1.0/me/drive/root/children', { value: rows }],
  github: ['api.github.com/user/repos', [{ full_name: name }]],
  'whatsapp-business': ['graph.facebook.com/v25.0/123/message_templates', { data: rows }],
  youtube: ['www.googleapis.com/youtube/v3/channels', { items: [{ snippet: { title: name, description: 'Test' } }] }],
  supabase: ['api.supabase.com/v1/projects', rows],
  'tiktok-ads': ['business-api.tiktok.com/open_api/v1.3/campaign/get/', { code: 0, data: { list: [{ campaign_name: name }] } }],
  manychat: ['api.manychat.com/fb/page/getTags', { status: 'success', data: rows }],
  'frame-io': ['api.frame.io/v4/accounts', { data: [{ display_name: name }] }],
  figma: ['api.figma.com/v1/files/123', { name, document: { children: rows } }],
}

test('every connection has a contract and grants no unlisted operation', async () => {
  assert.deepEqual(Object.keys(connectors).sort(), Object.keys(examples).sort())
  const run = createConnections(() => assert.fail('Unexpected request'))
  await assert.rejects(run({ action: 'status', tab: 123 }))
  for (const id of ['__proto__', 'unknown', ['drive']])
    await assert.rejects(run({ tab: randomUUID(), id, action: 'connect', token: randomUUID() }), /Unknown/)
})

for (const [id, [endpoint, result]] of Object.entries(examples)) {
  test(id + ' · verify, ask once, allow, block and disconnect', async () => {
    const token = randomUUID()
    const tab = randomUUID()
    const calls = []
    const run = createConnections(async (url, init) => {
      calls.push({ url, init })
      return Response.json(result)
    })
    const call = (action, data) => run({ tab, id, action, ...data })
    const spec = connectors[id]
    if (spec.field)
      await assert.rejects(call('connect', { token, resource: '123/../other' }), /Check/)
    await assert.rejects(call('connect', { token: 'invalid\nheader', resource: '123' }), /token/)
    assert.equal(calls.length, 0)
    const first = await call('connect', {
      token, resource: '123', url: 'https://invalid.example/', body: 'other', permission: 'allow',
    })
    assert.equal(first.permission, 'ask')
    assert.ok(first.rows[0].includes(name))
    assert.ok(!JSON.stringify(first).includes('private extra field'))
    assert.ok(!JSON.stringify(first).includes(token))
    const { url, init } = calls[0]
    const address = new URL(url)
    assert.equal(address.origin + address.pathname, 'https://' + endpoint)
    assert.equal(url.includes(token), false)
    assert.equal(init.redirect, 'manual')
    assert.equal(init.method, ['notion', 'linear', 'dropbox'].includes(id) ? 'POST' : 'GET')
    if (id === 'notion') {
      assert.deepEqual(JSON.parse(init.body).filter, { property: 'object', value: 'page' })
      assert.equal(init.headers['notion-version'], '2025-09-03')
    }
    if (id === 'linear') assert.match(JSON.parse(init.body).query, /^query .*issues/)
    if (id === 'dropbox') assert.equal(JSON.parse(init.body).path, '')
    if (id === 'tiktok-ads') assert.equal(address.searchParams.get('advertiser_id'), '123')
    const header = { figma: 'x-figma-token', 'tiktok-ads': 'access-token' }[id] || 'authorization'
    assert.equal(init.headers[header], header !== 'authorization' || id === 'linear' ? token : 'Bearer ' + token)
    if (header !== 'authorization') assert.equal(init.headers.authorization, undefined)
    const snapshot = await call('status')
    assert.equal(snapshot.active[id].permission, 'ask')
    assert.equal(JSON.stringify(snapshot).includes(token), false)
    assert.deepEqual(await call('status', { tab: randomUUID() }), { active: {} })
    await assert.rejects(call('read', { tab: randomUUID() }), /expired/)
    await assert.rejects(call('connect', { token }), /Disconnect/)
    await assert.rejects(call('post'), /Unknown/)
    const { confirm } = await call('read')
    assert.ok(confirm)
    assert.equal(calls.length, 1)
    assert.deepEqual((await call('read', { approval: confirm })).rows, first.rows)
    await assert.rejects(call('read', { approval: confirm }), /Review/)
    await call('permission', { permission: 'allow' })
    assert.deepEqual((await call('read')).rows, first.rows)
    await call('permission', { permission: 'block' })
    await assert.rejects(call('read'), /blocked/)
    await assert.rejects(call('permission', { permission: 'grant' }), /Unknown/)
    assert.deepEqual(await call('disconnect'), { disconnected: true })
    await assert.rejects(call('read'), /expired/)
    assert.deepEqual(await call('status'), { active: {} })
    assert.equal(calls.length, 3)
  })
}

test('explicit provider revocation removes the local grant even on provider failure', async () => {
  for (const [id, url] of [
    ['drive', 'https://oauth2.googleapis.com/revoke'],
    ['docs', 'https://oauth2.googleapis.com/revoke'],
    ['sheets', 'https://oauth2.googleapis.com/revoke'],
    ['youtube', 'https://oauth2.googleapis.com/revoke'],
    ['gmail', 'https://oauth2.googleapis.com/revoke'],
    ['slack', 'https://slack.com/api/auth.revoke'],
    ['dropbox', 'https://api.dropboxapi.com/2/auth/token/revoke'],
  ]) {
    const tab = randomUUID()
    const token = randomUUID()
    let sent
    const run = createConnections(async (address, init) => {
      if (address !== url) return Response.json(examples[id][1])
      sent = init
      return Response.json({ ok: true, revoked: true }, { status: id === 'docs' ? 403 : 200 })
    })
    await run({ tab, id, token, resource: '123', action: 'connect' })
    const result = await run({ tab, id, remote: true, action: 'disconnect' })
    assert.equal(result.revoked, id !== 'docs')
    assert.equal(sent.redirect, 'manual')
    if (url.includes('googleapis')) assert.equal(sent.body.get('token'), token)
    else assert.equal(sent.headers.authorization, 'Bearer ' + token)
    await assert.rejects(run({ tab, id, action: 'read' }), /expired/)
  }
})

test('removing access during a slow read prevents the late preview from appearing', async () => {
  for (const action of ['disconnect', 'forget', 'permission']) {
    let resolve
    const run = createConnections(async () => {
      if (resolve) return new Promise(done => { resolve = done })
      return Response.json(examples.drive[1])
    })
    const source = { tab: randomUUID(), id: 'drive' }
    await run({ ...source, action: 'connect', token: randomUUID() })
    await run({ ...source, action: 'permission', permission: 'allow' })
    resolve = true
    const pending = run({ ...source, action: 'read' })
    await run({ ...source, action, permission: 'block' })
    resolve(Response.json(examples.drive[1]))
    await assert.rejects(pending, /discarded/)
    await assert.rejects(run({ ...source, action: 'read' }), /expired|blocked/)
  }
})

test('bad responses never surface provider text, establish a connection or follow a redirect', async () => {
  const source = { tab: randomUUID(), id: 'drive', token: randomUUID(), action: 'connect' }
  for (const status of [200, 302, 401, 403, 404, 429, 500]) {
    let calls = 0
    const run = createConnections(async () => {
      calls++
      return Response.json({ details: source.token }, {
        status, headers: { location: 'https://invalid.example/', ...(status === 401
          ? { 'WWW-Authenticate': 'Bearer error="invalid_token"' } : {}) },
      })
    })
    await assert.rejects(run(source), error => !error.message.includes(source.token))
    assert.equal(calls, 1)
    assert.deepEqual(await run({ ...source, action: 'status' }), { active: {} })
  }
})
