// A short-lived worker receives one image at a time. No vectors or files are
// retained after cancellation, including when the user switches workspaces.
export function semanticSearch(rows, input, signal, notify) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./gallery-clip-worker.js', import.meta.url), { type: 'module' })
    let index = -1
    const ranked = []
    const stop = () => {
      worker.terminate()
      signal.removeEventListener('abort', cancel)
    }
    function cancel() {
      stop()
      reject(signal.reason)
    }
    signal.addEventListener('abort', cancel, { once: true })
    worker.onerror = () => {
      stop()
      reject(Error('Could not start image search. Try a recent browser.'))
    }
    worker.onmessage = ({ data }) => {
      if (data.message) return notify(data.message)
      if (index < 0 && !data.ready) {
        stop()
        return reject(Error('Could not load search. Check your connection and try a shorter query.'))
      }
      if (Number.isFinite(data.score)) ranked.push({ row: rows[index], score: data.score })
      if (++index >= rows.length) {
        stop()
        if (!ranked.length) return reject(Error('No pictures could be read. Try a different selection.'))
        return resolve(ranked.sort((a, b) => b.score - a.score).map((result) => result.row))
      }
      notify('Comparing picture ' + (index + 1) + ' of ' + rows.length)
      worker.postMessage({ src: new URL(rows[index].src, document.baseURI).href })
    }
    notify('Preparing local image search…')
    worker.postMessage(input.image ? { image: new URL(input.image, document.baseURI).href } : input)
  })
}

export function confirmSearch() {
  return confirm('Search with CLIP on this device? The first search downloads about 160 MB from Hugging Face. Your pictures and search words stay here.')
}
