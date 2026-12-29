// A disposable worker makes cancellation effective during both downloads and inference.
export function makeSprite({ prompt, seed = 42, signal, onProgress }) {
  return new Promise((resolve, reject) => {
    if (!prompt?.trim()) throw new Error('Describe a small object in English.')
    signal?.throwIfAborted()
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type:'module' })
    function finish(error, blob) {
      signal?.removeEventListener('abort', abort)
      worker.terminate()
      if (error) reject(error)
      else resolve(blob)
    }
    function abort() {
      finish(new DOMException('Stopped.', 'AbortError'))
    }
    signal?.addEventListener('abort', abort, { once:true })
    worker.onerror = worker.onmessageerror = () => finish(new Error('Reload the page and try again in a recent browser.'))
    worker.onmessage = ({data}) => {
      if (data.error) finish(new Error(data.error))
      else if (data.blob?.type === 'image/png') finish(null, data.blob)
      else onProgress?.(data.percent, data.label)
    }
    worker.postMessage({ prompt, seed })
  })
}
