// Serve the production build and real runner on private ephemeral ports. A separate
// copy of the launcher may already be serving the user's regular browser session.
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { serve } from '../runtime/launch.mjs'
import { runner } from '../runtime/server.mjs'
import { comfyOrigin } from '../runtime/transport.mjs'

export async function launch() {
  const host = '127.0.0.1'
  const directory = fileURLToPath(new URL('../dist/', import.meta.url))
  const html = await readFile(directory + 'index.html', 'utf8')
  const token = randomBytes(32).toString('base64url')
  const servers = []
  async function listen(server) {
    servers.push(server)
    server.listen(0, host)
    await once(server, 'listening')
    return 'http://' + host + ':' + server.address().port
  }
  function stop() {
    for (const server of servers) {
      server.close()
      server.closeAllConnections()
    }
  }
  try {
    const origin = await listen(runner(token, { env: {} }))
    const url = await listen(serve({ directory, html, token, origin, comfyOrigin }))
    return { url: url + '/', stop }
  } catch (error) {
    stop()
    throw error
  }
}
