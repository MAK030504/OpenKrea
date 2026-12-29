import {
  automaticModel,
  fits,
  launcherHint,
  localModels,
  localName,
  suggestedDownload,
} from './model-choice.js'
import { hostedLabel, hostedImages } from './hosted-images.js'

export function modelGuide({ $, getStatus, sync, apply, display, select }) {
  let choice,
    review = false
  const localById = (id) => localModels.find((item) => item.id === id)
  const describeHost = () =>
    launcherHint(
      navigator.userAgentData?.mobile ||
        (navigator.maxTouchPoints > 0 && matchMedia('(max-width: 700px)').matches)
        ? 'Phone'
        : navigator.userAgentData?.platform || navigator.platform,
    )
  const close = () => $('settings').close()
  function reset() {
    review = false
    $('consent').checked = false
    $('install').disabled = true
  }
  function choose(id) {
    reset()
    choice = id
    const local = localById(id) || automaticModel(getStatus())
    const provider = localById(id) ? 'comfyui' : id || 'comfyui'
    select(provider, local?.file)
    display()
  }
  function render() {
    const status = getStatus(),
      automatic = !choice
    const local = automatic ? automaticModel(status) : localById(choice)
    const paid = Object.hasOwn(hostedImages, choice)
    const browser = !local && !paid
    const installed = local && status?.models?.includes(local.file)
    const compatible = local && fits(status, local)
    const ready =
      browser ||
      !!(local
        ? status?.comfy && !status.installing && installed && compatible
        : status?.providers?.includes(choice))
    const available = suggestedDownload(status)
    const rec = status?.recommendation
    const canReview = !!available && (automatic || choice === available.id)
    const advanced = $('modelAdvanced').open && $('provider').value === 'comfyui'
    const advancedOffer =
      advanced &&
      !status?.installing &&
      rec &&
      !rec.installed &&
      /^https:\/\//.test(rec.url) &&
      status.diskGB != null
    const name = browser ? 'Browser filters' : local?.name || hostedLabel(choice)
    $('automaticChoice').setAttribute('aria-pressed', automatic)
    $('manualChoice').setAttribute('aria-pressed', !automatic)
    $('modelList').hidden = automatic
    if (choice) $('friendlyModel').value = choice
    $('modelConnection').textContent = status ? 'Local app connected' : 'Browser ready'
    $('guidedName').textContent = name
    $('modelSummary').textContent = browser
      ? 'Draw, edit and try live effects for free on this device. Creating an image from text needs an image model.'
      : paid
        ? 'Text only. The provider may charge your account. You review each request before it is sent.'
        : ready
          ? 'Create images from text or a reference on this computer. No provider charges.'
          : 'Run this image model on your computer without provider charges.'
    $('useModel').hidden = !ready
    $('useModel').textContent = browser ? 'Use browser filters' : 'Use ' + name
    $('useModel').onclick = () => {
      if (!ready) return
      apply(browser ? 'browser' : local ? 'comfyui' : choice, local?.file)
      close()
      if (browser && document.body.dataset.tool !== 'realtime') location.hash = 'realtime'
    }
    $('checkModel').hidden = !status || status.installing || !!(ready && !browser)
    const next = $('modelNext')
    const localApp = $('getLocal')
    next.hidden = !!(ready && !browser && !status?.installing)
    localApp.hidden = !!status
    $('reviewInstall').hidden = !canReview || review || advancedOffer
    $('useNotebook').hidden = !$('openColab') || paid || !!(local && ready)
    let title = '',
      hint = ''
    if (status?.installing) {
      title = 'Downloading ' + localName(rec?.name)
      hint = Math.round(status.progress || 0) + '% complete. Leave the local app running.'
    } else if (paid) {
      title = 'Connect your provider account'
      hint = status
        ? 'This provider is not set up. Add your key in the local app, restart it and check again.'
        : 'Use the local app with your provider key. ' + describeHost()
    } else if (!status) {
      title = 'Want to generate images?'
      hint = describeHost() + ' It checks which models fit your computer.'
    } else if (!status.comfy) {
      title = 'Your local image service is offline'
      hint = 'Start ComfyUI on this computer, then check again. Browser tools are available now.'
    } else if (canReview) {
      title = available.name + ' fits this computer'
      hint = 'A ' + rec.gb + ' GB download is needed. Review the terms before installing.'
    } else if (browser && !automatic) {
      next.hidden = true
    } else if (local && !compatible) {
      title = 'This model may need more memory'
      hint =
        'Pick the best available model for a safer choice. Check Advanced for device details and manual controls.'
    } else if (local && !ready) {
      title = 'This model is not installed'
      hint = 'Pick the best available model to see compatible options, or select another model.'
    } else {
      title = 'No automatic match for this computer'
      hint =
        rec && status.diskGB == null
          ? 'The app cannot find the model folder. Check Advanced for details.'
          : 'Try browser effects, or choose another model. Advanced includes your device details and custom models.'
    }
    $('nextTitle').textContent = title
    $('modelGuidance').textContent = hint
    $('offer').hidden = !(advancedOffer || (review && canReview))
    $('progress').hidden = !status?.installing
    $('progress').value = status?.progress || 0
    $('downloadReview').hidden = $('offer').hidden && $('progress').hidden
    if (rec) {
      $('downloadName').textContent = localName(rec.name) + ' · ' + rec.gb + ' GB'
      if (/^https:\/\//.test(rec.url)) {
        $('terms').href = rec.url
        $('terms').textContent = rec.license + ' terms'
      }
    }
  }
  $('automaticChoice').onclick = () => choose()
  $('manualChoice').onclick = () => choose(choice || automaticModel(getStatus())?.id || 'browser')
  $('friendlyModel').onchange = () => choose($('friendlyModel').value)
  $('reviewInstall').onclick = () => {
    review = true
    render()
    $('downloadReview').scrollIntoView({ block: 'nearest' })
  }
  $('modelAdvanced').ontoggle = render
  $('checkModel').onclick = sync
  $('useNotebook').onclick = () => {
    close()
    $('openColab')?.click()
  }
  function open(provider, file) {
    reset()
    choice = provider === 'comfyui' ? localModels.find((m) => m.file === file)?.id : provider
    $('modelAdvanced').open = false
    display()
    $('settings').showModal()
    $('settings').scrollTop = 0
  }
  function manual(provider) {
    reset()
    choice = provider === 'comfyui' ? undefined : provider
  }
  function feedback(message = '') {
    $('modelFeedback').hidden = !message
    $('modelFeedback').textContent = message
  }
  return { open, manual, render, reset, feedback }
}
