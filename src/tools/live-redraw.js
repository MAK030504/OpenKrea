// Adapted from SketchLive static/app.js, 98163f1. See public/third-party-notices.txt.
// Keep its one-in-flight / latest-frame queue, with a local HTTP transport and
// a quiet period for expensive checkpoints. Edits invalidate results immediately.
import { dimensions } from './references.js'

export function liveQueue($, ready, sendFrame) {
  let dirty = false
  let frameId = 0
  let historyTimer
  let changed
  function requestFrame() {
    frameId++
    changed = performance.now()
    dirty = ready()
    schedule()
  }
  function schedule() {
    clearTimeout(historyTimer)
    if (dirty) {
      historyTimer = setTimeout(() => {
        if (ready()) sendFrame()
      }, Math.max(0, +$('liveDelay').value - (performance.now() - changed)))
    }
  }
  function begin(auto) {
    clearTimeout(historyTimer)
    const id = frameId
    const start = auto && dirty ? changed : performance.now()
    dirty = false
    return {
      current: () => id === frameId,
      elapsed: () => Math.max(1, Math.round(performance.now() - start)) + ' ms',
    }
  }
  function finish(repeat) {
    if (repeat && !dirty) requestFrame()
    else schedule()
  }
  return { requestFrame, begin, finish }
}

export function liveSize(model, aspect, value) {
  const z = model === 'Z-Image Turbo'
  const hd = z || model === 'sd_xl_base_1.0.safetensors'
  const edge = hd && value === '1024' ? 1024 : 512
  const quality = z && edge === 1024 ? 'full' : undefined
  return { ...dimensions(aspect, edge, z ? 16 : 8), quality }
}
