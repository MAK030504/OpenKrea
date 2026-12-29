import './workspace.css'
import { workspaceApi, workspaceSession } from './workspace-api.js'
import { watchTeamAccess } from './teams-access.js'

const screens = import.meta.glob('./{teams,projects,publish,styles,billing,organization,developer}.js')
const titles = {
  teams: 'Team', projects: 'Shared projects', publish: 'Share apps', styles: 'Style library',
  billing: 'Usage and costs', organization: 'Organization', developer: 'Developer tools',
}

export async function workspace(context) {
  const { screen, signal } = context
  screen.innerHTML = `<main class="workspaceHub">
    <header><div><h1>Workspace</h1><p>Invite your team, share workflow apps and manage access.</p></div>
      <span></span></header>
    <div class="workspaceTabs" role="navigation" aria-label="Workspace"></div>
    <div class="workspacePane" aria-live="polite">Opening your workspace…</div>
  </main>`
  const panel = screen.firstElementChild
  const tabs = panel.querySelector('.workspaceTabs')
  const account = panel.querySelector('header span')
  const pane = panel.querySelector('.workspacePane')
  let current
  let me
  function clearStaleProject(user) {
    try {
      let project
      try {
        project = JSON.parse(sessionStorage.getItem('openkrea-team-project') || 'null')
      } catch {
        // A corrupt entry cannot belong to the current session.
      }
      if (!user || user.archived || project?.workspace !== user.workspace || project?.userId !== user.userId)
        sessionStorage.removeItem('openkrea-team-project')
    } catch {
      context.toast('Browser storage is unavailable. Reopen shared work from your workspace.')
    }
  }
  async function refresh() {
    if (signal.aborted) return
    current?.abort()
    current = new AbortController()
    const child = AbortSignal.any([signal, current.signal])
    const params = new URLSearchParams(location.hash.split('?')[1])
    const root = document.createElement('div')
    root.textContent = 'Opening your workspace…'
    pane.replaceChildren(root)
    account.textContent = ''
    tabs.replaceChildren()
    try {
      const user = await workspaceSession(child)
      if (child.aborted) return
      if (!user || user.archived || user.workspace !== me?.workspace || user.userId !== me?.userId)
        clearStaleProject(user)
      me = user
    } catch {
      if (child.aborted) return
      if (me) clearStaleProject(null)
      me = null
      tabs.replaceChildren()
      account.textContent = ''
      root.innerHTML = `<section class="workspaceSetup"><h2>Open a team workspace</h2>
        <p>This copy of the studio works on its own. Open your team’s studio link to share work or ask the host to start the workspace.</p>
        <button class="primary">Try again</button>
        <details><summary>Advanced · Run a workspace on this computer</summary>
          <p>Use Node.js 22.16 or newer. From the project folder, install the modules and build once.</p>
          <pre>npm ci
npm ci --prefix runtime
npm ci --prefix workspace
npm run build</pre>
          <p>Start the workspace and open the link printed in the terminal. Make the first owner account on this computer.</p>
          <pre>npm --prefix workspace start</pre>
          <p>For a shared site, put an HTTPS proxy in front of the local workspace, preserve the public Host header, and set OPENKREA_WORKSPACE_ORIGIN to that origin before restarting. Browser files stay on their original site until you export and import them.</p>
        </details></section>`
      root.querySelector('button').onclick = refresh
      return
    }
    const api = workspaceApi(me, child, refresh)
    if (me) watchTeamAccess(me, child, refresh)
    account.textContent = me ? me.name + ' · ' + me.role : ''
    const allowed = Object.keys(titles).filter(key => screens['./' + key + '.js'] &&
      (key === 'teams' || (me && (!me.archived || key === 'organization'))))
    const requested = params.get('tab')
    const tab = !params.has('invite') && allowed.includes(requested) ? requested : 'teams'
    tabs.replaceChildren()
    for (const key of allowed) {
      const a = document.createElement('a')
      a.href = '#workspace?tab=' + key
      a.textContent = titles[key]
      if (key === tab) a.setAttribute('aria-current', 'page')
      tabs.append(a)
    }
    try {
      const module = await screens['./' + tab + '.js']()
      if (child.aborted) return
      root.replaceChildren()
      await module[tab]({ ...context, params, root, me, refresh, api, signal: child, workspaceTabs: allowed })
    } catch (error) {
      if (!child.aborted) {
        root.textContent = error.message + ' '
        const again = document.createElement('button')
        again.textContent = 'Try again'
        again.onclick = refresh
        root.append(again)
      }
    }
  }
  await refresh()
}
