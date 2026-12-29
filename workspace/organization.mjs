import { createHash, randomBytes, timingSafeEqual, X509Certificate } from 'node:crypto'
import { resolveTxt } from 'node:dns/promises'
import { domainToASCII } from 'node:url'
import { SAML, InMemoryCacheProvider } from '@node-saml/node-saml'
import SCIMMY from 'scimmy'
import { getCookie, setCookie, deleteCookie } from 'hono/cookie'
import { HTTPException } from 'hono/http-exception'
import { workspaceModels } from './billing.mjs'

const fail = (status, message) => { throw new HTTPException(status, { message }) }
const token = () => randomBytes(32).toString('base64url')
const digest = value => createHash('sha256').update(value).digest()
const cookie = '__Host-openkrea-saml'
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'None', path: '/' }
const lifetime = 5 * 60 * 1000
function domainName(raw) {
  const domain = typeof raw === 'string' && /^[\p{L}\p{N}.-]+$/u.test(raw.trim()) && domainToASCII(raw.trim())
  if (!domain || domain.length > 240 || !domain.includes('.') || !/[a-z]$/.test(domain) ||
      !domain.split('.').every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)))
    fail(400, 'Enter a domain such as studio.example without a web address or path.')
  return domain
}
function identifier(address, domain) {
  const email = typeof address === 'string' && address.trim().toLowerCase()
  if (!email || email.length > 254 || !/^[^@\s]+@[^@\s]+$/.test(email) || email.split('@')[1] !== domain)
    throw new SCIMMY.Types.Error(400, 'invalidValue', 'Use an email at the verified domain.')
  return email
}
function addresses(origin, workspace) {
  const base = origin + '/api/organization'
  return { callbackUrl: base + '/saml/' + workspace, issuer: base + '/metadata/' + workspace, scim: base + '/scim/' + workspace }
}
function signedConfig(data) {
  let url
  try { url = new URL(data.entryPoint) } catch { fail(400, 'Enter the identity provider sign-in address.') }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash ||
      typeof data.idpIssuer !== 'string' || !data.idpIssuer.trim() || data.idpIssuer.length > 1024)
    fail(400, 'Enter an HTTPS sign-in address and your identity provider entity ID.')
  let cert
  try {
    if (typeof data.idpCert === 'string' && data.idpCert.length < 20000 &&
        !data.idpCert.includes('PRIVATE KEY')) cert = new X509Certificate(data.idpCert)
  } catch {}
  if (!cert || Date.parse(cert.validFrom) > Date.now() || Date.parse(cert.validTo) < Date.now())
    fail(400, 'Paste a current public signing certificate in PEM format.')
  return { entryPoint: url.href, idpIssuer: data.idpIssuer.trim(), idpCert: cert.toString() }
}

// SCIMMY's resource methods are global. Bind tenant data in the context of
// each individual request, never in a mutable global base path or closure.
const User = SCIMMY.Resources.User
const scimError = (status, type, message) => { throw new SCIMMY.Types.Error(status, type, message) }
function directory(ctx, id) {
  const { workspace, db, location } = ctx
  const rows = db.prepare(`SELECT u.id,u.name,u.email,x.externalId,m.role IS NOT NULL AS active
      FROM users u JOIN directory_users x ON u.id=x.userId
      LEFT JOIN members m ON m.userId=u.id AND m.workspace=u.identity
      WHERE u.identity=? AND (? IS NULL OR u.id=?) ORDER BY u.email`).all(workspace, id ?? null, id ?? null)
  if (id && !rows.length) scimError(404, null, 'No directory user with this ID.')
  return rows.map(user => ({
    id: user.id, userName: user.email, displayName: user.name, active: !!user.active,
    ...(user.externalId ? { externalId: user.externalId } : {}),
    emails: [{ primary: true, value: user.email, type: 'work' }],
    meta: { resourceType: 'User', location: location + '/Users/' + user.id },
  }))
}
User.egress((resource, ctx) => {
  const rows = directory(ctx, resource.id)
  return resource.filter ? resource.filter.match(rows) : rows
})
User.ingress(({ id }, data, ctx) => {
  const { workspace, domain, auth, db } = ctx
  const email = identifier(data.userName, domain)
  if (id && directory(ctx, id)[0].userName !== email)
    scimError(400, 'mutability', 'Deactivate this account before provisioning a different email.')
  if (!id && db.prepare('SELECT 1 FROM users u JOIN directory_users d ON d.userId=u.id WHERE identity=? AND email=?')
    .get(workspace, email)) scimError(409, 'uniqueness', 'This email is already provisioned.')
  const name = (data.displayName || data.name?.formatted ||
    [data.name?.givenName, data.name?.familyName].filter(Boolean).join(' ') || email.split('@')[0]).trim()
  if (!name || name.length > 80) scimError(400, 'invalidValue', 'Enter a name using up to 80 characters.')
  db.exec('SAVEPOINT scim_change')
  try {
    const userId = auth.provision(workspace, email, name)
    db.prepare('INSERT OR REPLACE INTO directory_users VALUES(?,?)').run(userId, data.externalId || null)
    if (data.active === false) auth.revoke(userId, workspace)
    db.exec('RELEASE scim_change')
    return directory(ctx, userId)[0]
  } catch (error) {
    db.exec('ROLLBACK TO scim_change; RELEASE scim_change')
    throw error
  }
})
User.degress(({ id }, ctx) => {
  directory(ctx, id)
  ctx.auth.revoke(id, ctx.workspace)
  ctx.db.prepare('DELETE FROM directory_users WHERE userId=?').run(id)
})

