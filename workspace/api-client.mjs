import { setTimeout as pause } from 'node:timers/promises'
import { id, quote, submission, upload } from './api-schema.mjs'

export function apiClient(env = process.env, send = fetch) {
  const { OPENKREA_URL: url, OPENKREA_KEY: token, OPENKREA_WORKSPACE: workspace } = env
  if (!url || !token || !workspace) throw Error('Set OPENKREA_URL, OPENKREA_WORKSPACE and OPENKREA_KEY from the workspace Developer tab.')
  const base = new URL(url)
  if (!(base.protocol === 'https:' || (base.protocol === 'http:' && ['127.0.0.1','localhost','[::1]'].includes(base.hostname)))
      || base.username || base.password || base.search || base.hash || base.pathname !== '/')
    throw Error('Use an HTTPS workspace origin or a local loopback address.')
  async function request(path, body, signal) {
    const response = await send(base.origin + '/api/developer/v1/' + path, {
      method: body ? 'POST' : 'GET', redirect: 'error', credentials: 'omit',
      headers: {
        Authorization: 'Bearer ' + token, 'X-OpenKrea-Workspace': workspace,
        ...(body && { 'Content-Type': 'application/json' }),
      },
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000),
      body: body ? JSON.stringify(body) : undefined,
    })
    const reply = await response.json().catch(() => { throw Error('Expected a workspace API response. Check OPENKREA_URL.') })
    if (!response.ok) throw Error(reply.error || 'Workspace request failed (' + response.status + ').')
    return reply
  }
  const status = (jobId, signal) => request('jobs/' + id.parse(jobId), null, signal)
  return {
    workspace: async () => {
      const result = await request('workspace')
      if (result.workspace !== workspace) throw Error('Workspace mismatch. Check your key and workspace ID.')
      return result
    },
    models: () => request('models'),
    quote: model => request('quote', quote.parse({ model })),
    apps: () => request('apps'),
    app: appId => request('apps/' + id.parse(appId)),
    styles: () => request('styles'),
    upload: file => request('assets', upload.parse(file)),
    assets: () => request('assets'),
    download: assetId => request('assets/' + id.parse(assetId)),
    remove: assetId => request('assets/' + id.parse(assetId) + '/remove', {}),
    run: job => request('jobs', submission.parse(job)),
    jobs: () => request('jobs'),
    status,
    cancel: jobId => request('jobs/' + id.parse(jobId) + '/cancel', {}),
    redeliver: jobId => request('jobs/' + id.parse(jobId) + '/redeliver', {}),
    report: () => request('report'),
    wait: async (jobId, signal = AbortSignal.timeout(1200000)) => {
      for (;;) {
        const job = await status(jobId, signal)
        if (!['queued','running'].includes(job.status)) return job
        await pause(1000, null, { signal })
      }
    },
  }
}
