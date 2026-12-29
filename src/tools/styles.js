import { get } from 'idb-keyval'
import { resolveStyle } from './style-access.js'
import './styles.css'

const make = (tag, content, className) => {
  const node = document.createElement(tag)
  if (content) node.textContent = content
  if (className) node.className = className
  return node
}

export async function styles({ root, api, signal, me, go, db, openTool, params, refresh }) {
  const panel = make('div', '', 'styleShelf')
  root.append(panel)
  if (!me) {
    panel.innerHTML = '<p>Sign in to save and use styles in a workspace.</p><button>Sign in</button>'
    panel.querySelector('button').onclick = () => go('workspace?tab=teams')
    return
  }
  const requested = params?.get('code')
  const target = params?.get('workspace')
  if (requested && target && target !== me.workspace) {
    const { workspaces } = await api('/teams/list')
    if (signal.aborted) return
    const team = workspaces.find(row => row.id === target && !row.archived)
    const notice = make('p', team
      ? 'This style belongs to ' + team.name + '. Switch workspaces to open it.'
      : 'This workspace is unavailable. Ask the creator to check your membership and the link.')
    notice.setAttribute('role', 'status')
    panel.append(notice)
    if (team) {
      const change = make('button', 'Switch to ' + team.name, 'primary')
      change.onclick = async () => {
        if (change.disabled || signal.aborted) return
        change.disabled = true
        try {
          await api('/teams/switch', { workspace: target })
          if (!signal.aborted) await refresh()
        } catch (error) {
          notice.textContent = error.message
          change.disabled = false
        }
      }
      panel.append(change)
    }
    const back = make('button', 'Open my current library')
    back.onclick = () => go('workspace?tab=styles')
    panel.append(back)
    return
  }
  panel.inert = true
  panel.innerHTML = `
    <p>Save a trained FLUX image style, like a watercolor wash, and choose which versions your team can use.</p>
    <div class="styleTools">
      <button class="primary" data-add>Add a style</button>
      <button data-train>Train a style</button>
      <form class="styleLookup"><input aria-label="Style code" placeholder="Style code" required maxlength="12" minlength="12" spellcheck="false" autocomplete="off">
      <button>Find by code</button></form>
    </div>
    <small>Training or generating an image needs your own paid fal account. Opening a style starts a draft.</small>
    <p role="status" aria-live="polite"></p>
    <form class="styleSave" hidden>
      <h3></h3>
      <label>Training result<select name="job"></select></label>
      <label>Style name<input name="title" required maxlength="64" placeholder="Watercolor wash"></label>
      <label>Trigger word<input name="trigger" required pattern="[a-zA-Z0-9_]{2,32}" maxlength="32" placeholder="WASH_01"></label>
      <small>Use the same word you used in training. Choose 2–32 letters, digits or underscores.</small>
      <details><summary>Advanced · link to trained weights</summary>
        <label>FLUX weights link<input name="weights" type="url" maxlength="2048" required autocomplete="off" placeholder="https://fal.media/…"></label>
        <small>Use your direct fal.media link ending in .safetensors. This library stores the link. Keep your own copy of the file in case the link expires.</small>
      </details>
      <label class="styleRights"><input name="rights" type="checkbox" required> I have permission to use this style and save its file link in this workspace.</label>
      <div class="styleTools"><button class="primary">Save privately</button>
      <button type="button" data-cancel>Cancel</button></div>
    </form>
    <div class="styleTools">
      <input type="search" aria-label="Search styles" placeholder="Search names, words or codes">
      <select aria-label="Filter styles"><option value="all">All versions</option><option value="mine">My styles</option><option value="shared">Workspace styles</option></select>
      <button data-reset hidden>Show all styles</button>
    </div>
    <section class="styleCards" aria-label="Style versions"></section>`
  const query = selector => panel.querySelector(selector)
  const save = query('.styleSave')
  const lookup = query('.styleLookup')
  const lookupCode = lookup.querySelector('input')
  const status = query('[role=status]')
  const cards = query('.styleCards')
  const search = query('input[type=search]')
  const filter = query('[aria-label="Filter styles"]')
  const showAll = query('[data-reset]')
  const { job, title, trigger, weights, rights } = save.elements
  const advanced = save.querySelector('details')
  const state = await api('/styles/list')
  const jobs = ((await get('jobs-train', db).catch(() => {
    status.textContent = 'Training history is unavailable. You can still add a style with your own link.'
    return []
  })) || []).filter(item =>
    (!item.kind || item.kind === 'train') && item.url && item.trigger,
  )
  if (signal.aborted) return
  panel.inert = false
  let previous
  let family, exactCode
  function action(fn) {
    return async event => {
      event.preventDefault()
      if (panel.inert || signal.aborted) return
      panel.inert = true
      status.textContent = ''
      try {
        await fn()
      } catch (error) {
        if (signal.aborted) return
        status.textContent = error.message
        status.scrollIntoView({ block: 'nearest' })
      } finally {
        panel.inert = false
      }
    }
  }
  const button = (label, fn) => {
    const node = make('button', label)
    node.type = 'button'
    node.onclick = action(fn)
    return node
  }
  const selection = () => {
    const item = job.value === '' ? null : jobs[Number(job.value)]
    weights.value = item?.url || ''
    title.value = previous?.name || item?.title || item?.trigger || ''
    trigger.value = item?.trigger || previous?.trigger || ''
    rights.checked = false
    advanced.open = !item
  }
  job.add(new Option('Paste my own link', ''))
  jobs.forEach((item, index) => job.add(new Option(
    [item.title || item.trigger, item.created && new Date(item.created).toLocaleString()].filter(Boolean).join(' · '),
    String(index),
  )))
  job.onchange = selection
  weights.oninvalid = () => { advanced.open = true }
  weights.oninput = () => {
    job.value = ''
    rights.checked = false
  }
  const edit = (item, index = 0) => {
    previous = item
    save.querySelector('h3').textContent = item ? 'New version of ' + item.name : 'Add a style'
    job.value = jobs[index] ? String(index) : ''
    selection()
    save.hidden = false
    save.scrollIntoView({ block: 'nearest' })
    requestAnimationFrame(() => { if (!signal.aborted) job.focus() })
  }
  const reset = () => {
    save.reset()
    save.hidden = true
    previous = undefined
  }
  query('[data-train]').onclick = () => go('train')
  query('[data-add]').onclick = () => edit()
  query('[data-cancel]').onclick = reset
  save.onsubmit = action(async () => {
    const item = await api('/styles/save', {
      name: title.value, trigger: trigger.value, weights: weights.value, rights: rights.checked,
      ...(previous ? { previous: previous.code } : {}),
    })
    if (signal.aborted) return
    reset()
    state.styles.unshift(item)
    clearSearch()
    status.textContent = 'Saved version ' + item.version + ' privately. Code ' + item.code + '.'
    draw()
  })
  function clearSearch() {
    if (requested) history.replaceState(null, '', '#workspace?tab=styles')
    family = undefined
    exactCode = undefined
    search.value = ''
    filter.value = 'all'
    lookupCode.value = ''
  }
  showAll.onclick = () => {
    clearSearch()
    draw()
  }
  // Resolve again on use. A copied link, stale card or code is never authority.
  async function use({ code, version }) {
    const current = await resolveStyle({ workspace: me.workspace, code, version }, signal, me.userId)
    if (signal.aborted) return
    openTool('style', current)
  }
  async function copy(value, message) {
    try {
      await navigator.clipboard.writeText(value)
      status.textContent = message
    } catch {
      const field = make('input')
      field.readOnly = true
      field.value = value
      field.setAttribute('aria-label', 'Copy this value')
      status.replaceChildren('Select and copy this text. ', field)
      requestAnimationFrame(() => {
        if (!signal.aborted) {
          field.focus()
          field.select()
        }
      })
    }
  }
  function card(item) {
    const own = item.owner === me.userId
    const wrapper = make('article')
    wrapper.append(make('small', (item.shared ? 'Workspace' : 'Private') + ' · Version ' + item.version),
      make('h3', item.name),
      make('small', (own ? 'Saved by you' : 'Shared by a teammate') + ' · ' + new Date(item.created).toLocaleString()),
      make('p', 'Trigger word · ' + item.trigger),
      make('code', item.code))
    const actions = make('div', '', 'styleTools')
    const open = button('Use style', () => use(item))
    open.className = 'primary'
    actions.append(open, button('Copy code', () =>
      copy(item.code, 'Code copied. Only people with access can use it.')))
    if (item.shared) actions.append(button('Copy team link', () => {
      const url = new URL(location.href)
      url.search = ''
      url.hash = 'workspace?tab=styles&code=' + item.code + '&workspace=' + encodeURIComponent(me.workspace)
      return copy(url.href, 'Team link copied. Members must sign in to this workspace.')
    }))
    if (!family && versions.get(item.family) > 1) actions.append(button('Show versions', () => {
      clearSearch()
      family = item.family
      draw()
    }))
    if (own) {
      actions.append(button('Add version', () => edit(item)))
      actions.append(button(item.shared ? 'Make private' : 'Share with team', async () => {
        if (!item.shared && !confirm('Share version ' + item.version + ' with this workspace? Members can copy the weights link. Only share a style you have permission to distribute.')) return
        const access = await api('/styles/access', { code: item.code, shared: !item.shared })
        if (signal.aborted) return
        item.shared = access.shared
        status.textContent = item.shared
          ? 'Shared this version. Copy the team link to send it to a member.'
          : 'This version is private. Previously copied provider links may still work.'
        draw()
      }))
      actions.append(button('Remove version', async () => {
        if (!confirm('Remove ' + item.name + ' version ' + item.version + ' from this workspace? The original training file remains at fal.')) return
        await api('/styles/remove', { code: item.code })
        if (signal.aborted) return
        state.styles = state.styles.filter(row => row.id !== item.id)
        if (previous?.id === item.id) reset()
        status.textContent = 'Version removed.'
        draw()
      }))
    }
    wrapper.append(actions)
    return wrapper
  }
  const versions = new Map()
  function draw() {
    const term = search.value.trim().toLowerCase()
    showAll.hidden = !term && !family && exactCode === undefined && filter.value === 'all'
    versions.clear()
    for (const item of state.styles) versions.set(item.family, (versions.get(item.family) || 0) + 1)
    const rows = state.styles.filter(item =>
      (!family || item.family === family) &&
      (filter.value !== 'mine' || item.owner === me.userId) &&
      (filter.value !== 'shared' || item.shared) &&
      (exactCode !== undefined ? item.code === exactCode :
        [item.name, item.trigger, item.code].some(value => value.toLowerCase().includes(term))))
    cards.replaceChildren(...rows.map(card))
    if (!rows.length) cards.append(make('p', exactCode !== undefined
      ? 'Code unavailable. Check your workspace or ask the creator for access.'
      : state.styles.length || term
      ? 'No matching styles. Check the code, selected workspace or filters.'
      : 'Add a completed training result or a style you already have.'))
  }
  search.oninput = filter.onchange = () => {
    exactCode = undefined
    draw()
  }
  function find() {
    family = undefined
    filter.value = 'all'
    exactCode = lookupCode.value.trim().toUpperCase()
    search.value = exactCode
    draw()
  }
  lookup.onsubmit = action(async () => {
    const result = await api('/styles/list')
    if (signal.aborted) return
    state.styles = result.styles
    find()
  })
  if (requested) {
    lookupCode.value = requested.length === 12 ? requested : ''
    find()
  } else {
    draw()
    const training = params?.get('training')
    if (training) {
      const index = jobs.findIndex(item => item.requestId === training)
      if (index === -1) status.textContent = 'This training result is unavailable in this browser. Check its status in Training.'
      else edit(undefined, index)
      history.replaceState(null, '', '#workspace?tab=styles')
    }
  }
}