export function installOrganization(app, db, auth) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS organization_settings (
      workspace TEXT PRIMARY KEY REFERENCES workspaces(id), domain TEXT NOT NULL,
      challenge TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0,
      saml TEXT, scimHash BLOB
    );
    CREATE UNIQUE INDEX IF NOT EXISTS verified_domain ON organization_settings(domain) WHERE verified=1;
    CREATE TABLE IF NOT EXISTS directory_users (userId TEXT PRIMARY KEY REFERENCES users(id), externalId TEXT);
  `)
  const origin = new URL(auth.origin).origin
  const secure = origin.startsWith('https://')
  const caches = new Map()
  const get = (sql, ...args) => db.prepare(sql).get(...args)
  const run = (sql, ...args) => db.prepare(sql).run(...args)
  const settings = workspace => get('SELECT * FROM organization_settings WHERE workspace=?', workspace)
  const active = workspace => get(`SELECT s.* FROM organization_settings s JOIN workspaces w ON s.workspace=w.id
    WHERE s.workspace=? AND s.verified=1 AND w.archived=0`, workspace)
  const owner = (c, allowArchived = false) => {
    const me = auth.session(c, { allowArchived })
    if (me.role !== 'owner') fail(403, 'Ask the owner to manage this workspace.')
    return me.workspace
  }
  function verified(c) {
    const row = active(owner(c))
    if (!row) fail(409, 'Verify your email domain first.')
    if (!secure) fail(409, 'Use an HTTPS workspace address for company sign-in.')
    return row
  }
  function invalidate(workspace) {
    caches.delete(workspace)
    run('DELETE FROM team_sessions WHERE workspace=? AND userId IN (SELECT id FROM users WHERE identity=?)', workspace, workspace)
  }
  function saml(row, requestId) {
    if (!row?.saml || !secure) fail(404, 'Check the domain and ask the owner to enable sign-in.')
    const { issuer, callbackUrl } = addresses(origin, row.workspace)
    const config = signedConfig(JSON.parse(row.saml))
    if (!caches.has(row.workspace)) caches.set(row.workspace,
      new InMemoryCacheProvider({ keyExpirationPeriodMs: lifetime }))
    return new SAML({
      ...config, issuer, callbackUrl, audience: issuer, cacheProvider: caches.get(row.workspace),
      ...(requestId ? { generateUniqueId: () => requestId } : {}),
      validateInResponseTo: 'always', requestIdExpirationPeriodMs: lifetime, maxAssertionAgeMs: lifetime,
      wantAssertionsSigned: true, wantAuthnResponseSigned: true, rejectReplayedAssertions: true,
      disableRequestedAuthnContext: true, identifierFormat: 'urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress',
    })
  }
  app.get('/organization', c => {
    const me = auth.session(c, { allowArchived: true })
    const workspace = me.workspace
    if (me.archived) return c.json({ archived: true })
    const row = settings(workspace)
    const blocked = new Set(db.prepare('SELECT model FROM blocked_models WHERE workspace=?').all(workspace).map(r => r.model))
    return c.json({
      archived: false, secure, usage: auth.billing.summary(me),
      models: [...workspaceModels].map(([id, name]) => ({ id, name, enabled: !blocked.has(id) })),
      domain: row?.domain, verified: !!row?.verified, signIn: !!row?.saml, provisioning: !!row?.scimHash,
      ...(me.role === 'owner' ? {
        ...addresses(origin, workspace), challenge: row?.challenge,
        provider: row?.saml ? JSON.parse(row.saml) : undefined,
      } : {}),
    })
  })
  app.post('/organization/archive', async c => {
    const { archived } = await c.req.json()
    const workspace = owner(c, true)
    if (typeof archived !== 'boolean') fail(400, 'Choose archive or restore.')
    run('UPDATE workspaces SET archived=? WHERE id=?', Number(archived), workspace)
    if (archived) invalidate(workspace)
    return c.json({ archived })
  })
  app.post('/organization/model', async c => {
    const { model, enabled } = await c.req.json()
    const me = auth.session(c)
    if (me.role === 'member') fail(403, 'Ask an administrator to change model access.')
    if (!workspaceModels.has(model) || typeof enabled !== 'boolean') fail(400, 'Choose a workspace tool.')
    if (enabled) run('DELETE FROM blocked_models WHERE workspace=? AND model=?', me.workspace, model)
    else run('INSERT OR IGNORE INTO blocked_models VALUES(?,?)', me.workspace, model)
    return c.json({ model, enabled })
  })
  app.post('/organization/domain', async c => {
    const domain = domainName((await c.req.json()).domain)
    const workspace = owner(c)
    if (settings(workspace)?.verified) fail(409, 'Disconnect your current domain first.')
    const challenge = 'openkrea=' + token()
    run('INSERT OR REPLACE INTO organization_settings(workspace,domain,challenge) VALUES(?,?,?)', workspace, domain, challenge)
    return c.json({ domain, challenge })
  })
  app.post('/organization/verify', async c => {
    const workspace = owner(c)
    const row = settings(workspace)
    if (!row) fail(409, 'Enter your domain first.')
    const records = await (auth.resolveTxt || resolveTxt)('_openkrea.' + row.domain).catch(() => [])
    if (!records.some(parts => parts.join('') === row.challenge))
      fail(409, 'Record not found. Check the TXT name and value, wait for DNS to update, then try again.')
    if (workspace !== owner(c) || settings(workspace)?.challenge !== row.challenge)
      fail(409, 'The verification request changed. Try again.')
    if (get('SELECT 1 FROM organization_settings WHERE domain=? AND verified=1 AND workspace<>?', row.domain, workspace))
      fail(409, 'Another workspace has verified this domain.')
    run('UPDATE organization_settings SET verified=1 WHERE workspace=?', workspace)
    return c.json({ verified: true })
  })
  app.post('/organization/disconnect', async c => {
    const { domain } = await c.req.json()
    const workspace = owner(c)
    if (settings(workspace)?.domain !== domain) fail(409, 'Check the domain before disconnecting.')
    invalidate(workspace)
    for (const user of db.prepare('SELECT id FROM users WHERE identity=?').all(workspace)) {
      auth.revoke(user.id, workspace)
      run('DELETE FROM directory_users WHERE userId=?', user.id)
    }
    run('DELETE FROM organization_settings WHERE workspace=?', workspace)
    return c.json({ disconnected: true })
  })
  app.post('/organization/provider', async c => {
    const data = await c.req.json()
    const { workspace } = verified(c)
    const config = data.enabled === false ? null : JSON.stringify(signedConfig(data))
    run('UPDATE organization_settings SET saml=? WHERE workspace=?', config, workspace)
    invalidate(workspace)
    return c.json({ signIn: !!config })
  })
  app.get('/organization/metadata/:workspace', c => {
    const provider = saml(active(c.req.param('workspace')))
    return c.body(provider.generateServiceProviderMetadata(null), 200, { 'Content-Type': 'application/samlmetadata+xml' })
  })
  app.get('/organization/sso', async c => {
    const domain = domainName(c.req.query('domain'))
    const row = get('SELECT workspace FROM organization_settings WHERE verified=1 AND domain=?', domain)
    if (!row) fail(404, 'Ask the owner to verify this domain and enable company sign-in.')
    const requestId = '_' + token()
    const provider = saml(active(row.workspace), requestId)
    const redirect = await provider.getAuthorizeUrlAsync('', {})
    setCookie(c, cookie, requestId, { ...cookieOptions, maxAge: lifetime / 1000 })
    return c.req.query('format') === 'json' ? c.json({ redirect }) : c.redirect(redirect)
  })
  app.post('/organization/saml/:workspace', async c => {
    const { workspace } = c.req.param()
    const row = active(workspace)
    const provider = saml(row)
    const expected = getCookie(c, cookie)
    if (!expected || !c.req.header('content-type')?.startsWith('application/x-www-form-urlencoded'))
      fail(403, 'Start company sign-in from this browser.')
    const response = (await c.req.parseBody()).SAMLResponse
    if (typeof response !== 'string' || response.length > 512000) fail(400, 'Check your sign-in response.')
    const { profile } = await provider.validatePostResponseAsync({ SAMLResponse: response })
      .catch(() => fail(403, 'Could not verify sign-in. Start again from Teams.'))
    const recipient = addresses(origin, workspace).callbackUrl
    const confirmations = profile?.getAssertion?.()?.Assertion?.Subject?.[0]?.SubjectConfirmation ?? []
    const accepted = confirmations.some(entry => {
      const attrs = entry.SubjectConfirmationData?.[0]?.$
      return entry.$?.Method === 'urn:oasis:names:tc:SAML:2.0:cm:bearer' &&
        attrs?.Recipient === recipient && attrs?.InResponseTo === expected &&
        Date.parse(attrs.NotOnOrAfter) > Date.now()
    })
    if (!accepted || profile?.inResponseTo !== expected || active(workspace)?.saml !== row.saml)
      fail(403, 'Sign-in did not match this workspace. Start again from Teams.')
    let email
    try { email = identifier(profile.nameID, row.domain) } catch { fail(403, 'Use an account at your verified domain.') }
    deleteCookie(c, cookie, cookieOptions)
    auth.signIn(c, email, workspace)
    return c.redirect(origin + '/#workspace?tab=teams', 303)
  })
  app.post('/organization/token', async c => {
    const { enabled } = await c.req.json()
    if (typeof enabled !== 'boolean') fail(400, 'Choose whether to enable provisioning.')
    const { workspace } = verified(c)
    const value = enabled ? token() : null
    run('UPDATE organization_settings SET scimHash=? WHERE workspace=?', value ? digest(value) : null, workspace)
    return c.json({ token: value })
  })
  const base = '/organization/scim/:workspace'
  const scim = async c => {
    const { workspace, id } = c.req.param()
    const match = c.req.header('authorization')?.match(/^Bearer ([A-Za-z0-9_-]+)$/i)
    const credentials = match && digest(match[1])
    const path = c.req.path
    const method = c.req.method
    const reply = (data, code = 200) => c.json(data, code, { 'Content-Type': 'application/scim+json', 'Cache-Control': 'no-store' })
    try {
      const data = ['PUT','POST','PATCH'].includes(method) ? await c.req.json().catch(() => null) : undefined
      const row = active(workspace)
      if (!secure || !row?.scimHash || !credentials || !timingSafeEqual(credentials, row.scimHash))
        scimError(401, null, 'Check the provisioning token.')
      if (id && !/^[\w-]{1,80}$/.test(id)) scimError(404, null, 'Invalid user ID.')
      if (path.endsWith('/ServiceProviderConfig')) return reply({
        schemas: ['urn:ietf:params:scim:schemas:core:2.0:ServiceProviderConfig'],
        patch: { supported: true }, bulk: { supported: false, maxOperations: 0, maxPayloadSize: 0 },
        changePassword: { supported: false }, sort: { supported: true }, etag: { supported: false },
        filter: { supported: true, maxResults: 200 },
        authenticationSchemes: [{ name: 'Bearer token', type: 'oauthbearertoken', description: 'Workspace provisioning token' }],
      })
      if (path.endsWith('/ResourceTypes')) return reply(new SCIMMY.Messages.ListResponse([User.describe()]))
      if (path.endsWith('/Schemas')) return reply(new SCIMMY.Messages.ListResponse([User.schema.definition.describe()]))
      const location = addresses(origin, workspace).scim
      const ctx = { workspace, domain: row.domain, auth, db, location }
      const query = c.req.query()
      const resource = new User(id, { ...query, startIndex: Number(query.startIndex) || 1,
        count: Math.min(200, Number(query.count ?? 20)) })
      if (method === 'GET') return reply(await resource.read(ctx))
      if (method === 'DELETE') { await resource.dispose(ctx); return c.body(null, 204) }
      const result = method === 'PATCH' ? await resource.patch(data, ctx) : await resource.write(data, ctx)
      if (!result) return c.body(null, 204)
      c.header('Location', location + '/Users/' + result.id)
      return reply(result, method === 'POST' ? 201 : 200)
    } catch (error) {
      const known = error instanceof SCIMMY.Types.Error
      const body = new SCIMMY.Messages.ErrorResponse(known ? error : { status: 400, detail: 'Check the provisioning request.' })
      return reply(body, Number(body.status))
    }
  }
  for (const name of ['ServiceProviderConfig', 'ResourceTypes', 'Schemas']) app.get(base + '/' + name, scim)
  app.on(['GET','POST'], base + '/Users', scim)
  app.on(['GET','PUT','PATCH','DELETE'], base + '/Users/:id', scim)
}
