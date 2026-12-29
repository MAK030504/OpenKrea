// The hosted form executes only the studio's reviewed, on-device text and
// picture operations. A release stores settings, never input media or keys.
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import { HTTPException } from 'hono/http-exception'
import { photos } from '../src/photos.js'
import { portableGraph } from '../src/tools/pipeline.js'
import { formSchema, validateField } from '../src/tools/app-schema.js'
import { embed } from './publish-embed.mjs'

const allowed = new Set([
  'text', 'split', 'join', 'textOut', 'input', 'output', 'caption', 'overlay', 'mask',
  'resize', 'cutout', 'print', 'blend', 'tone', 'blur', 'saturation', 'invert',
])
const digest = token => createHash('sha256').update(token).digest('hex')
const fail = (status, message) => { throw new HTTPException(status, { message }) }
const denied = () => fail(404, 'This form is private or the link has expired. Ask the publisher for access.')

async function read(c) {
  if (c.req.header('content-type')?.split(';')[0] !== 'application/json')
    fail(415, 'Send form data as JSON.')
  const data = await c.req.json().catch(() => null)
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400, 'Check the form and try again.')
  return data
}

function snapshot(data) {
  const { name, version, projectId, id } = data
  const project = projectId ?? id
  if (typeof project !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(project) ||
      typeof name !== 'string' || !name.trim() || name.length > 65 ||
      !Number.isSafeInteger(version) || version < 1)
    fail(400, 'Choose a saved app version.')
  let entries, fields
  try {
    entries = portableGraph(data.entries)
    fields = formSchema(entries, data.form, { strict: true })
  } catch {
    fail(400, 'Check the app inputs and connections in the editor, then save another version.')
  }
  if (entries.some(n => !allowed.has(n.type)))
    fail(400, 'Use text and picture effects only. Run model, 3D, video or audio steps in the studio.')
  if (fields.filter(f => f.kind === 'output' && f.visible).length > 4)
    fail(400, 'Show up to four results in your form.')
  return { project, name: name.trim(), version, body: JSON.stringify({ entries, fields }) }
}

function unpack(row) {
  const { entries, fields } = JSON.parse(row.body)
  let visible = 0
  // No port IDs, hidden defaults, graph properties or source keys cross this boundary.
  for (const f of fields) if (f.visible) f.publicKey = 'field' + (++visible)
  return { entries, fields }
}

function description(row) {
  const { fields } = unpack(row)
  return {
    id: row.id, name: row.name, version: row.version,
    fields: fields.filter(f => f.visible).map(f => ({
      key: f.publicKey, kind: f.kind, label: f.label, description: f.description,
      ...(f.kind === 'output' ? {} : {
        required: f.required, initial: f.initial, min: f.min, max: f.max,
        choices: f.kind === 'image' ? undefined : f.choices,
        sample: f.kind === 'image' && f.initial ? photos[Number(f.initial)].slice(1) : undefined,
      }),
    })),
  }
}

function bind(row, values) {
  const { entries, fields } = unpack(row)
  if (!values || typeof values !== 'object' || Array.isArray(values))
    fail(400, 'Provide form values.')
  const images = [], outputs = []
  const extra = new Set(Object.keys(values))
  for (const f of fields) {
    if (f.kind === 'output') {
      if (f.visible) outputs.push({ id: f.id, key: f.publicKey, label: f.label })
      continue
    }
    const supplied = f.visible && extra.delete(f.publicKey)
    const value = supplied ? values[f.publicKey] : undefined
    if (supplied && typeof value !== 'string') fail(400, 'Check the value for ' + f.label + '.')
    if (f.kind === 'image') {
      if (!value && !f.initial) fail(400, 'Choose a picture for ' + f.label + '.')
      if (value && (value.length > 11200000 || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)))
        fail(400, 'Choose a PNG, JPEG or WebP up to 8 MB.')
      images.push({ id: f.id, value, sample: f.initial })
    } else {
      if (supplied && !value.trim() && f.required) fail(400, 'Enter a value for ' + f.label + '.')
      const node = entries.find(n => n.id === f.id)
      try {
        node[f.key] = validateField(f, value?.trim() || f.initial)
      } catch {
        fail(400, f.visible ? 'Check the value for ' + f.label + '.' : 'Ask the publisher to review this form.')
      }
    }
  }
  if (extra.size) fail(400, 'Send only the fields shown in this form.')
  return { entries, images, outputs }
}

function render(data, signal) {
  signal?.throwIfAborted()
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./publish-worker.mjs', import.meta.url), {
      workerData: data, resourceLimits: { maxOldGenerationSizeMb: 128 },
    })
    let finished = false
    const timeout = setTimeout(() => finish(new Error('Timeout')), 30000)
    const cancel = () => finish(signal.reason)
    function finish(error, value) {
      if (finished) return
      finished = true
      clearTimeout(timeout)
      signal?.removeEventListener('abort', cancel)
      worker.removeAllListeners('message')
      void worker.terminate()
      if (error) reject(error)
      else resolve(value)
    }
    signal?.addEventListener('abort', cancel, { once: true })
    worker.once('message', data => finish(null, data))
    worker.once('error', finish)
    worker.once('exit', () => finish(new Error('Worker ended')))
  })
}

