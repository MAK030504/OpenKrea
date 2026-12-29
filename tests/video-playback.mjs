// This function runs in the browser on the original, unmodified video element.
// Sample decoded frames at playback speed so a static or blank clip cannot pass.
export async function measurePlayback(player) {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 36
  const context = canvas.getContext('2d', { willReadFrequently: true })
  let samples = 0,
    first,
    motion = 0,
    contrast = 0,
    request
  const sample = () => {
    context.drawImage(player, 0, 0, canvas.width, canvas.height)
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data
    first ??= data
    let difference = 0,
      low = 255,
      high = 0
    for (let i = 0; i < data.length; i += 4) {
      for (let c = i; c < i + 3; c++) difference += Math.abs(data[c] - first[c])
      const brightness = (data[i] + data[i + 1] + data[i + 2]) / 3
      low = Math.min(low, brightness)
      high = Math.max(high, brightness)
    }
    motion = Math.max(motion, difference / (canvas.width * canvas.height * 3))
    contrast = Math.max(contrast, high - low)
    samples++
    request = player.requestVideoFrameCallback(sample)
  }
  request = player.requestVideoFrameCallback(sample)
  let timer
  try {
    await new Promise((resolve, reject) => {
      timer = setTimeout(() => reject(Error('The video did not play.')), 15000)
      player.onended = resolve
      player.onerror = () => reject(Error('Unable to decode this MP4.'))
      player.play().catch(reject)
    })
  } finally {
    player.cancelVideoFrameCallback(request)
    clearTimeout(timer)
    player.onended = player.onerror = null
  }
  return {
    duration: player.duration,
    width: player.videoWidth,
    height: player.videoHeight,
    samples,
    motion,
    contrast,
  }
}

export async function sample(page) {
  return page.evaluate(async () => {
    // A browser-encoded test clip for exercising MP4 handling. This test never invokes a model.
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 288
    const ctx = c.getContext('2d')
    const stream = c.captureStream(24)
    const recorder = new MediaRecorder(stream, { mimeType: 'video/mp4' })
    const chunks = []
    recorder.ondataavailable = (e) => chunks.push(e.data)
    const done = new Promise((resolve) => (recorder.onstop = resolve))
    recorder.start()
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 ? '#243d80' : '#6184da'
      ctx.fillRect(0, 0, 512, 288)
      await new Promise((resolve) => setTimeout(resolve, 70))
    }
    recorder.stop()
    await done
    stream.getTracks().forEach((track) => track.stop())
    const reader = new FileReader()
    const read = new Promise((resolve) => (reader.onload = () => resolve(reader.result)))
    reader.readAsDataURL(new Blob(chunks, { type: 'video/mp4' }))
    return read
  })
}
