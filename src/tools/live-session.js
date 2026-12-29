// One Odyssey stream keeps the scene between direction changes. Each interaction
// waits for its acknowledgement because the SDK has a single pending resolver.
export async function startSession({ signal, request, prompt, portrait, image, status, end, warn, Client }) {
  const credentials = await request(true, signal)
  signal.throwIfAborted()
  if (!credentials.sessionToken)
    throw Error('Reopen Start with provider and choose Odyssey for live video.')
  if (image && !credentials.capabilities?.image_to_video)
    throw Error('This session cannot use a picture. Try starting with text only.')
  Client ??= (await import('@odysseyml/odyssey')).Odyssey
  signal.throwIfAborted()
  const client = new Client()
  let started = false
  let sending = false
  const finish = (message) => {
    if (!signal.aborted) end(message)
  }
  let closed
  async function close() {
    let timer
    try {
      // Keep the connection open for the provider's acknowledgement. If it
      // never arrives, release local resources and flag the uncertain charge.
      if (started) await Promise.race([
        client.endStream(),
        new Promise((_, reject) => { timer = setTimeout(reject, 5000) }),
      ])
    } catch {
      warn?.('Odyssey did not confirm the stop. Check your account before starting another session.')
    } finally {
      clearTimeout(timer)
      client.disconnect()
    }
  }
  signal.addEventListener('abort', () => { closed = close() }, { once: true })
  const stream = await client.connectWithCredentials(credentials, {
    onDisconnected: () => finish('The connection closed.'),
    onStreamEnded: () => {
      started = false
      finish('The stream ended.')
    },
    onStreamError: () => finish('Generation stopped. Check your plan and connection.'),
    onError: (_, fatal) => {
      if (fatal) finish('The connection failed. Check your plan and connection.')
    },
    onStatusChange: (state) => {
      if (!signal.aborted && state === 'reconnecting') status('Reconnecting…')
    },
  })
  signal.throwIfAborted()
  status('Generating the first frame…')
  await client.startStream({ prompt, portrait, image, broadcast: false })
  signal.throwIfAborted()
  started = true
  return {
    stream,
    get closed() { return closed },
    async direct(text) {
      signal.throwIfAborted()
      if (!text.trim() || sending) throw Error('Wait for the current direction.')
      sending = true
      try {
        await client.interact({ prompt: text.trim() })
        signal.throwIfAborted()
      } finally {
        sending = false
      }
    },
  }
}

// Adapted from webrtc/samples getusermedia/record, BSD-3-Clause. Only use
// the remote video track. Do not request a camera or microphone to record.
export function recordClip(stream, onError) {
  const video = stream.getVideoTracks().find((track) => track.readyState === 'live')
  if (!video) throw Error('No live video arrived.')
  const mimeType = ['video/webm;codecs=vp8', 'video/webm', 'video/mp4']
    .find((type) => MediaRecorder.isTypeSupported(type))
  if (!mimeType) throw Error('This browser cannot save a clip.')
  const recorder = new MediaRecorder(new MediaStream([video]), { mimeType })
  const recordedBlobs = []
  const done = new Promise((resolve) => {
    recorder.ondataavailable = ({ data }) => {
      if (data?.size) recordedBlobs.push(data)
    }
    recorder.onerror = () => onError('Video recording failed. Try a different browser.')
    recorder.onstop = () => resolve(new Blob(recordedBlobs, { type: mimeType.split(';')[0] }))
  })
  recorder.start(500)
  return () => {
    if (recorder.state !== 'inactive') recorder.stop()
    return done
  }
}
