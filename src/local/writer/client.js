// SPDX-License-Identifier: Apache-2.0
// Adapted from the OpenHeyGen local writer for OpenKrea.
let worker
let idle
let queue = Promise.resolve()
const stopped = () => new DOMException('Stopped.', 'AbortError')
const release = () => {
  worker?.terminate()
  worker = undefined
}

/** A single local writer shared by callers in one tab. Never sends a prompt outside the worker. */
export function writeLocal({
  prompt,
  system = 'Write a short, clear response in English.',
  maxTokens = 128,
  localFiles = false,
  signal,
  onProgress,
}) {
  if (signal?.aborted) return Promise.reject(stopped())
  if (
    typeof prompt !== 'string' ||
    !prompt.trim() ||
    typeof system !== 'string' ||
    !system.trim()
  ) {
    return Promise.reject(Error('Enter a writing prompt.'))
  }
  if (new TextEncoder().encode(prompt + system).length > 6000)
    return Promise.reject(Error('Shorten your prompt and try again.'))
  if (!Number.isInteger(maxTokens) || maxTokens < 1 || maxTokens > 512)
    return Promise.reject(Error('Choose up to 512 tokens.'))
  if (
    typeof Worker === 'undefined' ||
    !globalThis.crypto?.subtle ||
    typeof WebAssembly === 'undefined'
  ) {
    return Promise.reject(Error('Open the local app or use a recent browser on a secure page.'))
  }
  onProgress?.(0, 'Waiting for writer')
  return new Promise((resolve, reject) => {
    const cancelWaiting = () => reject(stopped())
    signal?.addEventListener('abort', cancelWaiting, { once: true })
    queue = queue.then(
      () =>
        new Promise((next) => {
          signal?.removeEventListener('abort', cancelWaiting)
          if (signal?.aborted) return next()
          clearTimeout(idle)
          let settled = false
          const finish = (error, text) => {
            if (settled) return
            settled = true
            signal?.removeEventListener('abort', abort)
            if (worker) worker.onmessage = worker.onerror = worker.onmessageerror = null
            if (error) {
              release()
              reject(error)
            } else {
              idle = setTimeout(release, 45000)
              resolve(text)
            }
            next()
          }
          const abort = () => finish(stopped())
          const failed = () =>
            finish(Error('The writer could not start. Reload the page and try again.'))
          signal?.addEventListener('abort', abort, { once: true })
          try {
            worker ??= new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
            worker.onerror = worker.onmessageerror = failed
            worker.onmessage = ({ data }) => {
              if (data.label) onProgress?.(data.percent, data.label)
              else if (data.text) finish(undefined, data.text)
              else finish(Error(data.error || 'No text came back. Try again.'))
            }
            worker.postMessage({
              prompt: prompt.trim(),
              system: system.trim(),
              maxTokens,
              localFiles,
            })
          } catch {
            failed()
          }
        }),
    )
  })
}

// A separate, short-lived worker releases memory before the chat model runs.
export function readInput(task, input, signal, progress) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const job = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })
    function finish(error, text) {
      signal.removeEventListener('abort', cancel)
      job.terminate()
      if (error) reject(error)
      else resolve(text)
    }
    const cancel = () => finish(stopped())
    signal.addEventListener('abort', cancel, { once: true })
    job.onerror = job.onmessageerror = () => finish(Error('Try reloading this page.'))
    job.onmessage = ({ data }) => {
      if (data.label) progress(data.label + (data.percent < 100 ? ' · ' + data.percent + '%' : '…'))
      else if (data.text) finish(null, data.text)
      else finish(Error(data.error || 'Try a clearer recording or picture.'))
    }
    job.postMessage({ task, input })
  })
}
