// Text follows typed ports. A worker draft can be inspected, saved or moved
// into Image, but never submits a provider request by itself.
const separators = {
  Space: ' ',
  'New line': '\n',
  Comma: ', ',
  Dash: ' — ',
}

export function combine(inputs, mode) {
  const text = inputs.join(separators[mode])
  if (text.length > 1200) throw Error('Keep joined text under 1200 characters.')
  return text
}
export function split(text, mode) {
  const sentence = mode.endsWith('sentence')
  const segments = sentence
    ? Array.from(
        new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text),
        (part) => part.segment,
      )
    : text.split(/\r?\n/)
  const rows = segments.map((str) => str.trim()).filter(Boolean)
  const index = mode.startsWith('Last')
    ? -1
    : mode === 'Second line'
      ? 1
      : mode === 'Third line'
        ? 2
        : 0
  const value = rows.at(index)
  if (!value) throw Error('Add more lines to the connected text or choose another line.')
  return value
}

export async function draft(input, tokens, runner, signal, note) {
  const { draftText, writerApproval } = await import('../local/writer/draft.js')
  signal.throwIfAborted()
  const dialog = document.createElement('dialog')
  dialog.className = 'graphWriter'
  dialog.setAttribute('aria-label', 'Review local draft')
  dialog.innerHTML = `<form method="dialog"><h2>Write on this device</h2>
    <p>SmolLM2 writes short English drafts. The first use may download 367 MB from Hugging Face. Your text stays in this browser.</p>
    <pre dir="auto"></pre>
    <div class="row"><button value="cancel">Cancel</button><button value="start" class="primary">Use local writer</button></div>
  </form>`
  dialog.querySelector('pre').textContent = input
  document.body.append(dialog)
  try {
    if (!(await writerApproval(dialog, signal))) throw Error('Local writer cancelled.')
  } finally {
    dialog.remove()
  }
  signal.throwIfAborted()
  const text = await draftText({
    messages: [{ role: 'user', content: input }],
    signal,
    localFiles: runner.launched(),
    maxTokens: tokens,
    onProgress: (percent, label) => note(label + ' · ' + percent + '%'),
  })
  if (!text?.trim()) throw Error('The writer returned no text. Try a shorter request.')
  return text.trim()
}

export function showText(host, value, save, sendPrompt) {
  const pre = document.createElement('pre')
  pre.dir = 'auto'
  pre.textContent = value
  host.replaceChildren(pre)
  if (!save) return
  const controls = document.createElement('div')
  controls.className = 'outputActions'
  const file = document.createElement('button')
  file.textContent = 'Download TXT'
  file.onclick = () => save(new Blob([value], { type: 'text/plain;charset=utf-8' }), 'workflow.txt')
  const image = document.createElement('button')
  image.textContent = 'Use in Image'
  image.onclick = () => sendPrompt(value)
  controls.append(file, image)
  host.append(controls)
}
