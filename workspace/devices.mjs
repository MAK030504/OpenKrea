// OAuth 2.0 device grant for the packaged studio. The browser approves access
// with its existing session. A device never receives that session or an API key.
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { HTTPException } from 'hono/http-exception'

const hash = value => createHash('sha256').update(value).digest('hex')
const secret = () => randomBytes(32).toString('base64url')
const client = 'openkrea-native'
const scope = 'projects.read'
const lifetime = 3600
const challenge = 300
const fail = (status, message) => { throw new HTTPException(status, { message }) }
const invalid = (c, error) => c.json({ error }, 400)

export function installDevices(api, db, auth) {
  db.exec(`CREATE TABLE IF NOT EXISTS device_access (
    id TEXT PRIMARY KEY, digest TEXT UNIQUE NOT NULL, userId TEXT NOT NULL,
    workspace TEXT NOT NULL, label TEXT NOT NULL, expires INTEGER NOT NULL,
    FOREIGN KEY(userId, workspace) REFERENCES members(userId, workspace) ON DELETE CASCADE
  )`)
  const pending = new Map()
  const attempts = new Map()
  const cleanup = () => {
    const now = Date.now()
    for (const [key, row] of pending) if (row.expires <= now) pending.delete(key)
    for (const [user, row] of attempts) if (row.until <= now) attempts.delete(user)
    db.prepare('DELETE FROM device_access WHERE expires<=?').run(now)
  }
  const lookup = db.prepare('SELECT * FROM device_access WHERE digest=? AND expires>?')
  function current(c) {
    const token = c.req.header('authorization')?.match(/^Bearer (od_[\w-]{43})$/)?.[1]
    const row = token && lookup.get(hash(token), Date.now())
    if (!row) fail(401, 'This device is disconnected. Connect again from My devices.')
    return row
  }

  api.post('/device/code', async c => {
    if (!auth.origin.startsWith('https://')) return invalid(c, 'unauthorized_client')
    const form = await c.req.parseBody()
    if (form.client_id !== client || form.scope !== scope) return invalid(c, 'invalid_request')
    cleanup()
    if (pending.size >= 256) return c.json({ error: 'temporarily_unavailable' }, 429)
    // 50 random bits without visually ambiguous letters. Never include the
    // human code or the device secret in a web link or a browser history entry.
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
    const code = [...randomBytes(10)].map(b => alphabet[b & 31]).join('')
    if (pending.has(code)) return c.json({ error: 'temporarily_unavailable' }, 503)
    const device = secret()
    pending.set(code, {
      digest: hash(device), expires: Date.now() + challenge * 1000,
      next: 0, interval: 5000,
    })
    c.header('Pragma', 'no-cache')
    return c.json({
      device_code: device, user_code: code.slice(0, 5) + '-' + code.slice(5),
      verification_uri: auth.origin + '/#/app', expires_in: challenge, interval: 5,
    })
  })

  api.post('/device/token', async c => {
    const form = await c.req.parseBody()
    c.header('Pragma', 'no-cache')
    if (form.client_id !== client || form.grant_type !== 'urn:ietf:params:oauth:grant-type:device_code' ||
        !/^[\w-]{43}$/.test(form.device_code)) return invalid(c, 'invalid_request')
    const digest = hash(form.device_code)
    const match = [...pending].find(([, row]) => row.digest === digest)
    if (!match) return invalid(c, 'expired_token')
    const [code, row] = match
    const now = Date.now()
    if (now >= row.expires) {
      pending.delete(code)
      return invalid(c, 'expired_token')
    }
    if (now < row.next) {
      row.interval += 5000
      row.next = now + row.interval
      return invalid(c, 'slow_down')
    }
    row.next = now + row.interval
    if (!row.decision) return invalid(c, 'authorization_pending')
    pending.delete(code)
    if (row.decision !== 'allow' || !lookup.get(hash(row.token), now)) return invalid(c, 'access_denied')
    return c.json({
      token_type: 'Bearer', access_token: row.token, scope,
      expires_in: Math.floor((row.until - now) / 1000),
    })
  })

  api.get('/device', c => {
    const me = auth.session(c)
    cleanup()
    const devices = db.prepare('SELECT id, label, expires FROM device_access WHERE userId=? AND workspace=? ORDER BY expires DESC')
      .all(me.userId, me.workspace)
    const space = db.prepare('SELECT name FROM workspaces WHERE id=?').get(me.workspace)
    return c.json({ devices, workspace: me.workspace, name: space.name, secure: auth.origin.startsWith('https://') })
  })

  api.post('/device/decision', async c => {
    const data = await c.req.json()
    const me = auth.session(c)
    cleanup()
    const count = attempts.get(me.userId) || { n: 0, until: Date.now() + 60000 }
    attempts.set(me.userId, count)
    if (++count.n > 10) fail(429, 'Wait one minute and check the code on your device.')
    const code = String(data?.code).trim().toUpperCase().replace(/[\s-]/g, '')
    const row = pending.get(code)
    if (!row || row.decision) fail(400, 'Check the code or start a new connection from your device.')
    if (data.decision === 'deny') {
      row.decision = 'deny'
      return c.json({ approved: false })
    }
    const label = typeof data.label === 'string' && data.label.trim()
    if (data.decision !== 'allow' || !label || label.length > 48) fail(400, 'Give your device a short name.')
    const token = 'od_' + secret()
    const until = Date.now() + lifetime * 1000
    db.prepare('INSERT INTO device_access (id,digest,userId,workspace,label,expires) VALUES(?,?,?,?,?,?)')
      .run(randomUUID(), hash(token), me.userId, me.workspace, label, until)
    Object.assign(row, { decision: 'allow', token, until })
    return c.json({ approved: true })
  })

  api.post('/device/revoke', async c => {
    const data = await c.req.json()
    const me = auth.session(c)
    db.prepare('DELETE FROM device_access WHERE userId=? AND workspace=? AND id=?')
      .run(me.userId, me.workspace, String(data?.id))
    return c.json({ revoked: true })
  })
  api.post('/device/disconnect', c => {
    db.prepare('DELETE FROM device_access WHERE id=?').run(current(c).id)
    return c.json({ revoked: true })
  })

  // Only the existing project list and exact version download may use this
  // permission. Editing, comments, membership and billing still require login.
  return {
    ...auth,
    session(c, options) {
      if (c.req.method !== 'GET' || !c.req.header('authorization') ||
          !/^\/api\/projects(?:\/[\da-f-]{36}\/file\/\d+)?$/.test(c.req.path))
        return auth.session(c, options)
      const device = current(c)
      return auth.member(device.userId, device.workspace)
    },
  }
}
