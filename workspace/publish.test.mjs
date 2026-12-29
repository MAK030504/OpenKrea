// In-memory Hono requests only. No listener, account, model or provider.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { Hono } from 'hono'
import { imageSize } from 'image-size'
import { createCanvas } from '@napi-rs/canvas'
import { appFields } from '../src/tools/app-schema.js'
import { starterGraph } from '../src/tools/pipeline.js'
import { installPublish } from './publish.mjs'

function setup(t) {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec(`CREATE TABLE workspaces(id TEXT,archived INTEGER);
    CREATE TABLE members(userId TEXT,workspace TEXT,role TEXT);
    INSERT INTO workspaces VALUES ('here',0),('other',0);
    INSERT INTO members VALUES ('a','here','owner'),('b','here','member'),('c','other','owner');`)
  const people = {
    a: { userId: 'a', workspace: 'here' },
    b: { userId: 'b', workspace: 'here' },
    c: { userId: 'c', workspace: 'other' },
  }
  const ledger = []
  const app = new Hono()
  const apps = installPublish(app, db, {
    session: c => people[c.req.header('test-user')],
    billing: {
      quote: (me, model) => assert.equal(model, 'local:comfyui'),
      reserve: (me, model) => { ledger.push([me.userId, model]); return 'r' },
      settle: (id, state) => ledger.push([id, state]),
    },
  })
  const request = (path, body, user = 'a') => app.request('/publish' + path, {
    method: body ? 'POST' : 'GET', body: body ? JSON.stringify(body) : undefined,
    headers: { 'test-user': user, 'Content-Type': 'application/json' },
  })
  return { db, apps, ledger, request, people }
}

function release(version = 1, separator = 'Space') {
  const entries = [
    { id: 1, x: 2, y: 3, type: 'text', value: 'Morning', parents: [], token: 'secret' },
    { id: 2, x: 2, y: 3, type: 'text', value: 'rain', parents: [] },
    { id: 3, x: 2, y: 3, type: 'join', value: separator, parents: [[1], [2]] },
    { id: 4, x: 2, y: 3, type: 'textOut', parents: [[3]] },
    { id: 5, x: 2, y: 3, type: 'text', value: 'private draft', parents: [] },
    { id: 6, x: 2, y: 3, type: 'textOut', parents: [[5]] },
  ]
  const form = appFields(entries)
  for (const f of form) f.visible = [1, 4].includes(f.id)
  return { name: 'Title', projectId: 'weather', version, entries, form }
}

test('immutable version-specific forms do not expose hidden controls or outputs', async t => {
  const { db, apps, request, people, ledger } = setup(t)
  const first = await (await request('', release())).json()
  const second = await (await request('', release(2, 'Dash'))).json()
  assert.equal((await request('', release(1, 'Dash'))).status, 409)
  assert.equal(apps.list(people.b).length, 0)
  assert.equal((await request('/run/' + first.id, { action: 'form' }, 'b')).status, 404)
  const info = apps.appInfo(people.a, first.id)
  assert.equal(info.fields.length, 2)
  assert.doesNotMatch(JSON.stringify(info), /parents|secret|private draft|rain|join|entries|weather/)
  assert.doesNotMatch(db.prepare('SELECT body FROM published_apps LIMIT 1').get().body, /secret/)
  await assert.rejects(apps.run(people.a, first.id, { field2: 'forged' }), /only the fields/)
  await request('/access/' + first.id, { access: 'workspace' })
  assert.equal(apps.list(people.b).length, 1)
  assert.throws(() => apps.appInfo(people.c, first.id))
  const result = await apps.run(people.b, first.id, { field1: 'Summer' })
  assert.equal(result.outputs.length, 1)
  assert.equal(result.outputs[0].value, 'Summer rain')
  assert.equal((await apps.run(people.a, second.id, {})).outputs[0].value, 'Morning — rain')
  assert.deepEqual(ledger.slice(0, 2), [['b', 'workspace-app'], ['r', 'completed']])
  db.exec("DELETE FROM members WHERE userId='b'")
  await assert.rejects(apps.run(people.b, first.id, {}), /private/)
  assert.equal(apps.list(people.b).length, 0)
})

