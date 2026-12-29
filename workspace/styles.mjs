// A code identifies one immutable FLUX release. It never grants access.
// The catalog contains no dataset, signed download token or provider key.
import { HTTPException } from 'hono/http-exception'
import { customAlphabet, nanoid } from 'nanoid'
import { z } from 'zod'

const nextCode = customAlphabet('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', 12)
const code = z.string().trim().toUpperCase().regex(/^[2-9A-HJ-NP-Z]{12}$/)
const name = z.string().trim().min(1).max(64)
const trigger = z.string().trim().regex(/^[a-zA-Z0-9_]{2,32}$/)
const weights = z.string().trim().max(2048).refine(value => {
  if (!/^https:\/\/(?:[a-z0-9-]+\.)*fal\.media\/[\w.\-~%/]+\.safetensors$/.test(value)) return false
  try {
    const address = new URL(value)
    return address.href === value && !/%(?:2f|5c|00)/i.test(address.pathname)
  } catch { return false }
})
const release = z.strictObject({
  name, trigger, weights, previous: code.optional(), rights: z.literal(true),
})

const unavailable = () => {
  throw new HTTPException(404, { message: 'No accessible style with this code. Check the workspace and ask the creator to share this version.' })
}
async function input(c, schema, message) {
  if (c.req.header('content-type')?.split(';')[0] !== 'application/json')
    throw new HTTPException(415, { message: 'Use a JSON request.' })
  const parsed = schema.safeParse(await c.req.json().catch(() => null))
  if (!parsed.success) throw new HTTPException(400, { message })
  return parsed.data
}

export function installStyles(app, db, auth) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS style_versions (
      id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, family TEXT NOT NULL,
      workspace TEXT NOT NULL, owner TEXT NOT NULL, name TEXT NOT NULL,
      trigger TEXT NOT NULL, weights TEXT, version INTEGER NOT NULL,
      shared INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL,
      UNIQUE(family, version)
    );
    CREATE INDEX IF NOT EXISTS style_access ON style_versions(workspace, owner, shared);
    -- A future invitation must not silently reshare the creator's old work.
    CREATE TRIGGER IF NOT EXISTS stop_style_sharing AFTER DELETE ON members
    BEGIN
      UPDATE style_versions SET shared=0
        WHERE workspace=OLD.workspace AND owner=OLD.userId AND shared=1;
    END;
  `)
  // Both the version creator and the reader must still be members, even
  // when invoked with an earlier session snapshot by a service client.
  const visible = `SELECT s.* FROM style_versions s
    JOIN workspaces w ON w.id=s.workspace AND w.archived=0
    JOIN members creator ON creator.workspace=s.workspace AND creator.userId=s.owner
    JOIN members reader ON reader.workspace=s.workspace AND reader.userId=?
    WHERE s.workspace=? AND s.weights IS NOT NULL AND (s.owner=reader.userId OR s.shared=1)`
  const list = db.prepare(visible + ' ORDER BY s.created DESC, s.version DESC')
  const find = db.prepare(visible + ' AND s.code=?')
  const save = db.prepare(`INSERT INTO style_versions
    (id, code, family, workspace, owner, name, trigger, weights, created, version)
    SELECT ?,?,?,?,?,?,?,?,?,COALESCE(MAX(version), 0)+1 FROM style_versions WHERE family=?
    RETURNING *`)
  const clean = ({ workspace, shared, ...item }) => ({ ...item, shared: !!shared })
  const metadata = ({ weights, ...item }) => item
  const select = (me, value, own = false) => {
    const row = find.get(me.userId, me.workspace, value)
    if (!row || (own && row.owner !== me.userId)) unavailable()
    return clean(row)
  }
  auth.styles = me => list.all(me.userId, me.workspace).map(clean)
  app.get('/styles/list', c => c.json({ styles: auth.styles(auth.session(c)).map(metadata) }))
  app.post('/styles/select', async c => {
    const data = await input(c, z.strictObject({ code }), 'Enter the 12-character style code.')
    return c.json(select(auth.session(c), data.code))
  })
  app.post('/styles/save', async c => {
    const data = await input(c, release, 'Check the name, trigger word and permission. Use a direct .safetensors link from fal.media without a query or a key.')
    const me = auth.session(c)
    const family = data.previous ? select(me, data.previous, true).family : nanoid()
    const result = save.get(nanoid(), nextCode(), family, me.workspace, me.userId, data.name,
      data.trigger, data.weights, Date.now(), family)
    return c.json(metadata(clean(result)), 201)
  })
  app.post('/styles/access', async c => {
    const data = await input(c, z.strictObject({ code, shared: z.boolean() }), 'Choose who can use this style.')
    const me = auth.session(c)
    const item = select(me, data.code, true)
    db.prepare('UPDATE style_versions SET shared=? WHERE id=?').run(Number(data.shared), item.id)
    return c.json({ shared: data.shared })
  })
  app.post('/styles/remove', async c => {
    const data = await input(c, z.strictObject({ code }), 'Choose a saved version.')
    const item = select(auth.session(c), data.code, true)
    // Keep a tombstone so old links and version numbers are never reassigned.
    db.prepare("UPDATE style_versions SET weights=NULL,name='',trigger='',shared=0 WHERE id=?").run(item.id)
    return c.json({ removed: true })
  })
}
