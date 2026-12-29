import { Webhook } from 'standardwebhooks'
import { id } from './api-schema.mjs'
import { fail } from './api-models.mjs'

// Workspace operators register destinations on the server. HTTP clients may
// select only a short name, so requests cannot redirect the signing service.
export function callbacks(db, verify, config = process.env.OPENKREA_CALLBACKS, send = fetch) {
  const destinations = new Map()
  for (const [name, settings] of Object.entries(JSON.parse(config || '{}'))) {
    const url = new URL(settings.url)
    if (!id.safeParse(name).success || !settings.workspace || url.protocol !== 'https:' ||
        url.username || url.password || !settings.secret || Buffer.from(settings.secret.replace(/^whsec_/, ''), 'base64').length < 32)
      throw Error('Configure a named HTTPS callback, workspace and 32-byte signing secret.')
    destinations.set(name, { workspace: settings.workspace, url, signer: new Webhook(settings.secret) })
  }
  const names = me => [...destinations.keys()].filter(name => destinations.get(name).workspace === me.workspace)
  const state = db.prepare('UPDATE api_jobs SET delivery=? WHERE id=?')
  db.exec("UPDATE api_jobs SET delivery='failed' WHERE delivery IN ('sending','pending')")
  async function deliver(job, retry = false) {
    const endpoint = destinations.get(job.callback)
    const me = verify(job.key_id)
    if (!endpoint || endpoint.workspace !== me.workspace) fail(403, 'Callback unavailable.')
    const locked = db.prepare("UPDATE api_jobs SET delivery='sending' WHERE id=? AND delivery=?")
      .run(job.id, retry ? 'failed' : 'pending')
    if (!locked.changes) fail(409, 'Only failed notifications can be retried.')
    try {
      const timestamp = new Date()
      const body = JSON.stringify({
        type: 'job.finished', id: job.id, workspace: me.workspace, status: job.status,
      })
      const result = await send(endpoint.url, {
        method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: {
          'content-type': 'application/json', 'webhook-id': job.id,
          'webhook-timestamp': String(Math.floor(timestamp.getTime() / 1000)),
          'webhook-signature': endpoint.signer.sign(job.id, timestamp, body),
        },
      })
      await result.body?.cancel()
      if (!result.ok) throw Error('Callback rejected.')
      state.run('delivered', job.id)
    } catch {
      state.run('failed', job.id)
    }
  }
  return { names, deliver }
}
