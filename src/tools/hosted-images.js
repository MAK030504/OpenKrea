import { imageCharge, imagineImageRate } from './model-catalog.js'

// The runner owns the adapter URLs and credentials. A saved workflow can only
// choose one of the public identifiers below and supply an ordinary prompt.
export const hostedImages = Object.freeze({
  imagineart: { name: 'ImagineArt', model: 'ImagineArt 1.5' },
  fal: { name: 'fal', model: 'FLUX.1 Schnell' },
  replicate: { name: 'Replicate', model: 'FLUX.1 Schnell' },
})

export function hostedLabel(provider) {
  if (typeof provider !== 'string' || !Object.hasOwn(hostedImages, provider))
    throw Error('Choose a supported hosted image model.')
  const { name, model } = hostedImages[provider]
  return name + ' · ' + model
}

// Keep media and prompts in this tab. Only ImagineArt's review screen
// may submit a request. Price comparisons open without replacing the editor.
export function imagineShortcut({ openTool, toast, signal }, kind, action, read = () => ({})) {
  const row = document.createElement('div')
  row.className = 'imagineShortcut'
  const button = document.createElement('button')
  button.type = 'button'
  const rates = document.createElement('a')
  rates.target = '_blank'
  rates.rel = 'noopener noreferrer'
  rates.textContent = 'Rates ↗'
  row.append(button, rates)
  function configure(next, label) {
    kind = next
    button.textContent = label + ' · Paid key'
    button.title = 'Choose a model and review the price. An ImagineArt key is required to send.'
    const category = kind === 'upscale' ? 'enhance' : kind === 'video-upscale' ? 'upscale' : kind
    rates.href = '#rates?kind=' + category
  }
  configure(kind, action)
  button.onclick = async () => {
    const task = kind
    button.disabled = true
    try {
      const input = await read()
      if (!input || signal.aborted) return
      let file = input.source
      if (file instanceof HTMLCanvasElement) {
        file = await new Promise(resolve => input.source.toBlob(resolve))
        if (!file) throw Error('Could not prepare the picture. Try a smaller image.')
      }
      if (signal.aborted) return
      const size = typeof file === 'string' && file.startsWith('data:image/')
        ? (file.length - file.indexOf(',') - 1) * 3 / 4 - (file.endsWith('==') ? 2 : file.endsWith('=') ? 1 : 0)
        : file?.size
      if (size > 11 * 1024 ** 2)
        throw Error('Choose a smaller picture. ImagineArt accepts up to 11 MiB of local files.')
      openTool('imagineart', { prompt: '', ...input, kind: task, source: file })
    } catch (error) {
      if (!signal.aborted) toast(error.message)
    } finally {
      button.disabled = false
    }
  }
  return { row, button, configure }
}

export function rateLabel(price, seconds) {
  const { rate, unit, currency } = price
  const units = /^images?$|^requests?$/i.test(unit) ? 1
    : !seconds ? undefined : /^(video )?seconds?$/i.test(unit) ? seconds
    : /^(video )?minutes?$/i.test(unit) ? seconds / 60 : undefined
  return currency + ' ' + rate + ' per ' + unit +
    (units ? ' · Estimated ' + currency + ' ' + (rate * units).toFixed(4) : '') +
    '. Final usage may vary.'
}
export async function reviewHosted({ provider, prompt, id, index, count, signal, endpoint, price, attachments }) {
  signal.throwIfAborted()
  if (provider === 'imagineart' && !price) {
    await imagineImageRate()
    signal.throwIfAborted()
    price = imageCharge(provider) + ' The original result and prompt will be saved in Files in this browser.'
  }
  const label = endpoint || hostedLabel(provider)
  const dialog = document.createElement('dialog')
  dialog.className = 'hostedReview'
  dialog.setAttribute('aria-labelledby', 'hostedHeading')
  dialog.innerHTML = `<form method="dialog">
    <small></small>
    <h2 id="hostedHeading">Review paid generation</h2>
    <strong></strong>
    <p>Only this text goes to the provider through your paired runner.</p>
    <pre dir="auto"></pre>
    <p>One image request uses your provider key. The exact fee is unknown. The original result and prompt will be saved in Files in this browser.</p>
    <div class="row"><button value="cancel" autofocus>Cancel</button><button value="send" class="primary">Send paid request</button></div>
    </form>`
  dialog.querySelector('small').textContent =
    'Node #' + id + (endpoint ? ' · Paid fal request' : ' · Paid request ' + index + ' of ' + count)
  dialog.querySelector('strong').textContent = label
  dialog.querySelector('pre').textContent = prompt
  if (price) dialog.querySelectorAll('p')[1].textContent = price
  if (provider === 'imagineart') {
    const rates = document.createElement('a')
    rates.href = '#rates?kind=image&q=imagineart-1.5'
    rates.target = '_blank'
    rates.rel = 'noopener noreferrer'
    rates.textContent = 'Compare ImagineArt rates ↗'
    dialog.querySelector('.row').before(rates)
  }
  if (attachments) {
    dialog.querySelector('p').textContent = 'These connected inputs will be uploaded to fal.'
    for (const [kind, value] of Object.entries(attachments)) {
      if (kind === 'prompt') continue
      const media = document.createElement(kind === 'image' ? 'img' : kind)
      media.src = value
      media.controls = true
      media.style.cssText = 'width:100%;max-height:150px;object-fit:contain'
      dialog.querySelector('pre').before(media)
    }
    const label = document.createElement('label')
    label.innerHTML = '<input type="checkbox"> I have permission to use and upload all media, likenesses and voices.'
    const submit = dialog.querySelector('[value=send]')
    submit.disabled = true
    label.firstChild.onchange = () => { submit.disabled = !label.firstChild.checked }
    dialog.querySelector('.row').before(label)
  }
  document.body.append(dialog)
  const stop = () => dialog.close('cancel')
  try {
    const closed = new Promise((resolve) =>
      dialog.addEventListener('close', resolve, { once: true }),
    )
    signal.addEventListener('abort', stop, { once: true })
    dialog.showModal()
    await closed
    signal.throwIfAborted()
    if (dialog.returnValue !== 'send') throw Error('Cancelled before sending node #' + id + '.')
  } finally {
    signal.removeEventListener('abort', stop)
    dialog.remove()
  }
}
