import './hosts.css'
import { workspaceApi, workspaceSession } from './workspace-api.js'

// Android WebViews deliver JSON request bodies. Encode one slice at a time
// so a large video never turns into an array with millions of JSON numbers.
function androidChunk(part) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve({ base64: reader.result.slice(reader.result.indexOf(',') + 1) })
    reader.onerror = () => reject(Error('Could not read this export. Please try again.'))
    reader.readAsDataURL(part)
  })
}

// Keep the save dialog and every write for one export together. Several tools
// hand off more than one file without waiting for each dialog to close.
let exportsReady = Promise.resolve()
export function saveNative(blob, name, toast) {
  exportsReady = exportsReady.then(async () => {
    const { invoke } = window.__TAURI__.core
    const mode = await invoke('begin_export', { name, size: blob.size })
    if (!mode) return
    const chunk = mode === 'json' ? 256 * 1024 : 1024 * 1024
    try {
      for (let offset = 0; offset < blob.size; offset += chunk) {
        const part = blob.slice(offset, offset + chunk)
        await invoke('write_export', await (mode === 'json' ? androidChunk(part) : part.arrayBuffer()))
      }
      await invoke('finish_export')
    } catch (error) {
      await invoke('abort_export').catch(() => {})
      throw error
    }
    toast('File saved.')
  }).catch(error => toast(message(error)))
  return exportsReady
}

function message(error) {
  if (typeof error === 'string') return error
  if (error instanceof TypeError) return 'Check your connection and try again.'
  return error.message || 'Please try again.'
}

function pictureType(bytes) {
  const header = new DataView(bytes.buffer)
  if (bytes.length >= 12) {
    if (header.getUint32(0) === 0x89504e47 && header.getUint32(4) === 0x0d0a1a0a) return 'png'
    if (header.getUint16(0) === 0xffd8 && bytes[2] === 0xff) return 'jpeg'
    if (header.getUint32(0) === 0x52494646 && header.getUint32(8) === 0x57454250) return 'webp'
  }
  throw Error('Choose a PNG, JPEG or WebP picture. You can save a copy first in Photos.')
}

function button(parent, label, action, status, primary = false) {
  const control = document.createElement('button')
  control.textContent = label
  control.type = 'button'
  if (primary) control.className = 'primary'
  control.onclick = async () => {
    control.disabled = true
    status.textContent = ''
    try {
      await action()
    } catch (error) {
      if (error.name !== 'AbortError') status.textContent = message(error)
    } finally {
      control.disabled = false
    }
  }
  parent.append(control)
  return control
}

function row(parent, title, detail) {
  const item = document.createElement('article')
  item.innerHTML = '<div><strong></strong><small></small></div>'
  item.querySelector('strong').textContent = title
  item.querySelector('small').textContent = detail
  parent.append(item)
  return item
}

export async function devices(ctx) {
  const { screen, openAsset, upload, readImage, signal } = ctx
  const native = window.__TAURI__?.core
  screen.innerHTML = `<section class="hostDesk hostDevices">
    <div class="hostHeading"><h1>My devices</h1><a href="#hosts">Desktop apps</a></div>
    <p></p>
    <div class="hostFlow">
      <section data-team>Opening your workspace…</section>
      <section data-local>
        <h2>Edit a picture here</h2>
        <p>Choose a photo, crop it in Edit and save a new PNG. The original stays untouched.</p>
        <small>A copy goes into Files on this device. No workspace needed.</small>
      </section>
    </div>
    <p role="status"></p>
    <section data-list></section>
  </section>`
  const root = screen.firstElementChild
  const status = root.querySelector('[role=status]')
  const team = root.querySelector('[data-team]')
  const list = root.querySelector('[data-list]')
  root.querySelector('p').textContent = native
    ? 'Open a copy of a shared workflow or edit a photo from this device.'
    : 'Give your phone or computer temporary access to shared workflows.'
  button(root.querySelector('[data-local]'), 'Choose picture', async () => {
    const edit = (src, id) => { if (!signal.aborted) openAsset('edit', src, id) }
    if (!native) return upload(edit, undefined, true)
    const bytes = new Uint8Array(await native.invoke('choose_picture'))
    if (!bytes.length || signal.aborted) return
    const type = pictureType(bytes)
    readImage(new File([bytes], 'Picture.' + type, { type: 'image/' + type }), edit, undefined, true)
  }, status)
  try {
    if (native) await connectDevice(ctx, native, team, list, status)
    else await manageDevices(signal, team, list, status)
  } catch (error) {
    if (signal.aborted) return
    team.textContent = message(error)
    button(team, 'Try again', () => devices(ctx), status)
  }
}

