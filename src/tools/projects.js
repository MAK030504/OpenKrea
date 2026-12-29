import { readProject } from './graph-history-file.js'
import './projects.css'

const date = ms => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
export function element(parent, tag, text = '', className = '') {
  const el = document.createElement(tag)
  el.textContent = text
  el.className = className
  parent.append(el)
  return el
}
export function action(parent, label, run, notice, primary = false) {
  const button = element(parent, 'button', label, primary ? 'primary' : '')
  button.type = 'button'
  button.onclick = async () => {
    button.disabled = true
    notice.textContent = ''
    try {
      await run()
    } catch (error) {
      if (error.name !== 'AbortError') notice.textContent = error.message
    } finally {
      button.disabled = false
    }
  }
  return button
}

export function shareOptions(parent, project = {}) {
  const notes = element(element(parent, 'label', 'Project brief'), 'textarea')
  notes.value = project.notes || ''
  notes.placeholder = 'For example, keep the label in focus and use a warm background.'
  notes.maxLength = 1600
  const label = element(parent, 'label', '', 'projectEdits')
  const edits = element(label, 'input')
  edits.type = 'checkbox'
  edits.checked = !!project.allowEdits
  label.append('Allow everyone in this workspace to save new versions')
  return () => ({ allowEdits: edits.checked, notes: notes.value.trim() })
}

export function projectLink(id) {
  return '#workspace?tab=projects&project=' + encodeURIComponent(id)
}

export function projectReference(project, me, revision = project.revision) {
  return { sharedId: project.id, sharedRevision: revision, sharedWorkspace: me.workspace, sharedUser: me.userId }
}

export async function projectDocument({ api, signal, me }, project, revision) {
  const { archive } = await api('/projects/' + project.id + '/file/' + revision)
  const binary = atob(archive)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  const saved = await readProject(new Blob([bytes]), signal)
  signal.throwIfAborted()
  return { ...saved, ...projectReference(project, me, revision) }
}

// A comment always points to its original version, even when later edits
// have deleted that node or reused its number for another step.
export function discussion({ api, signal }, root, project, open, selected) {
  const { id, revision, nodes } = project
  const section = element(root, 'section', '', 'projectChat')
  element(section, 'h3', 'Discussion')
  const search = element(section, 'input')
  search.type = 'search'
  search.placeholder = 'Search messages, people or steps'
  search.setAttribute('aria-label', search.placeholder)
  const list = element(section, 'div', '', 'projectMessages')
  const notice = element(section, 'p')
  notice.setAttribute('role', 'status')
  const card = element(element(section, 'label', 'Comment on version ' + revision), 'select')
  card.add(new Option('Whole workflow', ''))
  for (const n of nodes) card.add(new Option('#' + n.id + ' · ' + n.label, n.id))
  if (nodes.some(n => n.id === selected)) card.value = String(selected)
  const field = element(section, 'textarea')
  field.setAttribute('aria-label', 'New comment')
  field.placeholder = 'Leave a note for the team'
  field.maxLength = 1600
  let latest = -1, messages = [], reading = 0
  const render = () => {
    const q = search.value.trim().toLowerCase()
    list.replaceChildren()
    for (const msg of messages) {
      const target = msg.node ? '#' + msg.node + ' · ' + msg.label : 'Workflow'
      if (![msg.name, msg.text, target].some(s => s.toLowerCase().includes(q))) continue
      const item = element(list, 'article')
      element(item, 'strong', msg.name)
      element(item, 'small', date(msg.at))
      element(item, 'p', msg.text)
      action(item, target + ' · v' + msg.revision, () => open(msg.revision, msg.node), notice)
    }
    if (!list.children.length) element(list, 'p', q ? 'No matching comments.' : 'Start the conversation.')
  }
  search.oninput = render
  const refresh = async () => {
    const token = ++reading
    const result = await api('/projects/' + id + '/messages?since=' + latest)
    if (signal.aborted || token !== reading) return
    if (result.messages && result.version !== latest) {
      latest = result.version
      messages = result.messages.reverse()
      render()
    }
    if (result.revision > revision)
      notice.textContent = 'Version ' + result.revision + ' is available. Reopen the project to see the changes.'
  }
  const send = action(section, 'Post comment', async () => {
    const text = field.value.trim()
    if (!text) throw Error('Write a comment before posting.')
    await api('/projects/message', { id, revision, text, node: Number(card.value) || undefined })
    if (field.value.trim() === text) field.value = ''
    search.value = ''
    render()
    await refresh()
  }, notice)
  field.onkeydown = event => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) send.click()
  }
  let timer
  async function poll() {
    try {
      if (!document.hidden) await refresh()
    } catch (error) {
      if (!signal.aborted) notice.textContent = error.message
    } finally {
      if (!signal.aborted) timer = setTimeout(poll, 6000)
    }
  }
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true })
  void poll()
}

