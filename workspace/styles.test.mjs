// Lightweight Hono calls against an isolated in-memory database, no listener.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { Hono } from 'hono'
import { installStyles } from './styles.mjs'

const material = {
  name: 'Blue ink', trigger: 'INK_02', rights: true,
  weights: 'https://v3.fal.media/files/key/pytorch_lora_weights.safetensors',
}
function setup(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(`CREATE TABLE workspaces (id TEXT, archived INTEGER);
    CREATE TABLE members (workspace TEXT, userId TEXT);
    INSERT INTO workspaces VALUES('studio',0),('elsewhere',0);
    INSERT INTO members VALUES('studio','maker'),('studio','viewer'),('elsewhere','visitor');`)
  const app = new Hono()
  const people = {
    maker: { workspace: 'studio', userId: 'maker' },
    viewer: { workspace: 'studio', userId: 'viewer' },
    visitor: { workspace: 'elsewhere', userId: 'visitor' },
  }
  const auth = { session: c => people[c.req.header('actor')] }
  installStyles(app, db, auth)
  const request = (action, data, actor = 'maker') => app.request('/styles/' + action, {
    method: data ? 'POST' : 'GET', headers: { actor, 'content-type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
  })
  const save = async data => {
    const res = await request('save', { ...material, ...data })
    assert.equal(res.status, 201)
    return res.json()
  }
  return { db, request, save, visible: actor => auth.styles(people[actor]) }
}

test('versions have independent access, stable codes and monotonically increasing numbers', async t => {
  const { request, save, visible } = setup(t)
  const first = await save()
  const code = first.code
  assert.equal(first.version, 1)
  assert.equal(first.shared, false)
  assert.equal(first.weights, undefined)
  assert.equal((await request('select', { code }, 'viewer')).status, 404)
  assert.equal((await request('access', { code, shared: true })).status, 200)
  const second = await save({ previous: code, trigger: 'INK_03', weights: 'https://fal.media/ink.safetensors' })
  assert.notEqual(code, second.code)
  assert.equal(second.version, 2)
  assert.equal(second.family, first.family)
  assert.equal(second.shared, false)
  assert.equal(visible('maker').length, 2)
  assert.equal(visible('viewer').length, 1)
  assert.equal(visible('visitor').length, 0)
  assert.equal(visible('viewer')[0].weights, material.weights)
  const index = await (await request('list', null, 'viewer')).json()
  assert.deepEqual(index.styles, [{ ...first, shared: true }])
  const resolved = await (await request('select', { code: code.toLowerCase() }, 'viewer')).json()
  assert.equal(resolved.weights, material.weights)
  assert.equal(resolved.trigger, 'INK_02')
  assert.equal((await request('select', { code }, 'visitor')).status, 404)
  assert.equal((await request('access', { code, shared: false }, 'viewer')).status, 404)
  assert.equal((await request('remove', { code }, 'viewer')).status, 404)
  assert.equal((await request('save', { ...material, previous: code }, 'viewer')).status, 404)
  assert.equal((await request('access', { code, shared: false })).status, 200)
  assert.equal((await request('select', { code }, 'viewer')).status, 404)
  assert.equal((await request('remove', { code: second.code })).status, 200)
  assert.equal((await request('select', { code: second.code })).status, 404)
  assert.equal((await save({ previous: code })).version, 3)
})

test('archival and member removal revoke both code lookup and service visibility', async t => {
  const { db, request, save, visible } = setup(t)
  const { code } = await save()
  await request('access', { code, shared: true })
  for (const actor of ['viewer', 'maker']) {
    db.prepare('DELETE FROM members WHERE userId=?').run(actor)
    assert.equal(visible('viewer').length, 0)
    assert.equal((await request('select', { code }, 'viewer')).status, 404)
    db.prepare("INSERT INTO members VALUES('studio',?)").run(actor)
  }
  db.exec('UPDATE workspaces SET archived=1')
  assert.equal(visible('maker').length, 0)
  assert.equal((await request('select', { code })).status, 404)
})

test('only explicit, standard fal.media training releases can be registered', async t => {
  const { request, visible } = setup(t)
  const invalid = [
    { token: 'private' }, { shared: true }, { rights: false }, { owner: 'viewer' },
    { trigger: 'bad trigger' }, { name: ' ' }, { version: 9 }, { code: 'MANUAL' },
    ...['https://fal.media.bad.example/example.safetensors', 'https://fal.media@other.example/file.safetensors',
      'http://fal.media/example.safetensors', 'https://fal.media/path/../bad.safetensors',
      'https://fal.media/stolen.safetensors?key=private', 'https://fal.media/test.png',
      'https://fal.media/file%2fsecret.safetensors', 'https://user@fal.media/file.safetensors',
    ].map(weights => ({ weights })),
  ]
  for (const change of invalid)
    assert.equal((await request('save', { ...material, ...change })).status, 400)
  assert.equal(visible('maker').length, 0)
})