export function installPublish(app, db, auth) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS published_apps (
      id TEXT PRIMARY KEY, workspace TEXT NOT NULL, owner TEXT NOT NULL, project TEXT NOT NULL,
      version INTEGER NOT NULL, name TEXT NOT NULL, body TEXT NOT NULL, created INTEGER NOT NULL,
      access TEXT NOT NULL DEFAULT 'private', grantHash TEXT,
      UNIQUE(workspace, owner, project, version)
    );
    CREATE TRIGGER IF NOT EXISTS private_after_member_removal
    AFTER DELETE ON members BEGIN
      UPDATE published_apps SET access='private',grantHash=NULL
      WHERE workspace=OLD.workspace AND owner=OLD.userId;
    END;
  `)
  const live = `FROM published_apps p
    JOIN members m ON m.userId=p.owner AND m.workspace=p.workspace
    JOIN workspaces w ON w.id=p.workspace AND w.archived=0`
  const get = db.prepare('SELECT p.*, m.role ' + live + ' WHERE p.id=?')
  const member = db.prepare('SELECT 1 FROM members WHERE workspace=? AND userId=?')
  const list = me => !member.get(me.workspace, me.userId) ? [] : db.prepare(`SELECT p.id, p.name, p.version ${live}
      WHERE p.workspace=? AND (p.owner=? OR p.access='workspace')
      ORDER BY p.created DESC`).all(me.workspace, me.userId)

  function authorize(me, id, token) {
    const row = get.get(id)
    if (!row) denied()
    if (token !== undefined) {
      if (typeof token !== 'string' || token.length !== 43 ||
          row.access !== 'link' || row.grantHash !== digest(token)) denied()
    } else if (!me || me.workspace !== row.workspace ||
        !member.get(me.workspace, me.userId) ||
        (me.userId !== row.owner && row.access !== 'workspace')) denied()
    return row
  }

  let busy = false
  async function run(me, id, fields, signal, token, recheck) {
    const row = authorize(me, id, token)
    if (busy) fail(429, 'Another form is running. Try again in a moment.')
    const data = bind(row, fields)
    const actor = me ?? { userId: row.owner, role: row.role, workspace: row.workspace }
    const receipt = auth.billing.reserve(actor, 'workspace-app', 1)
    busy = true
    try {
      const outputs = await render(data, signal)
      authorize(recheck ? recheck() : me, id, token)
      auth.billing.settle(receipt, 'completed')
      return { outputs }
    } catch (error) {
      auth.billing.settle(receipt, signal?.aborted ? 'cancelled' : 'failed')
      if (error instanceof HTTPException) throw error
      // Keep execution details, including error messages from hidden nodes, private.
      fail(422, 'Could not finish. Check the text and pictures, or ask the publisher for help.')
    } finally {
      busy = false
    }
  }

  app.get('/publish', c => {
    const me = auth.session(c)
    const mine = db.prepare(`SELECT id,name,version,access,created FROM published_apps
      WHERE workspace=? AND owner=? ORDER BY created DESC`).all(me.workspace, me.userId)
    const owned = new Set(mine.map(row => row.id))
    return c.json({ mine, shared: list(me).filter(row => !owned.has(row.id)) })
  })

  app.post('/publish', async c => {
    const data = await read(c)
    const me = auth.session(c)
    const { project, name, version, body } = snapshot(data)
    const id = randomUUID()
    const result = db.prepare(`INSERT INTO published_apps
      (id,workspace,owner,project,version,name,body,created) VALUES(?,?,?,?,?,?,?,?)
      ON CONFLICT(workspace,owner,project,version) DO NOTHING`)
      .run(id, me.workspace, me.userId, project, version, name, body, Date.now())
    if (!result.changes) fail(409, 'This version is already hosted. Save a new version to publish changes.')
    return c.json({ id, name, version, access: 'private' }, 201)
  })

  app.post('/publish/access/:id', async c => {
    const { access } = await read(c)
    const me = auth.session(c)
    if (!['private', 'workspace', 'link'].includes(access)) fail(400, 'Choose who can run this form.')
    const token = access === 'link' ? randomBytes(32).toString('base64url') : undefined
    const result = db.prepare(`UPDATE published_apps SET access=?, grantHash=?
      WHERE id=? AND workspace=? AND owner=?`).run(access, token ? digest(token) : null,
        c.req.param('id'), me.workspace, me.userId)
    if (!result.changes) denied()
    return c.json({ access, token })
  })

  app.post('/publish/remove/:id', async c => {
    await read(c)
    const me = auth.session(c)
    const result = db.prepare('DELETE FROM published_apps WHERE id=? AND workspace=? AND owner=?')
      .run(c.req.param('id'), me.workspace, me.userId)
    if (!result.changes) denied()
    return c.json({ removed: true })
  })

  app.get('/publish/embed/:id', embed)
  app.post('/publish/run/:id', async c => {
    const { token, action, fields } = await read(c)
    const id = c.req.param('id')
    const current = () => token === undefined ? auth.session(c) : null
    if (action === 'form') return c.json(description(authorize(current(), id, token)))
    if (action !== 'run') fail(400, 'Choose an app action.')
    return c.json(await run(current(), id, fields, c.req.raw.signal, token, current))
  })

  auth.apps = {
    list,
    appInfo: (me, id) => description(authorize(me, id)),
    run: (me, id, fields, signal) => run(me, id, fields, signal),
  }
  return auth.apps
}
