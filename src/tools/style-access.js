// A local file or draft can remember a release, never grant access to it.
// Only /styles/select returns weights. Use the original workspace on every read.
function reference(workspace, { code, version, name }) {
  return { workspace, code, version, name }
}

async function request(path, signal, workspace, data, userId) {
  const headers = { Accept: 'application/json' }
  if (workspace) headers['X-Workspace-Id'] = workspace
  if (userId) headers['X-Workspace-User'] = userId
  if (data) headers['Content-Type'] = 'application/json'
  let response, value
  try {
    response = await fetch('/api/' + path, {
      signal, headers, cache: 'no-store', credentials: 'same-origin', redirect: 'error',
      method: data ? 'POST' : 'GET', body: data && JSON.stringify(data),
    })
    value = await response.json()
  } catch {
    signal?.throwIfAborted()
    throw Error('Could not reach the workspace. Open your team’s studio link and try again.')
  }
  if (response.status === 401) throw Error('Sign in to your workspace to use its styles.')
  if (response.status === 409) throw Error('Switch back to the workspace where you chose this style.')
  if (!response.ok) throw Error(value.error || 'Check your workspace and ask the creator for access.')
  return value
}

export async function listStyles(signal) {
  const { workspace } = await request('teams/me', signal)
  if (!workspace) throw Error('Sign in to your workspace to see its styles.')
  const { styles } = await request('styles/list', signal, workspace)
  return styles.map(item => reference(workspace, item))
}

export async function resolveStyle({ workspace, code, version }, signal, userId) {
  if (!workspace || !code || !version) throw Error('Choose the style again in your workspace.')
  const item = await request('styles/select', signal, workspace, { code }, userId)
  if (item.code !== code || item.version !== version || !item.weights)
    throw Error('This style version is unavailable. Choose another version in your workspace.')
  return { styleUser: userId, weights: item.weights, trigger: item.trigger, workspaceStyle: reference(workspace, item) }
}
