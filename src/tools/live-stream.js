// Mounted by Realtime only. Pairing, the frame queue and the Files handoff
// stay in the studio, and no provider is selected as a fallback.
export function localDrawing({ $, runner, signal, toast }) {
  const button = document.createElement('button')
  button.id = 'localRedraw'
  $('liveVideo').before(button)
  const dialog = document.createElement('dialog')
  dialog.setAttribute('aria-labelledby', 'localDrawingTitle')
  dialog.innerHTML = `
    <div class="row"><h2 id="localDrawingTitle">Local redraw</h2><span class="space"></span>
      <button data-close>Close</button></div>
    <div class="stack">
      <p>Turn your drawing into a picture that updates as you paint. Your words and frames stay on this computer.</p>
      <div class="stack card">
        <b>StreamDiffusion · 512 pixels</b>
        <p>5.5 GB model plus drawing tools. We recommend 16 GB of memory and Apple silicon or an NVIDIA graphics card with 8 GB of memory. A processor alone can be slow.</p>
        <p><a href="https://huggingface.co/SimianLuo/LCM_Dreamshaper_v7" target="_blank" rel="noopener noreferrer">LCM Dreamshaper v7</a> · Listed as MIT. Derived from DreamShaper and Stable Diffusion 1.5.</p>
      </div>
      <div data-pairing class="stack" hidden>
        <p>Open Realtime in the <a href="https://github.com/imagine-art/OpenKrea/releases/latest" target="_blank" rel="noopener noreferrer">local app</a> or connect the app running on this computer.</p>
        <button data-connect>Open connection settings</button>
      </div>
      <details>
        <summary>Advanced</summary>
        <p>Setup needs <a href="https://www.python.org/downloads/" target="_blank" rel="noopener noreferrer">Python 3.10–3.12</a> with venv. Set OPENKREA_PYTHON to its path before opening the app if needed. On Windows, use OPENKREA_CUDA=1 before setup to install the NVIDIA CUDA 12.4 build.</p>
      </details>
      <label for="streamPrompt">Start from your canvas</label>
      <textarea id="streamPrompt" rows="2" maxlength="2000" class="card"></textarea>
      <p>Auto redraw starts with this prompt. Change the input to use text, a camera or a shared screen. Turn Auto redraw back on for each new input.</p>
      <p role="status"></p>
      <progress aria-label="Local drawing setup" hidden></progress>
      <button class="primary" data-start hidden></button>
      <button data-retry hidden>Check again</button>
    </div>`
  document.body.append(dialog)
  const el = selector => dialog.querySelector(selector)
  const start = el('[data-start]')
  const cancel = el('[data-close]')
  const retry = el('[data-retry]')
  const prompt = el('#streamPrompt')
  const report = message => { el('[role=status]').textContent = message }
  let check, ready, current
  function update() {
    const on = runner.mode() === 'stream'
    button.setAttribute('aria-pressed', String(on))
    button.textContent = on ? 'End local redraw' : 'Local redraw · Setup'
  }

  async function run(data, abort, show) {
    // Slow requests report their actual stage. Quick frames need no status calls.
    const polling = new AbortController()
    const connected = AbortSignal.any([abort, polling.signal])
    async function refresh() {
      try {
        const info = await runner.stream({ action: 'status' }, connected)
        if (!connected.aborted && info.stage) show(info.stage)
      } catch { /* The original request reports errors. */ }
      if (!connected.aborted) timer = setTimeout(refresh, 1000)
    }
    let timer = setTimeout(refresh, 750)
    try {
      return await runner.stream(data, abort)
    } finally {
      polling.abort()
      clearTimeout(timer)
    }
  }
  async function inspect() {
    check?.abort()
    check = new AbortController()
    const abort = check.signal
    retry.hidden = start.hidden = el('[data-pairing]').hidden = true
    report('Checking this computer…')
    try {
      const info = await runner.stream({ action: 'status' }, abort)
      if (abort.aborted) return
      ready = info.ready
      start.hidden = false
      start.textContent = ready ? 'Start live redraw' : 'Install and start live redraw'
      report((ready ? 'Installed.' : 'Allow ' + info.diskGB + ' GB of free space on this computer.') +
        ' Your computer has ' + info.memoryGB + ' GB of memory.')
    } catch {
      if (abort.aborted) return
      report('Open the latest local app to use this model.')
      el('[data-pairing]').hidden = retry.hidden = false
    }
  }
  start.onclick = async () => {
    if (current) return
    const text = prompt.value.trim()
    if (!text) {
      report('Describe your picture first.')
      return prompt.focus()
    }
    const client = crypto.randomUUID()
    current = new AbortController()
    const abort = current.signal
    retry.hidden = start.hidden = true
    prompt.disabled = true
    cancel.textContent = 'Cancel'
    try {
      if (!ready) {
        report('Starting setup…')
        el('progress').hidden = false
        await run({ action: 'install', client, approved: true }, abort, report)
        abort.throwIfAborted()
        ready = true
      }
      runner.startStream(client, (data, frameSignal) =>
        run({ ...data, action: 'frame', client }, frameSignal, message => { $('mode').textContent = message }))
      if ($('prompt').value !== text) {
        $('prompt').value = text
        $('prompt').dispatchEvent(new Event('input'))
        $('prompt').dispatchEvent(new Event('change'))
      }
      dialog.close()
    } catch (error) {
      if (abort.aborted) return
      report(error.message)
      start.textContent = ready ? 'Start live redraw' : 'Retry installation'
      retry.hidden = start.hidden = false
    } finally {
      current = null
      prompt.disabled = false
      el('progress').hidden = true
      cancel.textContent = 'Close'
    }
  }

  button.onclick = () => {
    if (runner.mode() === 'stream') return runner.stopStream()
    if ($('generate').disabled) return toast('Wait for the current job or stop the redraw before changing models.')
    runner.sourceChanged()
    prompt.value = $('prompt').value.trim() || 'Red poppies in a blue vase, painted in soft evening light'
    dialog.showModal()
    inspect()
  }
  el('[data-connect]').onclick = () => {
    dialog.close()
    runner.pair('comfyui')
    $('modelAdvanced').open = true
    $('token').focus()
    $('modelAdvanced').scrollIntoView({ block: 'nearest' })
  }
  retry.onclick = inspect
  function stopSetup() {
    check?.abort()
    current?.abort()
  }
  cancel.onclick = () => {
    stopSetup()
    dialog.close()
  }
  dialog.oncancel = stopSetup
  window.addEventListener('enginechange', update, { signal })
  function release() {
    stopSetup()
    dialog.close()
    runner.stopStream()
  }
  window.addEventListener('pagehide', release, { signal })
  signal.addEventListener('abort', () => {
    release()
    button.remove()
    dialog.remove()
  }, { once: true })
  update()
}