test('a revocable link authorizes this version only and never appears in the page source', async t => {
  const { request, db } = setup(t)
  const { id } = await (await request('', release())).json()
  const second = await (await request('', release(2))).json()
  const access = '/access/' + id
  const link = { access: 'link' }
  assert.equal((await request(access, link, 'b')).status, 404)
  const { token } = await (await request(access, link)).json()
  const html = await (await request('/embed/' + id)).text()
  assert.match(html, /Run app/)
  assert.ok(!html.includes(token))
  assert.doesNotMatch(html, /private draft|Morning|weather/)
  const guest = (action, grant = token) => request('/run/' + id, { token: grant, action, fields: {} }, '-')
  assert.equal((await guest('form', 'wrong')).status, 404)
  assert.equal((await request('/run/' + second.id, { token, action: 'form' }, '-')).status, 404)
  assert.equal((await guest('form')).status, 200)
  assert.equal((await (await guest('run')).json()).outputs[0].value, 'Morning rain')
  const rotated = await (await request(access, link)).json()
  assert.equal((await guest('run')).status, 404)
  await request(access, { access: 'private' })
  assert.equal((await guest('run', rotated.token)).status, 404)
  const again = await (await request(access, link)).json()
  db.exec("DELETE FROM members WHERE userId='a'; INSERT INTO members VALUES ('a','here','owner')")
  assert.equal((await guest('form', again.token)).status, 404)
  const restored = await (await request(access, link)).json()
  db.exec('UPDATE workspaces SET archived=1')
  assert.equal((await guest('form', restored.token)).status, 404)
  assert.equal((await request('/remove/' + id, {}, 'b')).status, 404)
  assert.equal((await request('/remove/' + id, {})).status, 200)
})

test('only reviewed steps run, with a real PNG input and downloadable output', async t => {
  const { request, apps, people } = setup(t)
  const row = { projectId: 'print', name: 'Poster', version: 1, entries: starterGraph }
  const unsafe = structuredClone(row)
  Object.assign(unsafe.entries[0], { type: 'hosted', value: 'A vase', provider: 'fal' })
  assert.equal((await request('', unsafe)).status, 400)
  const { id } = await (await request('', row)).json()
  await assert.rejects(apps.run(people.a, id, { field1: 'https://other.invalid/example.jpg' }))
  const source = createCanvas(30, 40)
  source.getContext('2d').fillRect(0, 0, 30, 40)
  const { outputs } = await apps.run(people.a, id, { field1: source.toDataURL('image/png') })
  assert.equal(outputs[0].kind, 'image')
  const size = imageSize(Buffer.from(outputs[0].value.split(',')[1], 'base64'))
  assert.deepEqual([size.type, size.width, size.height], ['png', 1024, 1024])
})

test('an image-model form pins the installed model and rejects anonymous grants', async t => {
  const { request, apps, people, ledger } = setup(t)
  const checkpoint = 'study.safetensors'
  const canvas = createCanvas(48, 48)
  canvas.getContext('2d').fillRect(0, 0, 48, 48)
  let submits = 0
  // Intercept the adapter before any local discovery. No model or server is started.
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    const path = new URL(url).pathname
    if (path === '/system_stats') return Response.json({ devices: [] })
    if (path === '/object_info/CheckpointLoaderSimple') return Response.json({
      CheckpointLoaderSimple: { input: { required: { ckpt_name: [[checkpoint]] } } },
    })
    if (path.startsWith('/object_info/')) return Response.json({})
    if (path === '/prompt') {
      submits++
      const { prompt } = JSON.parse(init.body)
      assert.equal(prompt[1].inputs.ckpt_name, checkpoint)
      assert.equal(prompt[2].inputs.text, 'Copper bell')
      return Response.json({ prompt_id: 'sample' })
    }
    if (path === '/history/sample') return Response.json({
      sample: { outputs: { 7: { images: [{ filename: 'result.png' }] } } },
    })
    if (path === '/view') return new Response(canvas.toBuffer('image/png'), { headers: { 'content-type': 'image/png' } })
    throw Error('Unexpected model request')
  })
  const entries = [
    { id: 1, type: 'generate', seed: 7, value: 'Flower', x: 0, y: 1, parents: [] },
    { id: 2, type: 'output', x: 2, y: 3, parents: [[1]] },
  ]
  const data = { entries, id: 'study', version: 1, name: 'Study' }
  assert.equal((await request('', data)).status, 400)
  assert.equal((await request('', { ...data, checkpoint: 'unknown' })).status, 409)
  const { id } = await (await request('', { ...data, checkpoint })).json()
  assert.equal((await request('/access/' + id, { access: 'link' })).status, 400)
  await request('/access/' + id, { access: 'workspace' })
  const form = apps.appInfo(people.b, id)
  assert.equal(form.localImage, true)
  assert.ok(!JSON.stringify(form).includes(checkpoint))
  assert.equal(submits, 0)
  const { outputs } = await apps.run(people.b, id, { field1: 'Copper bell' })
  assert.equal(outputs[0].kind, 'image')
  assert.equal(submits, 1)
  assert.deepEqual(ledger[1], ['b', 'local:comfyui'])
})
