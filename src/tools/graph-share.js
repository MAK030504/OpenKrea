import { workspaceApi, workspaceSession } from './workspace-api.js'
import { watchTeamAccess } from './teams-access.js'
import { archiveProject } from './graph-history-file.js'
import {
  action, discussion, element, projectActions, projectDocument, projectLink, projectReference,
  shareOptions, versionHistory,
} from './projects.js'

async function encodeProject(record) {
  const limit = 11 * 1024 ** 2
  const tooLarge = () => Error('Trim the project to 11 MB before sharing.')
  // Avoid packing a full local video into memory when the host would reject it.
  const mediaSize = record.entries.reduce((size, n) =>
    size + (n.video?.size || n.sound?.size || 0) + Math.floor((n.image?.length || 0) * 0.75), 0)
  if (mediaSize > limit) throw tooLarge()
  const file = await archiveProject(record)
  if (file.size > limit) throw tooLarge()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(Error('Could not read the project. Try saving a smaller copy.'))
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.readAsDataURL(file)
  })
}

const account = link => ({ workspace: link.sharedWorkspace, userId: link.sharedUser })

// A local copy keeps its version number for conflict detection. Only a graph
// opened from the team site depends on an active session while editing.
export function graphSharing({ screen, signal, toast, go, button, save, record, focus, selected, restore, revoke }) {
  let link = {}, live, panel
  const dialog = element(screen, 'dialog', '', 'projectShare')
  dialog.setAttribute('aria-label', 'Team project')
  const close = element(dialog, 'button', 'Close')
  close.onclick = () => dialog.close()
  const root = element(dialog, 'div', '', 'teamProjects')
  dialog.addEventListener('close', () => {
    if (dialog.open) return
    panel?.abort()
    root.inert = false
    root.replaceChildren()
  })
  dialog.addEventListener('cancel', e => { if (close.disabled) e.preventDefault() })

  function connect(reference, remote = false) {
    live?.abort()
    live = undefined
    link = reference
    button.textContent = link.sharedId ? 'Team · v' + link.sharedRevision : 'Share with team'
    save.textContent = link.sharedId ? 'Save local copy' : 'Save graph'
    if (!link.sharedId || !remote) return
    live = new AbortController()
    watchTeamAccess(account(link), AbortSignal.any([signal, live.signal]), revoke)
  }

  async function verify(record, stop) {
    // Recheck after decoding media, before showing a team graph. Its previous
    // screen and access watcher may have closed during the route change.
    await workspaceApi(account(record), stop)('/projects/' + encodeURIComponent(record.sharedId) +
      '?revision=' + record.sharedRevision)
  }

  function newTab(label, href) {
    const a = element(root, 'a', label)
    a.href = href
    a.target = '_blank'
    a.rel = 'noopener'
  }

  function setup(message) {
    root.replaceChildren()
    element(root, 'h2', 'Connect a workspace')
    element(root, 'p', message)
    element(root, 'p', 'After signing in, reopen sharing here. For a different site, download a project ZIP and open it there.')
    newTab('Open workspace setup in a new tab', '#workspace?tab=teams')
  }

  async function show() {
    panel?.abort()
    panel = new AbortController()
    const stop = AbortSignal.any([signal, panel.signal])
    root.inert = false
    root.replaceChildren()
    element(root, 'p', 'Opening your team workspace…')
    if (!dialog.open) dialog.showModal()
    dialog.scrollTop = 0
    try {
      const me = await workspaceSession(stop)
      if (stop.aborted) return
      const same = me && !me.archived && link.sharedWorkspace === me.workspace && link.sharedUser === me.userId
      if (live && !same) return revoke()
      if (!me || me.archived) return setup('Sign in to an active workspace to share a project.')
      const expired = () => {
        if (stop.aborted) return
        if (live) return revoke()
        panel.abort()
        setup('Your sign-in changed. Reopen sharing to continue.')
      }
      const api = workspaceApi(me, stop, expired)
      const ctx = { api, me, signal: stop, go }
      if (!live) watchTeamAccess(me, stop, expired)
      const { workspaces } = await api('/teams/list')
      const team = workspaces.find(w => w.id === me.workspace && !w.archived)
      if (!team) return expired()
      const project = link.sharedId && same
        ? await api('/projects/' + encodeURIComponent(link.sharedId) + '?revision=' + link.sharedRevision)
        : null
      stop.throwIfAborted()
      root.replaceChildren()
      element(root, 'h2', project?.name || 'Share with team')
      element(root, 'p', 'Everyone in ' + team.name + ' can open and copy shared versions, including prompts, notes, app defaults and source media. Generated results and personal settings stay here.')
      const notice = element(root, 'p')
      notice.setAttribute('role', 'status')
      const publish = async data => {
        if (close.disabled) return
        close.disabled = root.inert = true
        notice.textContent = 'Saving your workflow…'
        try {
          const archive = await encodeProject(record())
          stop.throwIfAborted()
          const result = await api('/projects/save', { ...data, archive })
          stop.throwIfAborted()
          connect(projectReference(result, me), !!live)
          toast('Shared version ' + result.revision + ' in ' + team.name + '.')
        } finally {
          close.disabled = root.inert = false
        }
        await show()
      }
      if (project) {
        const revision = link.sharedRevision
        if (project.notes) element(root, 'p', project.notes)
        const open = async (version, node) => {
          const step = project.nodes.find(n => n.id === node)
          if (version === revision && step && focus(step.id, step.label)) return dialog.close()
          if (!confirm('Open version ' + version + '? Unsaved edits in this graph will be lost.')) return
          root.inert = true
          try {
            const saved = await projectDocument(ctx, project, version)
            if (await restore({ ...saved, focusNode: node }, null, stop)) dialog.close()
          } finally {
            if (!stop.aborted) root.inert = false
          }
        }
        const summary = element(root, 'small')
        const change = element(root, 'div', '', 'projectButtons')
        const update = latest => {
          change.replaceChildren()
          const current = revision === latest
          summary.textContent = 'Viewing version ' + revision + ' · ' +
            (!current ? 'Version ' + latest + ' is newer. Open it or share your edits as a copy.' :
              project.editable ? 'You can edit this project.' : 'View and comment only. You can share a copy.')
          if (!current) action(change, 'Open latest version', () => open(latest), notice)
          else if (project.editable) action(change, 'Save new version', async () => {
            try {
              await publish({ id: project.id, revision })
            } catch (error) {
              if (!stop.aborted && [403, 409].includes(error.status)) {
                const fresh = await api('/projects/' + project.id)
                project.editable = fresh.editable
                update(fresh.revision)
              }
              throw error
            }
          }, notice, true)
        }
        update(project.revision)
        projectActions(ctx, element(root, 'div', '', 'projectButtons'), notice, project, true)
        versionHistory(root, project.versions, open, notice)
        newTab(project.manage ? 'Manage edit access and ownership in a new tab' : 'Open team project in a new tab',
          projectLink(project.id, me.workspace))
        discussion(ctx, root, { ...project, revision }, open, selected(project.nodes), update)
      } else if (link.sharedId) {
        element(root, 'p', 'This local copy came from a different account or workspace. Sharing creates a separate project here.')
      }
      const copy = project ? element(root, 'details') : root
      if (project) element(copy, 'summary', 'Share a separate copy')
      const options = shareOptions(copy)
      action(copy, project ? 'Share as new project' : 'Share project', () => publish(options()), notice, true)
    } catch (error) {
      if (!stop.aborted) setup(error.message)
    }
  }
  button.onclick = show
  connect({})
  return { connect, verify, reference: () => link }
}
