import { writeLocal } from './client.js'

export const writerId = 'browser:smollm2'
export const writerLabel = 'Local · 367 MB'

export function draftContext(messages) {
  const system =
    'Write one clear English creative draft for the latest request. Use concrete visual details. Do not claim to run tools or generate files.'
  const current = messages.at(-1).content
  const bytes = new TextEncoder()
  const fits = (text) => bytes.encode(system + text).length <= 6000
  if (!fits(current)) throw Error('Shorten your request so the local writer can read it.')
  let context = ''
  for (const entry of messages.slice(0, -1).reverse()) {
    const prefix = (entry.role === 'user' ? 'Request' : 'Draft') + ': ' + entry.content + '\n'
    if (
      context.length + prefix.length > 2200 ||
      !fits(prefix + context + 'Latest request: ' + current)
    )
      break
    context = prefix + context
  }
  return { system, prompt: context ? context + 'Latest request: ' + current : current }
}

export function writerApproval(modal, signal) {
  signal.throwIfAborted()
  return new Promise((resolve) => {
    modal.returnValue = ''
    const cancel = () => modal.close()
    modal.addEventListener(
      'close',
      () => {
        signal.removeEventListener('abort', cancel)
        resolve(modal.returnValue === 'start' && !signal.aborted)
      },
      { once: true },
    )
    signal.addEventListener('abort', cancel, { once: true })
    modal.showModal()
  })
}

export function draftText({ messages, maxTokens, signal, localFiles, onProgress }) {
  return writeLocal({ ...draftContext(messages), maxTokens, localFiles, onProgress, signal })
}