async function manageDevices(signal, team, list, status) {
  let me
  try {
    me = await workspaceSession(signal)
  } catch {
    if (signal.aborted) return
    team.innerHTML = `<h2>Open your team’s studio</h2>
      <p>Open your team’s secure link in a browser. Sign in, then go to Files and choose My devices to enter the code from the app.</p>
      <a href="#workspace">Workspace setup</a>`
    return
  }
  if (!me || me.archived) {
    team.innerHTML = `<h2>Connect a device</h2>
      <p>Sign in to an active workspace, then return to My devices under Files.</p>
      <a href="#workspace?tab=teams">Open workspace</a>`
    return
  }
  const api = workspaceApi(me, signal, () => {
    team.innerHTML = '<p>Your access changed. <a href="#workspace">Check your workspace</a> and return here.</p>'
    list.replaceChildren()
  })
  const account = await api('/device')
  if (!account.secure) {
    team.innerHTML = `<h2>Open a secure workspace</h2>
      <p>Ask your host for the secure studio link. Device connections are off for this local workspace.</p>
      <a href="#workspace">Workspace settings</a>`
    return
  }
  team.innerHTML = `<h2>Connect to <span></span></h2>
    <p>Only enter a code you requested in the OpenKrea app. This device can read and copy all shared workflows and their media for one hour. It can’t change the originals.</p>
    <label>Code from your device<input autocomplete="off" autocapitalize="characters" maxlength="16" spellcheck="false"></label>
    <label>Device name<input maxlength="48" placeholder="My phone"></label>
    <div class="hostActions"></div>`
  team.querySelector('span').textContent = account.name
  const [code, label] = team.querySelectorAll('input')
  const actions = team.querySelector('.hostActions')
  async function decide(decision) {
    const key = code.value.toUpperCase().replace(/[\s-]/g, '')
    if (!/^[A-HJ-NP-Z2-9]{10}$/.test(key)) throw Error('Enter the ten letters and numbers shown on your device.')
    if (decision === 'allow' && !label.value.trim()) throw Error('Give the device a name you’ll recognize.')
    team.inert = true
    try {
      const { approved } = await api('/device/decision', { decision, code: key, label: label.value.trim() })
      code.value = label.value = ''
      status.textContent = approved ? 'Access approved. Return to the app to open a workflow.' : 'This request was declined.'
      if (approved) await refresh()
    } finally {
      team.inert = false
    }
  }
  button(actions, 'Allow for one hour', () => decide('allow'), status, true)
  button(actions, 'Decline', () => decide('deny'), status)
  list.innerHTML = '<div class="hostHeading"><h2>Approved devices</h2></div><p>Disconnecting stops new downloads. Copies already saved stay on the device.</p><div data-rows></div>'
  button(list.firstElementChild, 'Refresh', () => refresh(), status)
  let latest = 0
  async function refresh(data) {
    const request = ++latest
    const { devices } = data || await api('/device')
    if (signal.aborted || request !== latest) return
    const rows = list.querySelector('[data-rows]')
    if (!rows) return
    rows.textContent = devices.length ? '' : 'No devices have access.'
    for (const device of devices) {
      const entry = row(rows, device.label, 'Access ends ' + new Date(device.expires).toLocaleString())
      button(entry, 'Disconnect', async () => {
        await api('/device/revoke', { id: device.id })
        status.textContent = 'Device disconnected.'
        await refresh()
      }, status)
    }
  }
  await refresh(account)
}

