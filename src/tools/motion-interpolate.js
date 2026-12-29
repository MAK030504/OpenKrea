import { encodeFrames, fps } from './media-export.js'
import { readMovie } from './movie-reader.js'
import { paidStep } from './graph-queue.js'

// Make only the silent frames needed by RIFE. Keep a receipt, draft and
// returned video per frozen queue item, so poll/download/encoding retries
// do not repeat a paid submission or upload the user's audio.
export function interpolator(runner, frames) {
  const cache = new Map()
  let draft, video
  return async ({ signal, progress, canvas, total, draw, format, audio }) => {
    if (!video) {
      if (!runner.hostedReady('fal')) throw Error('Connect fal in Export, then retry this render.')
      draft ??= await encodeFrames({
        signal, canvas, total, draw, format: 'webm', frameRate: fps / (1 + frames),
        progress: (p) => progress('Preparing silent video · ' + p + '%'),
      })
      signal.throwIfAborted()
      video = await paidStep({
        n: { type: 'interpolate', value: 'fal-ai/rife/video', id: 'Motion', frames },
        inputs: [draft], runner, signal, note: progress, cache,
      })
      draft = undefined
    }
    signal.throwIfAborted()
    const reader = await readMovie(video, signal)
    try {
      if (Math.abs(reader.duration - total) > 0.25)
        throw Error('The generated video has an unexpected duration. Check the job in fal.')
      const ctx = canvas.getContext('2d')
      return await encodeFrames({
        signal, canvas, total, format, audio,
        progress: (p) => progress('Finishing video · ' + p + '%'),
        draw: async (time) => {
          const frame = await reader.seek(Math.min(time, Math.max(0, reader.duration - 1 / (2 * fps))))
          ctx.drawImage(frame, 0, 0, canvas.width, canvas.height)
        },
      })
    } finally {
      reader.close()
    }
  }
}
