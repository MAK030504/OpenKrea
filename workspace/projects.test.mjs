import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { randomUUID } from 'node:crypto'
import { archiveProject, readProject } from '../src/tools/graph-history-file.js'
import { installProjects } from './projects.mjs'

test('shared versions enforce access, isolate workspaces and preserve searchable step conversations', async t => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  db.exec('CREATE TABLE users(id TEXT PRIMARY KEY,name TEXT); CREATE TABLE workspaces(id TEXT PRIMARY KEY)')
  const workspace = randomUUID()
  db.prepare('INSERT INTO workspaces VALUES(?)').run(workspace)
  const people = ['editor', 'artist'].map(name => {
    const userId = randomUUID()
    db.prepare('INSERT INTO users VALUES(?,?)').run(userId,name)
    return { userId, name, role: 'member', workspace }
  })
  let me = people[0]
  const app = new Hono()
  installProjects(app, db, {
    session: () => me,
    member: (id, space) => {
      if (!people.some(p => p.userId === id && p.workspace === space)) throw new HTTPException(403)
    },
  })
  const request = async (path, data, status = 200) => {
    const response = await app.request('/projects' + path, data === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
    })
    assert.equal(response.status, status, path)
    if (response.ok) return response.json()
  }
  const file = await archiveProject({name:'Poster',entries:[
    {type:'text', id:1, parents:[], value:'A blue bowl', x:0, y:5},
    {type:'textOut', id:2, parents:[[1]], x:315, y:5},
  ]})
  const archive = Buffer.from(await file.arrayBuffer()).toString('base64')
  await request('/save', { archive: 'broken' }, 400)
  const { id, revision } = await request('/save', { archive, notes:'Confirm color' })
  assert.equal(revision,1)
  me = people[1]
  await request('/save', { archive,id,revision },403)
  await request('/access', { id,notes:'other',allowEdits:true },403)
  await request('/message', { id,revision,node:9,text:'none' },409)
  await request('/message', { id,revision,node:1,text:'Consider amber instead' },201)
  me = people[0]
  await request('/access', { id,notes:'Color',allowEdits:true })
  me = people[1]
  assert.equal((await request('/save', { archive,id,revision })).revision,2)
  await request('/save', { archive,id,revision },409)
  const history = await request('/' + id)
  assert.equal(history.versions[1].author,'editor')
  assert.equal(history.versions[0].author,'artist')
  const result = await request('/' + id + '/messages?q=AMBER')
  assert.equal(result.messages[0].name,'artist')
  assert.equal(result.messages[0].label,'Text')
  const old = await request('/' + id + '/file/1')
  const first = await readProject(new Blob([Buffer.from(old.archive,'base64')]), new AbortController().signal)
  assert.equal(first.entries[0].value,'A blue bowl')
  me = { ...people[1], workspace: randomUUID() }
  assert.deepEqual((await request('')).projects,[])
  await request('/' + id + '/messages',undefined,404)
  await request('/' + id + '/file/1',undefined,404)
})
