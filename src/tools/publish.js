import { get } from 'idb-keyval'
import { releaseKey, starterGraph, portableGraph } from './pipeline.js'
import { portableForm } from './app-schema.js'
import './publish.css'

const example = { name: 'Blue print', id: 'example-print', entries: starterGraph, version: 1 }
const accessNames = { private: 'Only me', workspace: 'Workspace members', link: 'Anyone with the link' }

export async function publish({ root, api, signal, db, openTool }) {
  const panel = document.createElement('section')
  panel.className = 'publishPanel'
  panel.innerHTML = `<h2>Share an app</h2>
    <p>Let people run a saved form without seeing your workflow.</p>
    <section class="publishBox">
      <label>App version<select aria-label="App to host"></select></label>
      <p>Hosting sends this version’s workflow and defaults to your workspace server. It starts private. Uploaded files stay on your device.</p>
      <div><button class="primary" data-host>Host privately</button><button data-open>Edit a copy</button><a href="#apps">Import an app</a></div>
      <small>Use text and picture effects. Model, video, audio and 3D jobs run in the studio.</small>
    </section>
    <p role="status" aria-live="polite"></p>
    <h3>Hosted versions</h3><div class="publishedList"></div>`
  root.replaceChildren(panel)
  const select = panel.querySelector('select')
  const status = panel.querySelector('[role=status]')
  const list = panel.querySelector('.publishedList')
  const rows = [...((await get(releaseKey, db)) || []), example]
  if (signal.aborted) return
  rows.forEach((row, index) => {
    const label = row.name + (row === example ? ' · Example' : ' · v' + row.version)
    select.add(new Option(label, index))
  })
  const chosen = () => rows[select.selectedIndex]
  const tokens = new Map()
  signal.addEventListener('abort', () => tokens.clear(), { once: true })

  function task(button, run) {
    button.onclick = async () => {
      if (panel.getAttribute('aria-busy') === 'true') return
      panel.setAttribute('aria-busy', 'true')
      button.disabled = true
      status.textContent = ''
      try {
        await run()
      } catch (error) {
        if (!signal.aborted) status.textContent = error.message
      } finally {
        panel.setAttribute('aria-busy', 'false')
        button.disabled = false
      }
    }
  }

  function showLinks(where, row, token) {
    const url = new URL('/api/publish/embed/' + encodeURIComponent(row.id), location.origin)
    if (token) url.hash = token
    const direct = document.createElement('a')
    direct.href = url.href
    direct.target = '_blank'
    direct.rel = 'noopener noreferrer'
    direct.textContent = 'Open form'
    where.append(direct)
    if (row.access === 'private') return
    const details = document.createElement('details')
    const summary = document.createElement('summary')
    summary.textContent = 'Link and embed'
    details.append(summary)
    const message = document.createElement('p')
    details.append(message)
    where.append(details)
    if (row.access === 'link' && !token) {
      message.textContent = 'Your link is active. To get a fresh copy, replace the link. This will stop the previous one from working.'
      return
    }
    details.open = !!token
    message.textContent = token
      ? 'Copy this link before leaving. Anyone who has it can run this version until you change access.'
      : 'Members must sign in and select this workspace first. For other websites, choose link access.'
    const embed = '<iframe src="' + url.href + '" title="OpenKrea form" width="100%" height="680" loading="lazy" referrerpolicy="no-referrer"></iframe>'
    for (const [label, value] of [['Copy link', url.href], ['Copy embed code', embed]]) {
      const line = document.createElement('div')
      const field = document.createElement('input')
      field.setAttribute('aria-label', label === 'Copy link' ? 'Form link' : 'Embed code')
      field.readOnly = true
      field.value = value
      const copy = document.createElement('button')
      copy.textContent = label
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(value)
          message.textContent = 'Copied.'
        } catch {
          field.select()
          message.textContent = 'Copy the selected text to your clipboard.'
        }
      }
      line.append(field, copy)
      details.append(line)
    }
  }

  async function show() {
    const { mine, shared } = await api('/publish')
    if (signal.aborted) return
    list.replaceChildren()
    for (const row of [...mine, ...shared]) {
      const article = document.createElement('article')
      article.className = 'publishBox'
      const title = document.createElement('h4')
      title.textContent = row.name + ' · v' + row.version
      article.append(title)
      list.append(article)
      if (!row.access) {
        showLinks(article, { ...row, access: 'workspace' })
        continue
      }
      const current = document.createElement('small')
      current.textContent = 'Current access · ' + accessNames[row.access]
      article.append(current)
      const access = document.createElement('select')
      access.setAttribute('aria-label', 'Who can run ' + title.textContent)
      for (const [value, label] of Object.entries(accessNames)) access.add(new Option(label, value))
      access.value = row.access
      const controls = document.createElement('div')
      const change = document.createElement('button')
      const remove = document.createElement('button')
      controls.append(access, change, remove)
      article.append(controls)
      const update = () => {
        change.disabled = row.access === access.value && row.access !== 'link'
        change.textContent =
          access.value === 'link'
            ? row.access === 'link' ? 'Replace link' : 'Create link'
            : 'Update access'
      }
      access.onchange = update
      update()
      task(change, async () => {
        if (row.access === 'link' && !confirm('Stop the old link and any embeds that use it?')) return
        const result = await api('/publish/access/' + row.id, { access: access.value })
        if (result.token) tokens.set(row.id, result.token)
        else tokens.delete(row.id)
        await show()
        status.textContent = 'Access updated to ' + accessNames[result.access] + '.'
      })
      remove.textContent = 'Stop hosting'
      task(remove, async () => {
        if (!confirm('Remove this version from the server? Your local copy will stay in Apps.')) return
        await api('/publish/remove/' + row.id, {})
        tokens.delete(row.id)
        await show()
        status.textContent = 'The hosted version and its links are gone.'
      })
      showLinks(article, row, row.access === 'link' && tokens.get(row.id))
    }
    if (!list.children.length) list.textContent = 'Choose a saved app or start with the Blue print example.'
  }

  panel.querySelector('[data-open]').onclick = () => {
    const { name, entries, form } = chosen()
    openTool('graph', { name: name + ' copy', entries, form })
  }
  task(panel.querySelector('[data-host]'), async () => {
    const row = chosen()
    const entries = portableGraph(row.entries)
    await api('/publish', {
      name: row.name, id: row.id, projectId: row.projectId, version: row.version,
      entries, form: portableForm(entries, row.form, { strict: true }),
    })
    await show()
    status.textContent = 'Hosted privately. Open the form to try it before sharing.'
  })
  await show()
}
