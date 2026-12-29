// Optional team host. It serves the built studio with a workspace API on one
// origin. The local pairing token and launcher settings never enter this site.
import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { HTTPException } from 'hono/http-exception'
import { secureHeaders } from 'hono/secure-headers'
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { installTeams } from './teams.mjs'
import { installOrganization } from './organization.mjs'
import { installStyles } from './styles.mjs'
import { installProjects } from './projects.mjs'
import { installBilling } from './billing.mjs'
import { installPublish } from './publish.mjs'
import { installDeveloper } from './developer.mjs'
import { installDevices } from './devices.mjs'

const site = fileURLToPath(new URL('../dist/', import.meta.url))
const home = fileURLToPath(new URL('./.local/', import.meta.url))

export function workspaceApp(db, origin, { directory = site } = {}) {
  const address = new URL(origin)
  if (address.origin !== origin || (address.protocol !== 'https:' &&
      !(address.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(address.hostname))))
    throw Error('Set OPENKREA_WORKSPACE_ORIGIN to a secure site origin or a local loopback origin.')
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL')
  const app = new Hono()
  const api = new Hono()
  const headers = secureHeaders({ xFrameOptions: 'DENY', strictTransportSecurity: false })
  const editorHeaders = secureHeaders({ xFrameOptions: 'SAMEORIGIN', strictTransportSecurity: false })
  const embedHeaders = secureHeaders({
    xFrameOptions: false, strictTransportSecurity: false, crossOriginResourcePolicy: false,
  })
  app.use('*', async (c, next) => {
    const host = c.req.header('host') || new URL(c.req.url).host
    if (host !== address.host) return c.json({ error: 'Use the configured workspace address.' }, 403)
    if (c.req.path === '/minipaint/index.html') return editorHeaders(c, next)
    const embed = c.req.path.startsWith('/api/publish/embed/')
    return (embed ? embedHeaders : headers)(c, next)
  })
  app.onError((error, c) => {
    if (error instanceof HTTPException)
      return c.json({ error: error.message || 'Check the request.' }, error.status)
    if (error instanceof SyntaxError) return c.json({ error: 'Send a valid document.' }, 400)
    return c.json({ error: 'The workspace could not complete this request. Try again.' }, 500)
  })
  api.use('*', async (c, next) => {
    c.header('Cache-Control', 'no-store')
    const source = c.req.header('origin')
    const path = c.req.path
    const assertion = c.req.method === 'POST' && /^\/api\/organization\/saml\/[\w-]+$/.test(path)
    const provision = path.startsWith('/api/organization/scim/')
    const device = c.req.method === 'POST' && (path === '/api/device/code' || path === '/api/device/token')
    if (!assertion && !provision && source && source !== origin)
      return c.json({ error: 'Open this action in your workspace.' }, 403)
    if (!assertion && !provision && !['GET','HEAD'].includes(c.req.method) &&
        c.req.header('content-type')?.split(';')[0] !== (device ? 'application/x-www-form-urlencoded' : 'application/json'))
      return c.json({ error: device ? 'invalid_request' : 'Send a JSON request.' }, 415)
    await next()
  })
  api.use('*', bodyLimit({ maxSize: 16 * 1024 * 1024, onError: c =>
    c.json({ error: 'Use a smaller file or a shorter clip. The request must be under 16 MiB.' }, 413) }))
  const auth = { ...installTeams(api, db, { origin }), origin }
  auth.billing = installBilling(api, db, auth)
  installOrganization(api, db, auth)
  const projectAuth = installDevices(api, db, auth)
  installProjects(api, db, projectAuth)
  installStyles(api, db, auth)
  installPublish(api, db, auth)
  installDeveloper(api, db, auth)
  app.route('/api', api)
  app.all('/api/*', c => c.json({ error: 'This workspace action is unavailable.' }, 404))
  app.use('*', serveStatic({ root: directory }))
  return app
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.OPENKREA_WORKSPACE_PORT || 8799)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Choose a valid workspace port.')
  const origin = process.env.OPENKREA_WORKSPACE_ORIGIN || 'http://127.0.0.1:' + port
  if (!existsSync(join(site, 'index.html'))) throw Error('Build the studio before opening a workspace.')
  process.umask(0o077)
  mkdirSync(home, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(join(home, 'workspace.sqlite'))
  const app = workspaceApp(db, origin)
  // Bootstrap on loopback before a reverse proxy can expose registration.
  if (new URL(origin).protocol === 'https:' && !db.prepare('SELECT 1 FROM users LIMIT 1').get())
    throw Error('Create the first owner on the local workspace before enabling a shared site.')
  const server = serve({ fetch: app.fetch, hostname: '127.0.0.1', port }, () =>
    console.log('Open ' + origin + '/#workspace to manage your team.'))
  const close = () => server.close(() => db.close())
  process.once('SIGINT', close)
  process.once('SIGTERM', close)
}
