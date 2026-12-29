// The workspace is the sole writer of Yjs updates. Clients can request an edit
// or add a comment, never supply serialized updates or set an author's identity.
import * as Y from 'yjs'
import { z } from 'zod'
import { strFromU8, unzipSync } from 'fflate'
import { HTTPException } from 'hono/http-exception'
import { randomUUID } from 'node:crypto'
import { draftEntries, draftForm } from '../src/tools/graph-history-file.js'
import { modules } from '../src/tools/pipeline.js'

const fail = (code, message) => { throw new HTTPException(code, { message }) }
const id = z.uuid()
const target = z.object({ id })
const save = z.object({
  id: id.optional(), revision: z.int().positive().optional(), archive: z.string().max(16_000_000),
  notes: z.string().trim().max(1600).optional(), allowEdits: z.boolean().optional(),
})
const read = async (c, schema) => {
  const parsed = schema.safeParse(await c.req.json())
  if (!parsed.success) fail(400, 'Check your project, notes and media size, then try again.')
  return parsed.data
}
function inspect(archive) {
  try {
    const bytes = Buffer.from(archive, 'base64')
    if (bytes.length > 11 * 1024 ** 2) fail(413, 'Trim the project to 11 MB before sharing.')
    const seen = new Set()
    const meta = unzipSync(bytes, { filter({ name, size, originalSize, compression }) {
      if (seen.has(name) || seen.size >= 25 || !size || size !== originalSize || compression !== 0 ||
          (name === 'project.json' ? size > 512 * 1024 : !/^source-\d+$/.test(name)))
        throw Error()
      seen.add(name)
      return name === 'project.json'
    } })
    const data = JSON.parse(strFromU8(meta['project.json']))
    if (data.format !== 'openkrea-project/1' || typeof data.name !== 'string' ||
        !data.name.trim() || data.name.length > 65) throw Error()
    const entries = draftEntries(data.entries)
    draftForm(entries, data.form)
    const nodes = entries.map(({ id, type }) => ({ id, label: modules[type].label }))
    for (const n of data.entries) {
      if (n.type === 'input' || n.media) {
        if (!seen.delete('source-' + n.id) ||
          !(n.type === 'input' && n.media === 'image/png' ||
            n.type === 'recording' && n.media === 'audio/wav' ||
            n.type === 'clip' && ['video/mp4','video/webm'].includes(n.media))) throw Error()
      }
    }
    if (seen.size !== 1) throw Error()
    return { bytes, name: data.name.trim(), nodes }
  } catch (error) {
    if (error instanceof HTTPException) throw error
    fail(400, 'Save a valid workflow in the node editor before sharing.')
  }
}

