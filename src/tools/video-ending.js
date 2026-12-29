import { readMovie } from './movie-reader.js'
import { surface } from './references.js'
import { encodeFrames } from './media-export.js'

// The local route passes one decoded still directly to Wan's first keyframe.
export async function lastPicture(blob, signal) {
  const movie = await readMovie(blob, signal)
  try {
    const frame = await movie.seek(Math.max(0, movie.duration - 1 / 120))
    const canvas = surface(frame.videoWidth, frame.videoHeight)
    canvas.getContext('2d').drawImage(frame, 0, 0)
    return canvas.toDataURL('image/png')
  } finally {
    movie.close()
  }
}

// The native extension endpoint needs at least 300 pixels per side and
// 24–60 fps. Normalize local 16 fps clips and larger uploads alike with
// the editor's mp4-muxer pipeline. Never send the original or its audio.
export async function endingVideo(blob, signal, progress) {
  const movie = await readMovie(blob, signal)
  try {
    if (movie.duration < 1.8 || movie.duration > 120)
      throw Error('Choose a source clip lasting 1.8 seconds to 2 minutes.')
    const { videoWidth: w, videoHeight: h } = movie.video
    if (w / h < 0.4 || w / h > 2.5)
      throw Error('Choose a less narrow clip or crop the video first.')
    const scale = 400 / Math.min(w, h)
    const canvas = surface(2 * Math.round(w * scale / 2), 2 * Math.round(h * scale / 2))
    const ctx = canvas.getContext('2d')
    const total = Math.min(movie.duration, 30)
    const start = movie.duration - total
    const output = await encodeFrames({
      canvas, total, signal, progress, format: 'mp4',
      async draw(time) {
        ctx.drawImage(await movie.seek(start + time), 0, 0, canvas.width, canvas.height)
      },
    })
    if (output.size > 11_000_000) throw Error('Trim the ending to a shorter clip and try again.')
    return await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(Error('Could not prepare this clip. Choose a different file.'))
      reader.onload = () => resolve(reader.result)
      reader.readAsDataURL(output)
    })
  } finally {
    movie.close()
  }
}