async function connectDevice({ signal, openTool, toast }, { invoke, Channel }, team, list, status) {
  let session
  function connect() {
    session?.abort()
    list.replaceChildren()
    team.innerHTML = `<h2>Connect a workspace</h2>
      <p>Get a code here, then approve it in your browser. This app can copy shared workflows for one hour or until you disconnect or quit.</p>
      <label>Team’s secure studio link<input type="url" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
      <div class="hostActions"></div><div data-approval></div>`
    const address = team.querySelector('input')
    const actions = team.querySelector('.hostActions')
    const approval = team.querySelector('[data-approval]')
    const start = button(actions, 'Get a code', async () => {
      let url
      try { url = new URL(address.value.trim()) } catch {}
      if (url?.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search)
        throw Error('Paste the secure link to your team’s OpenKrea studio.')
      const attempt = crypto.randomUUID()
      const cancel = () => invoke('cancel_connection', { attempt }).catch(() => {})
      signal.addEventListener('abort', cancel, { once: true })
      const stop = button(actions, 'Cancel', cancel, status)
      address.disabled = true
      status.textContent = 'Requesting a code…'
      const prompt = new Channel(code => {
        if (signal.aborted) return
        status.textContent = ''
        approval.innerHTML = '<p>Enter this code in My devices within five minutes. Keep it private.</p><strong></strong>'
        approval.querySelector('strong').textContent = code
        button(approval, 'Open in browser', () => invoke('approval_page'), status, true)
      })
      try {
        await invoke('connect', { address: url.origin, attempt, prompt })
      } finally {
        signal.removeEventListener('abort', cancel)
        stop.remove()
        approval.replaceChildren()
        address.disabled = false
      }
      if (!signal.aborted) await connected(url.origin)
    }, status, true)
    address.onkeydown = event => { if (event.key === 'Enter') start.click() }
  }

  async function connected(origin) {
    session = new AbortController()
    const active = AbortSignal.any([signal, session.signal])
    team.innerHTML = '<h2>Connected to <span></span></h2><p>This app can only read shared workflows. Disconnect to stop new downloads.</p>'
    team.querySelector('span').textContent = new URL(origin).host
    button(team, 'Disconnect', async () => {
      session.abort()
      list.replaceChildren()
      try {
        await invoke('disconnect')
        status.textContent = 'Workspace disconnected.'
      } finally {
        if (!signal.aborted) connect()
      }
    }, status)
    list.innerHTML = '<div class="hostHeading"><h2>Shared workflows</h2></div><p>Open a copy, edit it and choose Save graph to keep it here.</p><div data-rows></div>'
    const rows = list.querySelector('[data-rows]')
    async function load(task) {
      list.inert = true
      try {
        await task()
      } catch (error) {
        if (active.aborted) return
        const current = await invoke('connected')
        if (!active.aborted && !current) connect()
        throw error
      } finally {
        list.inert = false
      }
    }
    const refresh = () => load(async () => {
      rows.textContent = 'Loading workflows…'
      const projects = await invoke('projects').finally(() => { rows.textContent = '' })
      if (active.aborted) return
      rows.textContent = projects.length ? '' : 'No workflows have been shared in this workspace.'
      for (const { id, revision, name } of projects) {
        const item = row(rows, name, 'Version ' + revision)
        button(item, 'Open a copy', () => load(async () => {
          status.textContent = 'Opening a copy…'
          const { readProject } = await import('./graph-history-file.js')
          active.throwIfAborted()
          const bytes = await invoke('download_project', { id, revision })
          active.throwIfAborted()
          const project = await readProject(new Blob([bytes]), active)
          active.throwIfAborted()
          openTool('graph', project)
          toast('Opened a copy. Choose Save graph to keep it on this device.')
        }), status, true)
      }
    })
    button(list.firstElementChild, 'Refresh', refresh, status)
    await refresh().catch(error => { status.textContent = message(error) })
  }

  const origin = await invoke('connected')
  if (signal.aborted) return
  if (origin) await connected(origin)
  else connect()
}
