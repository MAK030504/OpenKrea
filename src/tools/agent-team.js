import { teamProject } from './agent-space.js'
import { workspaceApi, workspaceSession } from './workspace-api.js'
import { watchTeamAccess } from './teams-access.js'

const storageKey = 'openkrea-team-project'
const accessError = 'Team project detached. Open Shared projects to check your access and attach it again.'

// An attachment is a pointer to the team's brief, never permission to reuse a
// stored copy after signing out or switching accounts in another tab.
export function teamContext(signal, onDetach) {
  let current
  let watcher
  function detach() {
    watcher?.abort()
    current = undefined
    sessionStorage.removeItem(storageKey)
  }
  function revoked() {
    detach()
    onDetach(accessError)
  }
  async function read(project, abort) {
    const api = workspaceApi(project, abort)
    const fresh = await api('/projects/' + encodeURIComponent(project.id))
    if (fresh.id !== project.id || fresh.workspace !== project.workspace)
      throw Error(accessError)
    return { id: fresh.id, workspace: fresh.workspace, userId: project.userId,
      revision: fresh.revision, name: fresh.name, notes: fresh.notes }
  }
  async function select(project, abort) {
    const fresh = await read(project, abort)
    abort.throwIfAborted()
    sessionStorage.setItem(storageKey, JSON.stringify(fresh))
    watcher?.abort()
    current = fresh
    watcher = new AbortController()
    watchTeamAccess(fresh, AbortSignal.any([signal, watcher.signal]), revoked)
  }
  return {
    get project() { return current },
    detach, select,
    async restore() {
      const saved = teamProject()
      if (!saved) return
      // Older private snapshots have no server account or live team connection.
      if (!saved.userId && saved.revision == null) { current = saved; return }
      if (!saved.userId || !saved.workspace) return revoked()
      try { await select(saved, signal) }
      catch { if (!signal.aborted) revoked() }
    },
    async verify(abort) {
      const project = current
      if (!project?.userId) return project
      let fresh
      try { fresh = await read(project, abort) }
      catch (error) {
        abort.throwIfAborted()
        if (current === project && [401, 403, 404, 409].includes(error.status)) revoked()
        throw Error(current === project ? 'Could not check the team brief. Reconnect and try again.' : accessError)
      }
      abort.throwIfAborted()
      if (current !== project) throw Error(accessError)
      if (['name', 'notes', 'revision'].some(key => project[key] !== fresh[key])) {
        detach()
        const message = 'The team project changed. Attach it again in Projects to review the new brief.'
        onDetach(message)
        throw Error(message)
      }
      return project
    },
  }
}

export function teamPicker({ host, signal, team, card, element, button, choice, show, summary }) {
  const section = card(host)
  element(section, 'b', 'Team projects')
  element(section, 'small', 'Attach a shared brief for local drafts and plans in this tab. Your chat and results stay private.')
  const list = element(section, 'div')
  let picker
  button(section, 'Choose a team project', async () => {
    picker?.abort()
    list.replaceChildren()
    const me = await workspaceSession(signal)
    if (!me || me.archived) throw Error('Sign in to an active workspace using Shared projects.')
    picker = new AbortController()
    const access = AbortSignal.any([signal, picker.signal])
    const { projects } = await workspaceApi(me, access)('/projects')
    access.throwIfAborted()
    if (!projects.length) {
      element(list, 'p', 'Share a workflow from Nodes to give your team a project brief.')
      return
    }
    watchTeamAccess(me, access, () => {
      picker.abort()
      list.replaceChildren('Your workspace changed. Choose a team project again.')
    })
    const field = choice(list, 'Shared brief', projects.map(p => [p.id, p.name + ' · v' + p.revision]))
    const preview = element(list, 'p')
    field.onchange = () => { preview.textContent = projects.find(p => p.id === field.value).notes || 'No notes yet.' }
    field.onchange()
    button(list, 'Attach team brief', async () => {
      await team.select({ ...me, id: field.value }, access)
      picker.abort()
      summary()
      await show('Projects')
    }, true)
  })
  element(section, 'a', 'Shared projects').href = '#workspace?tab=projects'
}
