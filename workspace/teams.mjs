import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { AccessControl } from 'accesscontrol'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { HTTPException } from 'hono/http-exception'
import Scrypt from 'scrypt-kdf'

const access = new AccessControl()
access.grant('member').readAny('directory')
access.grant('admin').extend('member').createAny('invitation').deleteAny('member')
access.grant('owner').extend('admin').updateAny('member').deleteAny('admin').createAny('admin')
access.lock()

const cookie = 'openkrea_team'
const lifetime = 12 * 60 * 60
const token = () => randomBytes(32).toString('base64url')
const digest = value => createHash('sha256').update(value).digest('hex')
const fail = (status, message) => { throw new HTTPException(status, { message }) }
const forbidden = () => fail(403, 'Ask the workspace owner to make this change.')
const signedOut = () => fail(401, 'Sign in again to access your workspaces.')
function text(value, label, max = 80) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max)
    fail(400, 'Enter ' + label + ' using up to ' + max + ' characters.')
  return value.trim()
}
function address(value) {
  const email = text(value, 'an email address', 254).toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(email)) fail(400, 'Enter a valid email address.')
  return email
}
function password(value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 256)
    fail(400, 'Use a password with 12–256 characters.')
  return value
}
async function body(c) {
  if (c.req.header('content-type')?.split(';')[0] !== 'application/json') fail(415, 'Expected JSON.')
  const data = await c.req.json().catch(() => null)
  if (!data || typeof data !== 'object' || Array.isArray(data)) fail(400, 'Check the form and try again.')
  return data
}

