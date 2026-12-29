// MediaRecorder preserves browser microphone permission and releases tracks on navigation.
export async function recordBrief(signal, ready) {
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
    throw Error('Choose an audio file or use a browser with microphone recording.')
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    .catch(() => { throw Error('Allow microphone access or choose an audio file.') })
  let timer
  try {
    signal.throwIfAborted()
    const recorder = new MediaRecorder(stream)
    const stop = () => { if (recorder.state !== 'inactive') recorder.stop() }
    const chunks = []
    return await new Promise((resolve, reject) => {
      recorder.ondataavailable = (event) => chunks.push(event.data)
      recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType }))
      recorder.onerror = () => reject(Error('Try recording again.'))
      signal.addEventListener('abort', stop, { once: true })
      recorder.start()
      timer = setTimeout(stop, 28000)
      ready(stop)
    })
  } finally {
    clearTimeout(timer)
    stream.getTracks().forEach((track) => track.stop())
  }
}

export async function samples(blob) {
  if (!blob.size || blob.size > 12 * 1024 * 1024) throw Error('Choose up to 30 seconds, under 12 MB.')
  const audio = new OfflineAudioContext(1, 1, 16000)
  const decoded = await audio.decodeAudioData(await blob.arrayBuffer())
    .catch(() => { throw Error('Choose a supported recording, such as WAV or MP3.') })
  if (decoded.duration > 30) throw Error('Choose a recording of up to 30 seconds.')
  const mono = decoded.getChannelData(0)
  if (!mono.some((sample) => Math.abs(sample) > 0.002)) throw Error('No speech heard. Check your microphone.')
  return mono
}
