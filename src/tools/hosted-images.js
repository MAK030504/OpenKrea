// The runner owns the adapter URLs and credentials. A saved workflow can only
// choose one of the public identifiers below and supply an ordinary prompt.
export const hostedImages = Object.freeze({
  fal: { name: 'fal', model: 'FLUX.1 Schnell' },
  replicate: { name: 'Replicate', model: 'FLUX.1 Schnell' },
  imagineart: { name: 'ImagineArt', model: 'ImagineArt 1.5' },
})

export function hostedLabel(provider) {
  if (typeof provider !== 'string' || !Object.hasOwn(hostedImages, provider))
    throw Error('Choose a supported hosted image model.')
  const { name, model } = hostedImages[provider]
  return name + ' · ' + model
}

export async function reviewHosted({ provider, prompt, id, index, count, signal }) {
  signal.throwIfAborted()
  const label = hostedLabel(provider)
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
    'Node #' + id + ' · Paid request ' + index + ' of ' + count
  dialog.querySelector('strong').textContent = label
  dialog.querySelector('pre').textContent = prompt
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