export function installTeams(app, db, { origin } = {}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL COLLATE NOCASE,
      identity TEXT NOT NULL DEFAULT '', password BLOB, UNIQUE(email, identity)
    );
    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS members (
      userId TEXT NOT NULL REFERENCES users(id), workspace TEXT NOT NULL REFERENCES workspaces(id),
      role TEXT NOT NULL CHECK(role IN ('owner','admin','member')), PRIMARY KEY(userId, workspace)
    );
    CREATE UNIQUE INDEX IF NOT EXISTS team_owner ON members(workspace) WHERE role='owner';
    CREATE TABLE IF NOT EXISTS team_sessions (
      hash TEXT PRIMARY KEY, userId TEXT NOT NULL, workspace TEXT NOT NULL, expires INTEGER NOT NULL,
      FOREIGN KEY(userId, workspace) REFERENCES members(userId,workspace) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS team_invitations (
      id TEXT PRIMARY KEY, hash TEXT NOT NULL UNIQUE, email TEXT NOT NULL COLLATE NOCASE,
      workspace TEXT NOT NULL REFERENCES workspaces(id), inviter TEXT NOT NULL REFERENCES users(id),
      role TEXT NOT NULL CHECK(role IN ('admin','member')), expires INTEGER NOT NULL,
      UNIQUE(email,workspace)
    );
    CREATE TABLE IF NOT EXISTS team_attempts (
      email TEXT PRIMARY KEY, count INTEGER NOT NULL, expires INTEGER NOT NULL
    );
  `)
  const get = (sql, ...args) => db.prepare(sql).get(...args)
  const run = (sql, ...args) => db.prepare(sql).run(...args)
  function atomic(fn) {
    db.exec('SAVEPOINT team_change')
    try {
      const result = fn()
      db.exec('RELEASE team_change')
      return result
    } catch (error) {
      db.exec('ROLLBACK TO team_change; RELEASE team_change')
      throw error
    }
  }
  const empty = () => !get('SELECT 1 FROM workspaces LIMIT 1')
  const current = c => digest(getCookie(c, cookie) || '')
  // Hold a request until a relevant access change. The next request checks
  // the current cookie again, including after another tab switched accounts.
  const listeners = new Set()
  function wake(matches) {
    for (const listener of listeners) if (matches(listener)) listener.finish()
  }
  function changed(c) {
    c.header('X-Workspace-Changed', '1')
    const message = 'Your workspace or account changed. Refresh this page first.'
    throw new HTTPException(409, { message, res: c.json({ error: message }, 409) })
  }
  const cookieOptions = c => ({
    path: '/', sameSite: 'Lax', httpOnly: true,
    secure: new URL(origin || c.req.url).protocol === 'https:',
  })
  function member(userId, workspace, { allowArchived = false } = {}) {
    const me = get(`SELECT m.userId, u.name, u.email, m.workspace, m.role, w.archived,
        u.identity <> '' AS sso
      FROM members m JOIN users u ON u.id=m.userId JOIN workspaces w ON w.id=m.workspace
      WHERE m.userId=? AND m.workspace=?`, userId, workspace)
    if (!me) signedOut()
    if (me.archived && !allowArchived) fail(403, 'This workspace is archived. Switch spaces or restore it first.')
    return { ...me, archived: !!me.archived, sso: !!me.sso }
  }
  function session(c, options) {
    const login = get('SELECT userId,workspace FROM team_sessions WHERE hash=? AND expires>?', current(c), Date.now())
    if (!login) signedOut()
    const expected = c.req.header('x-workspace-id')
    const user = c.req.header('x-workspace-user')
    if ((expected && login.workspace !== expected) || (user && login.userId !== user)) changed(c)
    return member(login.userId, login.workspace, options)
  }
  function issue(c, userId, workspace) {
    const value = token()
    const previous = current(c)
    atomic(() => {
      run('DELETE FROM team_sessions WHERE hash=? OR expires<=?', previous, Date.now())
      run('INSERT INTO team_sessions VALUES(?,?,?,?)', digest(value), userId, workspace, Date.now() + lifetime * 1000)
    })
    setCookie(c, cookie, value, { ...cookieOptions(c), maxAge: lifetime })
    wake(listener => listener.hash === previous)
    return { workspace }
  }
  function newSpace(userId, name) {
    const id = randomUUID()
    run('INSERT INTO workspaces(id,name) VALUES(?,?)', id, text(name, 'a workspace name'))
    run("INSERT INTO members VALUES(?,?,'owner')", userId, id)
    return id
  }

  // Each SSO provider has its own identity namespace. A matching email on a
  // password account or a different provider never authorizes a SAML session.
  function provision(workspace, email, name) {
    email = address(email)
    if (!get('SELECT 1 FROM workspaces WHERE id=? AND archived=0', workspace)) forbidden()
    return atomic(() => {
      run(`INSERT INTO users(id, name, email, identity) VALUES(?,?,?,?)
        ON CONFLICT(email,identity) DO UPDATE SET name=excluded.name`,
      randomUUID(), text(name || email.split('@')[0], 'a name'), email, workspace)
      const { id } = get('SELECT id FROM users WHERE email=? AND identity=?', email, workspace)
      run("INSERT OR IGNORE INTO members VALUES(?,?,'member')", id, workspace)
      return id
    })
  }
  function signIn(c, email, workspace) {
    const user = get(`SELECT u.id FROM users u JOIN members m ON m.userId=u.id
      JOIN workspaces w ON w.id=m.workspace
      WHERE u.email=? AND u.identity=? AND m.workspace=? AND w.archived=0`,
    address(email), workspace, workspace)
    if (!user) fail(403, 'Ask your administrator to add your account first.')
    return issue(c, user.id, workspace)
  }
  const hasProjects = () => !!get("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='projects'")
  function revoke(userId, workspace, transferTo) {
    const member = get(`SELECT u.email, m.role FROM users u JOIN members m ON m.userId=u.id
      WHERE u.id=? AND m.workspace=?`, userId, workspace)
    if (!member) return false
    if (member.role === 'owner') fail(409, 'Transfer ownership before removing the owner.')
    atomic(() => {
      // Directory deactivation and removal from Teams use the same handoff.
      // Preserve versions, authors, discussion and access settings.
      if (hasProjects()) {
        const recipient = transferTo ?? get("SELECT userId FROM members WHERE workspace=? AND role='owner'", workspace)?.userId
        if (!recipient || recipient === userId ||
            !get('SELECT 1 FROM members WHERE workspace=? AND userId=?', workspace, recipient))
          fail(409, 'Choose a current member to receive the shared projects.')
        run('UPDATE projects SET owner=? WHERE workspace=? AND owner=?', recipient, workspace, userId)
      }
      run('DELETE FROM team_sessions WHERE userId=? AND workspace=?', userId, workspace)
      run('DELETE FROM team_invitations WHERE workspace=? AND (inviter=? OR email=?)', workspace, userId, member.email)
      run('DELETE FROM members WHERE userId=? AND workspace=?', userId, workspace)
    })
    wake(listener => listener.workspace === workspace && listener.userId === userId)
    return true
  }
  function invitation(value) {
    const row = get(`SELECT i.id, i.workspace, i.email, i.role, w.name
      FROM team_invitations i JOIN workspaces w ON w.id=i.workspace
      JOIN members m ON m.userId=i.inviter AND m.workspace=i.workspace
      WHERE i.hash=? AND i.expires>? AND w.archived=0 AND
      (m.role='owner' OR (m.role='admin' AND i.role='member'))`,
    digest(text(value, 'the invitation code')), Date.now())
    if (!row) fail(410, 'This invitation expired or was cancelled. Ask for a new link.')
    return row
  }
  function join(userId, invite) {
    run('INSERT INTO members VALUES(?,?,?)', userId, invite.workspace, invite.role)
    run('DELETE FROM team_invitations WHERE id=?', invite.id)
    return invite.workspace
  }

  app.get('/teams/me', c => c.json(session(c, { allowArchived: true })))
  app.get('/teams/access', async c => {
    const me = session(c, { allowArchived: true })
    const { role, archived } = c.req.query()
    if ((role && role !== me.role) || (archived && archived !== String(me.archived))) changed(c)
    const hash = current(c)
    const { expires } = get('SELECT expires FROM team_sessions WHERE hash=?', hash)
    const { signal } = c.req.raw
    await new Promise(resolve => {
      const listener = { hash, workspace: me.workspace, userId: me.userId, finish }
      const timeout = setTimeout(finish, Math.min(20000, expires - Date.now()))
      timeout.unref()
      function finish() {
        clearTimeout(timeout)
        listeners.delete(listener)
        signal.removeEventListener('abort', finish)
        resolve()
      }
      listeners.add(listener)
      if (signal.aborted) finish()
      else signal.addEventListener('abort', finish, { once: true })
    })
    return c.body(null, 204)
  })
  app.use('/organization/*', async (c, next) => {
    await next()
    if (c.req.method === 'POST' && c.res.ok && /\/(archive|provider|disconnect)$/.test(c.req.path)) {
      const login = get('SELECT workspace FROM team_sessions WHERE hash=?', current(c))
      if (login) wake(listener => listener.workspace === login.workspace)
    }
  })
  app.get('/teams/setup', c => c.json({ first: empty() }))
  app.post('/teams/invitation', async c => {
    const { email, name, role } = invitation((await body(c)).invite)
    const existing = !!get("SELECT 1 FROM users WHERE email=? AND identity=''", email)
    return c.json({ email, name, role, existing })
  })
  app.post('/teams/register', async c => {
    const data = await body(c)
    const email = address(data.email)
    const name = text(data.name, 'your name')
    function check() {
      if (data.invite) {
        const invite = invitation(data.invite)
        if (invite.email !== email) fail(403, 'Use the email on the invitation.')
        if (get("SELECT 1 FROM users WHERE email=? AND identity=''", email))
          fail(409, 'Sign in with your existing account to join.')
        return invite
      }
      if (!empty()) fail(403, 'Ask the owner for an invitation to join.')
    }
    check()
    const hash = await Scrypt.kdf(password(data.password), { logN: 15, r: 8, p: 3 })
    // Recheck after the async password hash in case the invitation changed.
    const result = atomic(() => {
      const invite = check()
      const id = randomUUID()
      run('INSERT INTO users(id,name,email,password) VALUES(?,?,?,?)', id, name, email, hash)
      return issue(c, id, invite ? join(id, invite) : newSpace(id, data.workspace))
    })
    return c.json(result, 201)
  })
  app.post('/teams/login', async c => {
    const data = await body(c)
    const email = address(data.email)
    const pass = password(data.password)
    const now = Date.now()
    run('DELETE FROM team_attempts WHERE expires<=?', now)
    if (get('SELECT 1 FROM team_attempts WHERE email=? AND count>=8', email))
      fail(429, 'Too many sign-in attempts. Wait ten minutes and try again.')
    run(`INSERT INTO team_attempts VALUES(?,1,?)
      ON CONFLICT(email) DO UPDATE SET count=count+1`, email, now + 600000)
    const user = get("SELECT id,password FROM users WHERE email=? AND identity=''", email)
    if (!user?.password || !await Scrypt.verify(user.password, pass))
      fail(401, 'Check your email and password, then try again.')
    run('DELETE FROM team_attempts WHERE email=?', email)
    const membership = get(`SELECT m.workspace FROM members m JOIN workspaces w ON m.workspace=w.id
      WHERE userId=? ORDER BY archived, w.name LIMIT 1`, user.id)
    if (!membership && !data.invite) fail(403, 'Ask a workspace owner to invite you again.')
    if (data.invite) {
      const invite = invitation(data.invite)
      if (invite.email !== email) fail(403, 'Use the email on the invitation.')
      return c.json(atomic(() => issue(c, user.id, join(user.id, invite))))
    }
    return c.json(issue(c, user.id, membership.workspace))
  })
  app.post('/teams/logout', async c => {
    await body(c)
    if (c.req.header('x-workspace-id') || c.req.header('x-workspace-user')) session(c, { allowArchived: true })
    const hash = current(c)
    run('DELETE FROM team_sessions WHERE hash=?', hash)
    deleteCookie(c, cookie, cookieOptions(c))
    wake(listener => listener.hash === hash)
    return c.json({ signedOut: true })
  })
  app.get('/teams/list', c => {
    const { userId } = session(c, { allowArchived: true })
    const workspaces = db.prepare(`SELECT w.id,w.name,m.role,w.archived FROM members m
      JOIN workspaces w ON m.workspace=w.id WHERE userId=? ORDER BY w.archived,w.name`).all(userId)
    return c.json({ workspaces })
  })
  app.post('/teams/create', async c => {
    const { name } = await body(c)
    const { userId, sso } = session(c, { allowArchived: true })
    if (sso) forbidden()
    return c.json(atomic(() => issue(c, userId, newSpace(userId, name))), 201)
  })
  app.post('/teams/switch', async c => {
    const workspace = text((await body(c)).workspace, 'the workspace')
    const { userId } = session(c, { allowArchived: true })
    if (!get('SELECT 1 FROM members WHERE userId=? AND workspace=?', userId, workspace)) forbidden()
    return c.json(issue(c, userId, workspace))
  })
  app.get('/teams/members', c => {
    const { workspace, role } = session(c)
    const members = db.prepare(`SELECT m.userId,u.name,u.email,m.role,u.identity <> '' AS sso
      FROM members m JOIN users u ON m.userId=u.id WHERE m.workspace=?
      ORDER BY m.role='owner' DESC, m.role='admin' DESC, u.name`).all(workspace)
    if (access.can(role).deleteAny('member').granted && hasProjects()) {
      const counts = db.prepare('SELECT owner,COUNT(*) AS count FROM projects WHERE workspace=? GROUP BY owner').all(workspace)
      const byOwner = new Map(counts.map(row => [row.owner, row.count]))
      for (const person of members) person.projects = byOwner.get(person.userId) || 0
    }
    const invitations = access.can(role).createAny('invitation').granted
      ? db.prepare('SELECT id,email,role,expires FROM team_invitations WHERE workspace=? AND expires>? ORDER BY expires')
        .all(workspace, Date.now()) : []
    return c.json({ members, invitations })
  })
  app.post('/teams/invite', async c => {
    const data = await body(c)
    const email = address(data.email)
    const me = session(c)
    if (!access.can(me.role).createAny('invitation').granted) forbidden()
    if (!['member', 'admin'].includes(data.role)) fail(400, 'Choose Member or Admin.')
    const existing = get('SELECT role FROM team_invitations WHERE workspace=? AND email=?', me.workspace, email)
    if ((data.role === 'admin' || existing?.role === 'admin') && !access.can(me.role).createAny('admin').granted)
      forbidden()
    if (get(`SELECT 1 FROM users u JOIN members m ON u.id=m.userId WHERE u.email=? AND m.workspace=?`,
      email, me.workspace)) fail(409, 'This person already belongs to your workspace.')
    const value = token()
    run(`INSERT OR REPLACE INTO team_invitations(id,hash,email,workspace,inviter,role,expires)
      VALUES(?,?,?,?,?,?,?)`, randomUUID(), digest(value), email, me.workspace, me.userId, data.role, Date.now() + 7 * 86400000)
    return c.json({ invite: value }, 201)
  })
  app.post('/teams/cancel', async c => {
    const id = text((await body(c)).id, 'an invitation')
    const me = session(c)
    const invite = get('SELECT role FROM team_invitations WHERE id=? AND workspace=?', id, me.workspace)
    if (!invite || !access.can(me.role).deleteAny(invite.role).granted) forbidden()
    run('DELETE FROM team_invitations WHERE id=?', id)
    return c.json({ cancelled: true })
  })
  app.post('/teams/accept', async c => {
    const data = await body(c)
    const me = session(c, { allowArchived: true })
    const invite = invitation(data.invite)
    if (me.sso || invite.email !== me.email) fail(403, 'Sign in with the invited email address.')
    return c.json(atomic(() => issue(c, me.userId, join(me.userId, invite))))
  })
  app.post('/teams/member', async c => {
    const data = await body(c)
    const userId = text(data.userId, 'a team member')
    const me = session(c)
    const target = get(`SELECT m.role, u.identity <> '' AS sso FROM members m JOIN users u ON m.userId=u.id
      WHERE m.userId=? AND m.workspace=?`, userId, me.workspace)
    if (!target || target.role === 'owner' || userId === me.userId) forbidden()
    const can = access.can(me.role)
    if (data.role === 'remove') {
      if (!can.deleteAny(target.role).granted) forbidden()
      revoke(userId, me.workspace, data.transferTo === undefined ? undefined : text(data.transferTo, 'a project recipient'))
    } else {
      if (!can.updateAny('member').granted) forbidden()
      if (!['owner', 'admin', 'member'].includes(data.role)) fail(400, 'Choose a valid team role.')
      atomic(() => {
        if (data.role === 'owner') {
          if (target.sso) fail(400, 'Choose a permanent account that can restore an archived workspace.')
          if (data.confirm !== true) fail(400, 'Confirm transfer of ownership.')
          run("UPDATE members SET role='admin' WHERE workspace=? AND userId=?", me.workspace, me.userId)
          run("DELETE FROM team_invitations WHERE inviter=? AND workspace=? AND role='admin'", me.userId, me.workspace)
        }
        run('UPDATE members SET role=? WHERE workspace=? AND userId=?', data.role, me.workspace, userId)
        if (data.role === 'member')
          run('DELETE FROM team_invitations WHERE inviter=? AND workspace=?', userId, me.workspace)
      })
      wake(listener => listener.workspace === me.workspace &&
        (listener.userId === userId || (data.role === 'owner' && listener.userId === me.userId)))
    }
    return c.json({ updated: true })
  })
  return { session, signIn, revoke, provision, member }
}
