// Active screens recheck on every notification. The server always checks
// authorization again on each project, style and workspace request.
export function watchTeamAccess(me, signal, onChange) {
  if (!me?.workspace || !me.userId || signal.aborted) return
  const headers = { 'X-Workspace-Id': me.workspace, 'X-Workspace-User': me.userId }
  const query = new URLSearchParams({ archived: String(!!me.archived) })
  if (me.role) query.set('role', me.role)
  const path = '/api/teams/access?' + query
  let retry
  signal.addEventListener('abort', () => clearTimeout(retry), { once: true })
  async function watch() {
    while (!signal.aborted) {
      let response
      try {
        response = await fetch(path, {
          headers, credentials: 'same-origin', redirect: 'error', cache: 'no-store',
          signal: AbortSignal.any([signal, AbortSignal.timeout(30000)]),
        })
      } catch {
        // Reconnect after a transient network outage.
      }
      if (signal.aborted) return
      if (response?.status === 204) continue
      if ([401, 403, 409].includes(response?.status)) {
        try {
          const key = 'openkrea-team-project'
          const project = JSON.parse(sessionStorage.getItem(key))
          if (project?.workspace === me.workspace && project.userId === me.userId) sessionStorage.removeItem(key)
        } catch {
          // A disabled storage area must not prevent the screen from closing.
        }
        onChange()
        return
      }
      retry = setTimeout(watch, 3000)
      return
    }
  }
  void watch()
}
