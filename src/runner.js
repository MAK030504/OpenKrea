import { hostedImages, reviewHosted } from './tools/hosted-images.js'
import { dimensions } from './tools/references.js'
import { liveFrame } from './tools/live-frame.js'
const names = {
  browser: 'Browser filters',
  comfyui: 'ComfyUI',
  fal: 'fal',
  replicate: 'Replicate',
  imagineart: 'ImagineArt',
}
const keys = { fal: 'FAL_KEY', replicate: 'REPLICATE_API_TOKEN', imagineart: 'IMAGINEART_API_KEY' }

export function setupEngine({ $, flatten, toast, decode, showResult, changeEngine }) {
  let token = '',
    status = null,
    timer,
    active = 'browser',
    model = '',
    pending = false,
    installedId,
    requestedCheckpoint
  let sourceVersion = 0
  let revision = 0,
    redrawTimer
  function redraw() {
    revision++
    clearTimeout(redrawTimer)
    if (
      active === 'comfyui' &&
      !$('live').hidden &&
      $('auto').checked &&
      $('prompt').value.trim() &&
      !pending
    ) {
      redrawTimer = setTimeout(() => {
        if (!$('live').hidden && $('auto').checked) generate()
      }, 650)
    }
  }
  for (const id of ['prompt', 'seed', 'strength', 'auto', 'liveAspect'])
    $(id).addEventListener('input', redraw)
  const chosen = () => $('provider').value
  const setMessage = (text) => ($('connection').textContent = text)
  async function request(path, data) {
    const res = await fetch('http://127.0.0.1:8789/' + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        Authorization: 'Bearer ' + token,
        ...(data ? { 'Content-Type': 'application/json' } : {}),
      },
      body: data ? JSON.stringify(data) : undefined,
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(data ? 600000 : 10000),
    })
    const json = await res.json()
    if (!res.ok || (json.error && path !== 'status'))
      throw Error(json.error || 'Runner request failed')
    return json
  }
  function display() {
    const provider = chosen(),
      local = provider === 'comfyui',
      browser = provider === 'browser'
    $('engineInfo').textContent = browser
      ? 'Color and print effects update as you draw. No GPU or account required.'
      : local
        ? 'Use a local checkpoint to redraw your canvas. Run ComfyUI and set COMFYUI_DIR for downloads.'
        : 'Set ' +
          keys[provider] +
          ' in the runner environment before starting it. Only your text prompt goes to ' +
          names[provider] +
          '. Usage costs may apply.'
    $('runner').hidden = browser
    $('localOptions').hidden = !local
    $('hardware').hidden = !status
    $('setupHelp').hidden = !!status
    $('checkpointChoice').hidden = !status?.models?.length
    $('disconnect').hidden = !token
    $('token').hidden = !!status
    $('pair').textContent = status ? 'Refresh' : 'Connect'
    $('apply').disabled = !browser
    if (!status) return
    $('gpu').textContent =
      status.gpu +
      (status.unified
        ? ' · ' + status.memoryGB + ' GB unified memory'
        : ' · ' + status.vramGB + ' GB VRAM · ' + status.memoryGB + ' GB RAM') +
      (status.diskGB != null ? ' · ' + status.diskGB + ' GB disk free' : '')
    if (!local) {
      const ready = status.providers.includes(provider)
      $('apply').disabled = !browser && !ready
      setMessage(
        ready
          ? 'Provider key configured.'
          : 'Restart the runner with ' + keys[provider] + ' set, then reconnect.',
      )
      return
    }
    const rec = status.recommendation
    $('recommended').textContent = rec
      ? 'Recommended · ' + rec.name + ' (' + rec.gb + ' GB)'
      : 'Model recommendation'
    $('reason').textContent = status.reason
    const url = rec && /^https:\/\//.test(rec.url) ? rec.url : ''
    $('offer').hidden = !url || rec.installed || status.installing || status.diskGB === null
    if (url) {
      $('terms').href = url
      $('terms').textContent = rec.license + ' terms'
    }
    $('progress').hidden = !status.installing
    $('progress').value = status.progress || 0
    const previous = $('checkpoint').value
    $('checkpoint').replaceChildren(...status.models.map((m) => new Option(m, m)))
    if (status.models.includes(previous)) $('checkpoint').value = previous
    if (
      rec?.installed &&
      status.models.includes(rec.name) &&
      (!previous || installedId === rec.id)
    ) {
      $('checkpoint').value = rec.name
      installedId = null
    }
    if (requestedCheckpoint && status.models.includes(requestedCheckpoint))
      $('checkpoint').value = requestedCheckpoint
    $('apply').disabled = !status.comfy || !$('checkpoint').value || status.installing
    setMessage(
      status.error ||
        (status.installing
          ? 'Installing model · ' + Math.round(status.progress) + '%'
          : !status.comfy
            ? 'ComfyUI is unavailable. Start it and refresh.'
            : !status.models.length
              ? 'No local checkpoints found. Install a compatible model and refresh.'
              : 'ComfyUI connected.'),
    )
  }
  async function sync() {
    clearTimeout(timer)
    const session = token
    try {
      const next = await request('status')
      if (session !== token) return
      if (next.recommendation?.id !== status?.recommendation?.id) {
        $('consent').checked = false
        $('install').disabled = true
      }
      status = next
      display()
      if (status.installing) timer = setTimeout(sync, 1400)
    } catch (err) {
      if (session !== token) return
      token = ''
      status = null
      display()
      setMessage(
        'Check the token and allow local network access, or open the app locally. ' + err.message,
      )
    }
  }
  $('provider').onchange = () => {
    setMessage('')
    display()
  }
  $('pair').onclick = () => {
    if (!token) token = $('token').value.trim()
    $('token').value = ''
    if (!token) return setMessage('Enter the token printed by the runner.')
    setMessage('Connecting…')
    sync()
  }
  $('consent').onchange = () => ($('install').disabled = !$('consent').checked)
  $('install').onclick = async () => {
    if (!$('consent').checked || !status?.recommendation || status.installing) return
    $('install').disabled = true
    $('consent').checked = false
    installedId = status.recommendation.id
    try {
      await request('install', { id: installedId, acceptLicense: true })
      await sync()
    } catch (err) {
      setMessage(err.message)
    }
  }
  function apply(provider) {
    clearTimeout(redrawTimer)
    $('auto').checked = false
    active = provider
    model = provider === 'comfyui' ? $('checkpoint').value : ''
    $('filters').hidden = provider !== 'browser'
    $('generation').hidden = provider === 'browser'
    $('advice').hidden = provider !== 'browser'
    $('autoWrap').hidden = $('strengthWrap').hidden = $('seedWrap').hidden = provider !== 'comfyui'
    $('sourceNote').textContent =
      provider === 'comfyui' ? 'Canvas + prompt · Local' : 'Text only · Paid request'
    $('engine').querySelector('span').textContent = names[provider] + (model ? ' · ' + model : '')
    changeEngine(active)
    window.dispatchEvent(new Event('enginechange'))
  }
  $('disconnect').onclick = () => {
    clearTimeout(timer)
    token = ''
    status = null
    apply('browser')
    display()
    setMessage('Disconnected.')
  }
  $('apply').onclick = () => {
    apply(chosen())
    $('settings').close()
  }
  $('engine').onclick = $('connect').onclick = () => {
    $('auto').checked = false
    clearTimeout(redrawTimer)
    $('provider').value = active
    display()
    $('settings').showModal()
  }
  $('cancel').onclick = () => $('bill').close()
  $('generate').onclick = () => {
    if (!$('prompt').value.trim()) return toast('Write a prompt first.')
    if (active === 'comfyui') return generate()
    $('charge').textContent =
      'Your prompt will be sent to ' +
      names[active] +
      ' using your runner key. The canvas stays local. Total cost depends on your provider plan and is unknown here.'
    $('bill').showModal()
  }
  $('confirm').onclick = () => {
    $('bill').close()
    generate()
  }
  async function generate() {
    if (pending) return
    clearTimeout(redrawTimer)
    const snapshot = revision
    const version = sourceVersion
    const capture = !$('capture').hidden
    const automatic = $('auto').checked
    const data = { provider: active, prompt: $('prompt').value.trim() }
    if (active === 'comfyui') {
      if (!$('seed').checkValidity()) return toast('Choose a seed between 0 and 2147483647.')
      const edge = model === 'sd_xl_base_1.0.safetensors' ? 1024 : 512
      const size = dimensions($('liveAspect').value, edge)
      Object.assign(data, { ...size, model, seed: +$('seed').value })
      if ($('live').dataset.source !== 'text') {
        const source = capture ? $('cameraFeed') : flatten(edge)
        data.image = liveFrame(source, size).toDataURL()
        data.strength = +$('strength').value / 100
      }
    }
    pending = true
    $('engine').disabled = $('connect').disabled = $('generate').disabled = true
    window.dispatchEvent(new CustomEvent('job', { detail: 'Generating…' }))
    $('mode').textContent = 'Generating…'
    try {
      const result = await request('generate', data)
      const image = await decode(result.image)
      if (
        active === 'comfyui' &&
        (version !== sourceVersion || (automatic && snapshot !== revision))
      ) {
        $('mode').textContent = 'Previous preview'
        return
      }
      showResult(image, data.prompt, !capture)
    } catch (err) {
      $('auto').checked = false
      $('mode').textContent = 'Failed'
      toast(err.message + ' Check the runner before retrying.')
    } finally {
      pending = false
      window.dispatchEvent(new CustomEvent('job', { detail: '' }))
      if (snapshot !== revision || (capture && automatic && $('auto').checked)) redraw()
      $('engine').disabled = $('connect').disabled = $('generate').disabled = false
    }
  }
  redraw.sourceChanged = () => {
    sourceVersion++
    $('auto').checked = false
    redraw()
  }
  redraw.mode = () => active
  redraw.checkpoint = () => model
  redraw.connected = () => !!status
  redraw.hostedReady = (provider) =>
    typeof provider === 'string' &&
    Object.hasOwn(hostedImages, provider) &&
    !!status?.providers?.includes(provider)
  redraw.hosted = async ({ provider, prompt, id, index, count, signal }) => {
    if (!redraw.hostedReady(provider))
      throw Error('Connect a runner with this provider configured.')
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 1200)
      throw Error('Review the hosted prompt.')
    if (pending) throw Error('Wait for the current job to finish.')
    const session = token
    await reviewHosted({ provider, prompt, id, index, count, signal })
    signal.throwIfAborted()
    if (session !== token || !redraw.hostedReady(provider) || pending)
      throw Error('The runner changed. Review your settings and run again.')
    pending = true
    clearTimeout(redrawTimer)
    $('engine').disabled = $('connect').disabled = $('generate').disabled = true
    try {
      const result = await request('generate', { provider, prompt })
      const image = await decode(result.image)
      // Keep the paid original available even if the user navigated away mid-request.
      window.dispatchEvent(
        new CustomEvent('new-image', { detail: { src: image.src, title: prompt } }),
      )
      return image
    } catch (error) {
      throw Error(error.message + ' Check your provider history before retrying.')
    } finally {
      pending = false
      $('engine').disabled = $('connect').disabled = $('generate').disabled = false
    }
  }
  redraw.media = (input) => request('media', input)
  redraw.agent = (input) => request('agent', input)
  $('settings').addEventListener('close', () => {
    requestedCheckpoint = undefined
  })
  redraw.pair = (provider, checkpoint) => {
    requestedCheckpoint = checkpoint
    $('connect').click()
    $('provider').value = provider
    $('provider').onchange()
  }
  // Local tools never fall through to a paid provider, even after a settings change.
  redraw.localSize = () => (model === 'sd_xl_base_1.0.safetensors' ? 1024 : 512)
  redraw.local = async ({ prompt, image, strength, seed, width, height }) => {
    if (active !== 'comfyui' || !status || !model)
      throw Error('Choose a local ComfyUI checkpoint first.')
    if (pending) throw Error('Wait for the current job to finish.')
    pending = true
    clearTimeout(redrawTimer)
    $('engine').disabled = $('connect').disabled = $('generate').disabled = true
    try {
      const result = await request('generate', {
        provider: 'comfyui',
        model,
        prompt,
        image,
        strength,
        seed,
        width,
        height,
      })
      return await decode(result.image)
    } finally {
      pending = false
      $('engine').disabled = $('connect').disabled = $('generate').disabled = false
    }
  }
  redraw.text = (prompt) => {
    $('prompt').value = prompt
    $('generate').click()
  }
  return redraw
}
