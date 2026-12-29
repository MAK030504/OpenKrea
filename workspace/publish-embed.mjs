import { randomBytes } from 'node:crypto'
import { html, raw } from 'hono/html'

// The embed is deliberately separate from the studio. It can be framed without
// exposing any studio navigation or access controls to the embedding page.
export function embed(c) {
  const nonce = randomBytes(18).toString('base64')
  c.header('Cache-Control', 'no-store')
  c.header('Referrer-Policy', 'no-referrer')
  c.header('Content-Security-Policy', "default-src 'none'; script-src 'nonce-" + nonce +
    "'; style-src 'nonce-" + nonce + "'; connect-src 'self'; img-src data: blob: 'self'; base-uri 'none'; form-action 'none'")
  return c.html(html`<!doctype html>
    <html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>OpenKrea form</title><style nonce="${nonce}">
      *{box-sizing:border-box}body{margin:0;padding:clamp(16px,5vw,40px);font:16px/1.5 system-ui;background:#16171b;color:#f5f5f7;color-scheme:dark}
      main{max-width:580px;margin:auto}h1{line-height:1.15;font-size:1.65rem;margin:.5em 0}
      label,form,section,article{display:grid;gap:10px;min-width:0}label,article{padding:16px;background:#212329;border-radius:16px}
      input,button,textarea,select,a{font:inherit;max-width:100%;min-width:0;padding:10px 14px;border:1px solid #54565b;border-radius:10px;background:#18191c;color:inherit}
      button,a{cursor:pointer;text-align:center}button[type=submit]{background:#ecf1ff;color:#101114;font-weight:600}button:disabled{opacity:.55}
      small,p{color:#bbc2ce}h1,label,pre,b{overflow-wrap:anywhere}pre{white-space:pre-wrap}img{max-width:100%;max-height:55vh;border-radius:10px}
      [hidden]{display:none}a{text-decoration:none}fieldset{border:none;padding:0;margin:0;display:grid;gap:12px;min-width:0}
    </style></head>
    <body><main><small>OpenKrea · Shared app</small><h1></h1>
      <p id="intro" hidden>Enter your inputs to make a new result on the workspace server.</p>
      <form hidden><fieldset></fieldset><button type="submit">Run app</button>
      <button type="button" hidden>Stop</button></form>
      <p role="status">Checking access…</p><section aria-label="Results"></section>
    </main><script nonce="${nonce}">${raw('(' + viewer.toString() + ')()')}</script></body></html>`)
}

// This function has no server closures. All labels and results are untrusted
// text or typed image data, never HTML. The grant stays out of request URLs.
async function viewer() {
  const token = location.hash.slice(1) || undefined
  const endpoint = '/api/publish/run/' + location.pathname.split('/').pop()
  const form = document.querySelector('form')
  const inputs = form.querySelector('fieldset')
  const status = document.querySelector('[role=status]')
  const output = document.querySelector('section')
  const [submit, stop] = form.querySelectorAll('button')
  const controls = new Map()
  const urls = []
  const add = (where, tag, text) => {
    const el = document.createElement(tag)
    if (text) el.textContent = text
    where.append(el)
    return el
  }
  async function request(action, fields, signal) {
    const res = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, fields, action }), signal,
      credentials: token ? 'omit' : 'same-origin', redirect: 'error',
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw Error(data.error || 'Check your access to this workspace and try again.')
    return data
  }
  const read = file => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = () => reject(Error('Could not read the picture. Choose another file.'))
    reader.readAsDataURL(file)
  })
  try {
    const app = await request('form')
    document.querySelector('h1').textContent = document.title = app.name + ' · v' + app.version
    if (app.localImage) document.getElementById('intro').textContent =
      'This version uses the workspace computer’s image model. Your inputs go to the workspace server.'
    for (const field of app.fields) {
      if (field.kind === 'output') continue
      const label = add(inputs, 'label')
      add(label, 'b', field.label + (field.required ? ' *' : ''))
      if (field.description) add(label, 'small', field.description)
      const control = add(label, field.kind === 'select' ? 'select' : field.kind === 'text' ? 'textarea' : 'input')
      control.setAttribute('aria-label', field.label)
      if (field.kind === 'image') {
        control.type = 'file'
        control.accept = 'image/png,image/jpeg,image/webp'
        add(label, 'small', 'Up to 8 MB per picture, 11 MB total.' + (field.initial ? ' Leave empty to use the example.' : ''))
        const preview = add(label, 'img')
        preview.alt = 'Selected picture'
        preview.hidden = !field.sample
        if (field.sample) preview.src = field.sample
        let prior
        control.onchange = () => {
          if (prior) URL.revokeObjectURL(prior)
          preview.hidden = !control.files.length && !field.sample
          if (control.files.length) preview.src = prior = URL.createObjectURL(control.files[0])
          else if (field.sample) preview.src = field.sample
        }
        control.required = !field.initial
      } else {
        if (control.tagName === 'INPUT') {
          control.type = field.kind
          control.min = field.min
          control.max = field.max
        } else if (field.choices) {
          for (const option of field.choices) control.add(new Option(option, option))
        } else {
          control.maxLength = field.max
          control.rows = 3
        }
        control.value = field.initial
        control.required = field.required
        if (field.kind === 'range') {
          const number = add(label, 'span', control.value)
          control.oninput = () => { number.textContent = control.value }
        }
      }
      controls.set(field, control)
    }
    form.hidden = document.getElementById('intro').hidden = false
    status.textContent = ''
  } catch (error) {
    status.textContent = error.message
    return
  }

  form.onsubmit = async event => {
    event.preventDefault()
    if (submit.disabled) return
    const controller = new AbortController()
    stop.onclick = () => controller.abort()
    stop.hidden = false
    inputs.disabled = submit.disabled = true
    status.textContent = 'Preparing inputs…'
    try {
      const fields = {}
      let bytes = 0
      for (const [field, control] of controls) {
        if (field.kind !== 'image') fields[field.key] = control.value
        else if (control.files.length) {
          const file = control.files[0]
          bytes += file.size
          if (file.size > 8000000 || bytes > 11000000) throw Error('Choose smaller pictures and try again.')
          fields[field.key] = await read(file)
        }
      }
      controller.signal.throwIfAborted()
      status.textContent = 'Running app…'
      const data = await request('run', fields, controller.signal)
      output.replaceChildren()
      for (const url of urls.splice(0)) URL.revokeObjectURL(url)
      for (const { label, key, kind, value } of data.outputs) {
        const result = add(output, 'article')
        add(result, 'b', label)
        const image = kind === 'image'
        if (image) {
          const photo = add(result, 'img')
          photo.alt = label
          photo.src = value
        } else add(result, 'pre', value)
        const save = add(result, 'a', image ? 'Download PNG' : 'Download text')
        save.download = key + (image ? '.png' : '.txt')
        save.href = image ? value : URL.createObjectURL(new Blob([value], { type: 'text/plain' }))
        if (!image) urls.push(save.href)
      }
      status.textContent = 'Finished. Download your results before leaving.'
    } catch (error) {
      status.textContent = (controller.signal.aborted ? 'Stopped.' : error.message) +
        (output.children.length ? ' Previous results are still shown.' : '')
    } finally {
      stop.hidden = true
      inputs.disabled = submit.disabled = false
    }
  }
}