export function installProjects(app, db, auth) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY, workspace TEXT NOT NULL REFERENCES workspaces(id),
      owner TEXT NOT NULL REFERENCES users(id), allowEdits INTEGER NOT NULL,
      name TEXT NOT NULL, notes TEXT NOT NULL, revision INTEGER NOT NULL, updated INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS workspace_projects ON projects(workspace,updated);
    CREATE TABLE IF NOT EXISTS project_versions (
      project TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      revision INTEGER NOT NULL, author TEXT NOT NULL REFERENCES users(id), saved INTEGER NOT NULL,
      document BLOB NOT NULL, nodes TEXT NOT NULL, PRIMARY KEY(project,revision)
    );
    CREATE TABLE IF NOT EXISTS project_threads (
      project TEXT PRIMARY KEY REFERENCES projects(id) ON DELETE CASCADE,
      version INTEGER NOT NULL, state BLOB NOT NULL
    );
  `)
  const get = (sql,...args) => db.prepare(sql).get(...args)
  const run = (sql,...args) => db.prepare(sql).run(...args)
  function project(me, projectId) {
    const row = get('SELECT * FROM projects WHERE id=? AND workspace=?', projectId, me.workspace)
    if (!row) fail(404, 'This project is unavailable in your workspace.')
    return row
  }
  const manages = (me, row) => me.userId === row.owner || ['admin', 'owner'].includes(me.role)
  const describe = (me, row) => ({
    ...row, allowEdits: !!row.allowEdits, manage: manages(me,row),
    editable: row.owner === me.userId || !!row.allowEdits,
  })
  function manage(c, id) {
    const me = auth.session(c)
    const row = project(me, id)
    if (!manages(me,row)) fail(403, 'Ask the project owner to change access.')
    return row
  }
  app.get('/projects', c => {
    const me = auth.session(c)
    const rows = db.prepare('SELECT * FROM projects WHERE workspace=? ORDER BY updated DESC').all(me.workspace)
    return c.json({ projects: rows.map(row => describe(me, row)) })
  })
  app.post('/projects/save', async c => {
    const data = await read(c, save)
    const me = auth.session(c)
    const previous = data.id && project(me, data.id)
    if (previous && !describe(me, previous).editable)
      fail(403, 'This workflow is view-only. Save your changes as a separate project.')
    if (previous && data.revision !== previous.revision)
      fail(409, 'Another person saved a newer version. Open it or share your edits as a new project.')
    const { bytes, name, nodes } = inspect(data.archive)
    const key = data.id ?? randomUUID()
    const revision = (previous?.revision || 0) + 1
    const now = Date.now()
    db.exec('BEGIN IMMEDIATE')
    try {
      if (!previous) run('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?)',
        key,me.workspace,me.userId,Number(!!data.allowEdits),name,data.notes || '',revision,now)
      else if (!run('UPDATE projects SET name=?, revision=?, updated=? WHERE id=? AND revision=?',
        name,revision,now,key,previous.revision).changes)
        fail(409,'Refresh to open the latest version.')
      run('INSERT INTO project_versions VALUES(?,?,?,?,?,?)',key,revision,me.userId,now,bytes,JSON.stringify(nodes))
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    return c.json(describe(me,project(me,key)))
  })
  app.post('/projects/access', async c => {
    const data = await read(c, target.extend({ allowEdits: z.boolean(), notes: z.string().trim().max(1600) }))
    manage(c, data.id)
    run('UPDATE projects SET allowEdits=?, notes=? WHERE id=?', Number(data.allowEdits),data.notes,data.id)
    return c.json({ updated: true })
  })
  app.post('/projects/transfer', async c => {
    const data = await read(c, target.extend({ userId: id }))
    const row = manage(c, data.id)
    auth.member(data.userId, row.workspace)
    run('UPDATE projects SET owner=? WHERE id=?',data.userId,row.id)
    return c.json({ owner: data.userId })
  })
  app.get('/projects/:id/file/:revision', c => {
    const row = project(auth.session(c),c.req.param('id'))
    const version = get('SELECT document FROM project_versions WHERE project=? AND revision=?',row.id,c.req.param('revision'))
    if (!version) fail(404,'Choose an existing version.')
    return c.json({ archive: Buffer.from(version.document).toString('base64') })
  })
  app.get('/projects/:id', c => {
    const me = auth.session(c)
    const row = project(me,c.req.param('id'))
    const versions = db.prepare(`SELECT revision, saved, u.name AS author FROM project_versions v
      JOIN users u ON u.id=v.author WHERE project=? ORDER BY revision DESC`).all(row.id)
    const version = c.req.query('revision') ?? row.revision
    const record = get('SELECT nodes FROM project_versions WHERE project=? AND revision=?',row.id,version)
    if (!record) fail(404,'Choose an existing version.')
    return c.json({ ...describe(me,row), versions, nodes: JSON.parse(record.nodes) })
  })
  // Each change names its source version and node. Keep the thread open while
  // collaborators save new graph revisions and search old conversations.
  const rooms = new Map()
  function room(key) {
    const stored = get('SELECT version,state FROM project_threads WHERE project=?', key)
    if (rooms.get(key)?.version === (stored?.version || 0)) return rooms.get(key)
    const doc = new Y.Doc()
    if (stored) Y.applyUpdate(doc,stored.state)
    const result = { doc, messages: doc.getArray('messages'), version: stored?.version || 0 }
    if (rooms.size >= 32) rooms.delete(rooms.keys().next().value)
    rooms.set(key,result)
    return result
  }
  app.post('/projects/message', async c => {
    const data = await read(c, target.extend({
      node: z.int().positive().optional(), revision: z.int().positive(),
      text: z.string().trim().min(1).max(1600),
    }))
    const me = auth.session(c)
    const row = project(me,data.id)
    const record = get('SELECT nodes FROM project_versions WHERE project=? AND revision=?',row.id,data.revision)
    const node = record && JSON.parse(record.nodes).find(item => item.id === data.node)
    if (!record || (data.node && !node)) fail(409,'Refresh and choose a current step.')
    const thread = room(row.id)
    const entry = {
      id: randomUUID(), name: me.name, text: data.text, node: node?.id ?? null,
      label: node?.label ?? '', revision: data.revision, at: Date.now(),
    }
    thread.messages.push([entry])
    try {
      run('INSERT INTO project_threads VALUES(?,?,?) ON CONFLICT(project) DO UPDATE SET version=excluded.version, state=excluded.state',
        row.id,thread.version + 1,Y.encodeStateAsUpdate(thread.doc))
      thread.version++
    } catch (error) {
      rooms.delete(row.id)
      throw error
    }
    return c.json(entry,201)
  })
  app.get('/projects/:id/messages', c => {
    const row = project(auth.session(c),c.req.param('id'))
    const thread = room(row.id)
    const q = (c.req.query('q') || '').trim().toLowerCase()
    if (!q && c.req.query('since') === String(thread.version))
      return c.json({ revision: row.revision, version: thread.version })
    const messages = thread.messages.toArray().filter(m =>
      [m.name,m.text,m.label,m.node && '#' + m.node].some(s => s && s.toLowerCase().includes(q)))
    return c.json({ messages, revision: row.revision, version: thread.version })
  })
}
