// OAuth HTTP handling by panva/oauth4webapi (MIT, see LICENSE-oauth4webapi.md).
import { customFetch, protectedResourceRequest, WWWAuthenticateChallengeError } from 'oauth4webapi'
import { randomUUID } from 'node:crypto'
import { connectors } from './catalog.mjs'

const expired = 'Access expired or was revoked. Connect again with a fresh token.'
const denied = 'Check the account, resource and requested permissions before reconnecting.'
const unavailable = 'The service did not return the expected preview. Check access and try again.'
const lifetime = 30 * 60_000

// Avoid logging or forwarding provider errors, private URLs, and unselected fields.
async function json(response) {
  const chunks = []
  let length = 0
  for await (const chunk of response.body) {
    length += chunk.byteLength
    if (length > 4 * 1024 * 1024) throw Error()
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

async function preview(send, spec, { token, resource }, signal) {
  const headers = { ...spec.headers }
  if (spec.body) headers['content-type'] = 'application/json'
  const response = await protectedResourceRequest(
    token, spec.body ? 'POST' : 'GET', new URL(spec.url(resource)), headers,
    spec.body ? JSON.stringify(spec.body) : null,
    {
      signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
      [customFetch]: (url, init) => {
        // Some personal tokens use a service-specific header instead of Bearer.
        if (spec.auth) {
          delete init.headers.authorization
          init.headers[spec.auth === 'raw' ? 'authorization' : spec.auth] = token
        }
        return send(url, init)
      },
    },
  )
  if (!response.ok) {
    await response.body?.cancel()
    throw Object.assign(Error(), { status: response.status })
  }
  const data = await json(response)
  if (['invalid_auth', 'token_revoked', 'token_expired'].includes(data?.error))
    throw Object.assign(Error(), { status: 401 })
  const rows = spec.preview(data)
  if (!Array.isArray(rows) || !rows.every((item) => typeof item === 'string')) throw Error()
  return rows.map((item) => item.replaceAll(token, '[private]').trim().slice(0, 1500))
    .filter(Boolean).slice(0, 12)
}

// Only offer provider revocation for grants that can be revoked with the token alone.
async function revoke(send, type, token) {
  const options = { signal: AbortSignal.timeout(12_000), [customFetch]: send }
  if (type === 'google') {
    const response = await send('https://oauth2.googleapis.com/revoke', {
      method: 'POST', redirect: 'manual', signal: options.signal, body: new URLSearchParams({ token }),
    })
    await response.body?.cancel()
    return response.status === 200
  }
  if (type === 'slack') {
    const response = await protectedResourceRequest(
      token, 'GET', new URL('https://slack.com/api/auth.revoke'), {}, null, options,
    )
    const result = await json(response)
    return response.ok && result.ok === true && result.revoked === true
  }
  if (type === 'dropbox') {
    const response = await protectedResourceRequest(
      token, 'POST', new URL('https://api.dropboxapi.com/2/auth/token/revoke'), {}, null, options,
    )
    await response.body?.cancel()
    return response.ok
  }
  return false
}

export function createConnections(send = fetch) {
  const grants = new Map()
  function invalidate(key) {
    const grant = grants.get(key)
    if (!grant) return
    clearTimeout(grant.timer)
    grants.delete(key)
    grant.pending?.abort()
  }
  return async function handle(input, signal) {
    signal?.throwIfAborted()
    const { tab, id, action } = input ?? {}
    if (typeof tab !== 'string' || !/^[a-f0-9-]{36}$/.test(tab)) throw Error('Open the local studio again.')
    const prefix = tab + '/'
    if (action === 'forget' || action === 'status') {
      const active = {}
      for (const [key, grant] of grants) {
        if (!key.startsWith(prefix)) continue
        if (action === 'forget' || Date.now() >= grant.until) invalidate(key)
        else if (grant.verified) active[key.slice(prefix.length)] = {
          permission: grant.permission, until: grant.until, resource: grant.resource,
        }
      }
      return { active }
    }
    if (typeof id !== 'string' || !Object.hasOwn(connectors, id)) throw Error('Unknown connection.')
    const spec = connectors[id]
    const key = prefix + id
    let grant = grants.get(key)
    if (grant && Date.now() >= grant.until) {
      invalidate(key)
      grant = null
    }
    if (action === 'connect') {
      if (grant) throw Error('Disconnect before switching accounts.')
      const { token, resource = '' } = input
      if (typeof token !== 'string' || !/^[!-~]{6,16384}$/.test(token))
        throw Error('Enter only the service access token.')
      const valid = spec.numeric ? /^\d{1,50}$/ : /^[a-zA-Z0-9_-]{1,250}$/
      if (spec.field && (typeof resource !== 'string' || !valid.test(resource)))
        throw Error('Check the ' + spec.field + '. Enter only the requested part.')
      if (grants.size >= 128) throw Error('Disconnect unused services first.')
      grant = { token, resource: spec.field ? resource : '', permission: 'ask', until: Date.now() + lifetime }
      grant.timer = setTimeout(() => invalidate(key), lifetime).unref()
      grants.set(key, grant)
    } else {
      if (!grant) throw Error(expired)
      if (action === 'disconnect') {
        invalidate(key)
        if (input.remote === true && spec.revoke)
          return { revoked: await revoke(send, spec.revoke, grant.token).catch(() => false) }
        return { disconnected: true }
      }
      if (!grant.verified) throw Error('Wait for the first preview.')
      if (action === 'permission') {
        if (!['ask', 'allow', 'block'].includes(input.permission)) throw Error('Unknown permission.')
        grant.pending?.abort()
        grant.ticket = null
        grant.permission = input.permission
        return { permission: grant.permission }
      }
      if (action !== 'read') throw Error('Unknown connection action.')
      if (grant.permission === 'block') throw Error('Access blocked. Change the permission to continue.')
      if (grant.pending) throw Error('Wait for the preview.')
      if (grant.permission === 'ask') {
        const ticket = grant.ticket
        grant.ticket = null
        if (!input.approval) {
          grant.ticket = { value: randomUUID(), until: Date.now() + 60_000 }
          return { confirm: grant.ticket.value }
        }
        if (!ticket || ticket.until <= Date.now() || ticket.value !== input.approval)
          throw Error('Review the request again.')
      }
    }
    const controller = grant.pending = new AbortController()
    const pending = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal
    try {
      const rows = await preview(send, spec, grant, pending)
      pending.throwIfAborted()
      grant.verified = true
      return { rows, permission: grant.permission, until: grant.until, resource: grant.resource }
    } catch (error) {
      if (pending.aborted) {
        if (!grant.verified && grants.get(key) === grant) invalidate(key)
        throw Error('The connection changed. Preview discarded.')
      }
      if (error instanceof WWWAuthenticateChallengeError)
        await error.response.body?.cancel().catch(() => {})
      const status = error instanceof WWWAuthenticateChallengeError ? error.response.status : error.status
      if (!grant.verified || status === 401) invalidate(key)
      if (status === 401) throw Error(expired)
      if (status === 403 || status === 404) throw Error(denied)
      if (status === 429) throw Error('The service is busy. Wait a minute before trying again.')
      throw Error(unavailable)
    } finally {
      grant.pending = null
    }
  }
}
