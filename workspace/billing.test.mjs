import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { Hono } from 'hono'
import { installBilling } from './billing.mjs'

const model = 'fal-ai/flux/schnell'
function setup(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(`
    CREATE TABLE members(userId TEXT, workspace TEXT, role TEXT);
    CREATE TABLE workspaces(id TEXT,archived INTEGER);
    INSERT INTO members VALUES('one','studio','owner'),('two','studio','member'),('one','other','owner');
    INSERT INTO workspaces VALUES('studio',0),('other',0);
  `)
  const me = { userId: 'one', workspace: 'studio', role: 'owner' }
  const app = new Hono()
  const auth = { session: () => me, falKey: 'offline-fixture', falWorkspace: 'studio', localWorkspace: 'studio' }
  const billing = installBilling(app, db, auth)
  const post = (path, data) => app.request('/billing/' + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  })
  return { billing, db, me, app, post, auth }
}

test('workspace cap includes pending charges, persists uncertainty and releases uncharged jobs', async t => {
  const { billing, db, me, post, app, auth } = setup(t)
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://api.fal.ai/v1/models/pricing/estimate?expand=account_pricing')
    const [item] = JSON.parse(init.body).items
    assert.equal(item.endpoint_id, model)
    assert.deepEqual(item.input.image_size, { width: 1024, height: 1024 })
    return Response.json({ status: 'complete', currency: 'USD', cost_total: '0.003000000', items: [item] })
  })
  assert.equal((await post('limit', { limitUSD: -1 })).status, 400)
  assert.equal((await post('limit', { limitUSD: 0.009 })).status, 200)
  assert.equal((await (await post('estimate', { model, units: 3 })).json()).totalUSD, 0.009)
  assert.equal(billing.quote(me, 'local:ollama').totalUSD, 0)
  const a = billing.reserve(me, model, 2)
  const b = billing.reserve(me, model)
  assert.throws(() => billing.reserve(me, model), /monthly limit/)
  billing.settle(a, 'uncertain')
  billing.settle(b, 'failed')
  assert.equal(billing.summary(me).remainingUSD, 0.003)
  billing.settle(a, 'completed')
  assert.equal(billing.settle(a, 'completed'), false)
  assert.equal(billing.summary(me).spentUSD, 0.006)
  assert.equal((await post('reconcile', { id: a, actualUSD: 0.005 })).status, 200)
  const summary = await (await app.request('/billing')).json()
  assert.equal(summary.receipts.length, 2)
  assert.equal(summary.remainingUSD, 0.004)
  assert.equal(summary.totals[0].totalUSD, 0.005)
  assert.equal(summary.estimated, 0)
  assert.equal(billing.canUse(me, model), true)
  auth.falWorkspace = 'other'
  assert.equal(billing.canUse(me, model), false)
  assert.throws(() => billing.reserve(me, model), /Enable fal/)
  db.exec("INSERT INTO blocked_models VALUES('studio','local:ollama')")
  assert.equal(billing.canUse(me, 'local:ollama'), false)
  assert.throws(() => billing.quote(me, 'local:ollama'), /disabled/)
  auth.localWorkspace = 'other'
  assert.throws(() => billing.quote(me, 'local:comfyui'), /Enable local/)
  assert.equal(billing.quote(me, 'workspace-app').totalUSD, 0)
  db.exec("UPDATE workspaces SET archived=1")
  assert.throws(() => billing.reserve(me, 'workspace-app'), /active workspace/)
})

test('provider invoices restricted to administrators of the original workspace', async t => {
  const { me, post, app, billing } = setup(t)
  const data = { period: billing.summary(me).period, reference: 'A-102', amountUSD: 5.28,
    pdf: 'data:application/pdf;base64,' + Buffer.from('%PDF-1.7\n%%EOF').toString('base64') }
  const path = '/billing/invoices/A-102'
  assert.equal((await post('invoices', data)).status, 200)
  assert.equal((await post('invoices', data)).status, 409)
  assert.equal(await (await app.request(path)).text(), '%PDF-1.7\n%%EOF')
  me.workspace = 'other'
  assert.equal((await app.request(path)).status, 404)
  me.workspace = 'studio'
  me.role = 'member'
  assert.equal((await post('limit', { limitUSD: 50 })).status, 403)
  assert.equal((await app.request(path)).status, 403)
  assert.deepEqual((await (await app.request('/billing')).json()).invoices, [])
})

test('provider credit balance uses a separate read-only connection and only the authorized owner sees it', async t => {
  const { auth, post, me } = setup(t)
  auth.billingKey = 'offline-balance'
  const requests = t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://api.fal.ai/v1/account/billing?expand=credits')
    assert.equal(init.headers.Authorization, 'Key ' + auth.billingKey)
    return Response.json({ username: 'studio', credits: { current_balance: 4.5, currency: 'USD' } })
  })
  assert.deepEqual(await (await post('credits', {})).json(), { username: 'studio', currency: 'USD', available: 4.5 })
  me.workspace = 'other'
  assert.equal((await post('credits', {})).status, 409)
  me.workspace = 'studio'
  me.role = 'admin'
  assert.equal((await post('credits', {})).status, 403)
  assert.equal(requests.mock.callCount(), 1)
})