export async function projects(ctx) {
  const { api, me, params, root, signal, openTool, go, refresh } = ctx
  const panel = element(root, 'div', '', 'teamProjects')
  const id = params.get('project')
  if (!id) {
    element(panel, 'h2', 'Shared projects')
    element(panel, 'p', 'Review workflows together, discuss each step and open earlier versions.')
    const row = element(panel, 'div', '', 'projectButtons')
    element(row, 'a', 'Start a workflow', 'primary').href = '#graph'
    element(row, 'a', 'My graphs').href = '#nodes'
    const search = element(panel, 'input')
    search.type = 'search'
    search.placeholder = 'Search project names and briefs'
    search.setAttribute('aria-label', search.placeholder)
    const list = element(panel, 'div', '', 'projectList')
    const { projects } = await api('/projects')
    search.oninput = () => {
      const term = search.value.trim().toLowerCase()
      list.replaceChildren()
      for (const item of projects) {
        if (!(item.name + ' ' + item.notes).toLowerCase().includes(term)) continue
        const link = element(list, 'a')
        link.href = projectLink(item.id)
        element(link, 'strong', item.name)
        element(link, 'small', 'Version ' + item.revision + ' · ' + date(item.updated))
        if (item.notes) element(link, 'p', item.notes)
        element(link, 'small', item.owner === me.userId ? 'You own this project' :
          item.editable ? 'You can edit' : 'You can view and comment')
      }
      if (!list.children.length) element(list, 'p', term ? 'No matching projects.' :
        'Open a graph and choose Share with team to add your first project.')
    }
    search.oninput()
    return
  }
  element(panel, 'a', '← All shared projects').href = '#workspace?tab=projects'
  if (!/^[a-f0-9-]{36}$/i.test(id)) throw Error('Choose a shared project in this workspace.')
  const project = await api('/projects/' + id)
  const { name, versions, notes, revision } = project
  const open = async (version, focusNode) => {
    const doc = await projectDocument(ctx, project, version)
    if (!signal.aborted) openTool('graph', { ...doc, focusNode })
  }
  element(panel, 'h2', name)
  if (notes) element(panel, 'p', notes)
  element(panel, 'small', 'Version ' + revision + ' · ' +
    (project.editable ? 'You can save changes' : 'View and comment · Save edits in a new project'))
  const buttons = element(panel, 'div', '', 'projectButtons')
  const notice = element(panel, 'p')
  notice.setAttribute('role', 'status')
  action(buttons, 'Open workflow', () => open(revision), notice, true)
  action(buttons, 'Copy team link', async () => {
    await navigator.clipboard.writeText(new URL(projectLink(id), location.href).href)
    notice.textContent = 'Link copied. Only members of this workspace can open it.'
  }, notice)
  action(buttons, 'Plan with agent', async () => {
    const current = await api('/projects/' + id)
    sessionStorage.setItem('openkrea-team-project', JSON.stringify({
      id, name: current.name, notes: current.notes, revision: current.revision,
      workspace: me.workspace, userId: me.userId,
    }))
    go('agent?plan=1')
  }, notice)
  const history = element(panel, 'details')
  element(history, 'summary', 'Version history (' + versions.length + ')')
  for (const v of versions) {
    const row = element(history, 'div', '', 'projectButtons')
    action(row, 'Open v' + v.revision, () => open(v.revision), notice)
    element(row, 'span', v.author + ' · ' + date(v.saved))
  }
  if (project.manage) {
    const access = element(panel, 'details')
    element(access, 'summary', 'Edit access, brief and ownership')
    const options = shareOptions(access, project)
    action(access, 'Save access and brief', async () => {
      await api('/projects/access', { id, ...options() })
      refresh()
    }, notice)
    const { members } = await api('/teams/members')
    const people = members.filter(m => m.userId !== project.owner)
    if (people.length) {
      const recipient = element(element(access, 'label', 'Transfer ownership to'), 'select')
      for (const member of people) recipient.add(new Option(member.name + ' · ' + member.email, member.userId))
      action(access, 'Transfer project', async () => {
        const userId = recipient.value
        if (!confirm('Transfer this project and all versions to ' + recipient.selectedOptions[0].text + '?')) return
        await api('/projects/transfer', { id, userId })
        refresh()
      }, notice)
    }
  }
  if (!signal.aborted) discussion(ctx, panel, project, open)
}
