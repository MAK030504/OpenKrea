import {
  AudioBufferSource,
  canEncodeAudio,
  CanvasSource,
  Output,
  BufferTarget,
  WebMOutputFormat,
  Mp4OutputFormat,
} from 'mediabunny'

export const cameras = {
  'Push in': [100, 130, 50, 50, 50, 50],
  'Pull back': [130, 100, 50, 50, 50, 50],
  'Pan right': [128, 128, 0, 50, 100, 50],
  'Pan left': [128, 128, 100, 50, 0, 50],
  'Tilt up': [128, 128, 50, 100, 50, 0],
  'Tilt down': [128, 128, 50, 0, 50, 100],
  Still: [100, 100, 50, 50, 50, 50],
}
export const fps = 24
export function shot(src, move = 'Push in') {
  return { src, move, seconds: 3, transition: 'Dissolve', caption: '', camera: [...cameras[move]] }
}
export function dimensions(ratio, edge) {
  if (ratio === '1:1') return [edge, edge]
  const long = Math.round((edge * 8) / 9) * 2
  return ratio === '16:9' ? [long, edge] : [edge, long]
}
export function locate(shots, time) {
  let index = 0
  while (index < shots.length - 1 && time >= shots[index].seconds) time -= shots[index++].seconds
  const current = shots[index]
  return {
    index,
    progress: Math.min(1, Math.max(0, time / current.seconds)),
    blend:
      index === shots.length - 1 || current.transition === 'Cut'
        ? 0
        : Math.min(1, Math.max(0, (time - current.seconds + 0.5) * 2)),
  }
}
export function drawSequence(canvas, shots, images, time) {
  const { width: w, height: h } = canvas
  const ctx = canvas.getContext('2d')
  const { index, progress, blend } = locate(shots, time)
  function paint(current, t) {
    const picture = images.get(current.src)
    const [start, end, x, y, u, v] = current.camera
    const ease = t * t * (3 - 2 * t)
    const lerp = (a, b) => (a + ease * (b - a)) / 100
    const zoom = Math.max(w / picture.width, h / picture.height) * lerp(start, end)
    const width = w / zoom,
      height = h / zoom
    if (ctx.globalAlpha === 1) {
      ctx.fillStyle = '#111'
      ctx.fillRect(0, 0, w, h)
    }
    ctx.drawImage(
      picture,
      (picture.width - width) * lerp(x, u),
      (picture.height - height) * lerp(y, v),
      width,
      height,
      0,
      0,
      w,
      h,
    )
    if (current.caption) {
      ctx.save()
      ctx.fillStyle = '#fff'
      ctx.textAlign = 'center'
      ctx.font = '650 ' + Math.min(w, h) * 0.078 + 'px "Inter Variable", sans-serif'
      ctx.shadowColor = '#000'
      ctx.shadowBlur = w * 0.009
      ctx.fillText(current.caption, w / 2, h * 0.85, w * 0.89)
      ctx.restore()
    }
  }
  paint(shots[index], progress)
  if (blend > 0) {
    ctx.save()
    if (shots[index].transition === 'Wipe') {
      ctx.beginPath()
      ctx.rect(0, 0, w * blend, h)
      ctx.clip()
    } else ctx.globalAlpha = blend
    paint(shots[index + 1], 0)
    ctx.restore()
  }
}
export async function encodeSequence({ canvas, shots, images, total, format, signal, progress }) {
  return encodeFrames({
    canvas,
    total,
    format,
    signal,
    progress,
    draw: (time) => drawSequence(canvas, shots, images, time),
  })
}

export async function encodeFrames({ canvas, total, format, signal, progress, draw, audio }) {
  if (typeof VideoEncoder === 'undefined')
    throw Error('Video encoding needs WebCodecs. Try a current version of Chrome.')
  signal.throwIfAborted()
  const webm = format === 'webm'
  const output = new Output({
    format: webm ? new WebMOutputFormat() : new Mp4OutputFormat(),
    target: new BufferTarget(),
  })
  const source = new CanvasSource(canvas, {
    codec: webm ? 'vp9' : 'avc',
    bitrate: Math.max(1000000, canvas.width * canvas.height * 4),
  })
  output.addVideoTrack(source, { frameRate: fps })
  let soundtrack
  if (audio) {
    const codec = webm ? 'opus' : 'aac'
    const bitrate = 128000
    if (
      !(await canEncodeAudio(codec, {
        sampleRate: audio.sampleRate,
        numberOfChannels: audio.numberOfChannels,
        bitrate,
      }))
    ) {
      throw Error(
        (webm ? 'Opus' : 'AAC') +
          ' audio encoding is unavailable. Choose ' +
          (webm ? 'MP4' : 'WebM') +
          ' or uncheck Include audio.',
      )
    }
    soundtrack = new AudioBufferSource({ codec, bitrate })
    output.addAudioTrack(soundtrack)
  }
  async function video() {
    for (let f = 0; f < total * fps; f++) {
      signal.throwIfAborted()
      draw(f / fps)
      await source.add(f / fps, 1 / fps, { keyFrame: f % 48 === 0 })
      if (f % 6 === 0) progress(Math.floor(((f + 1) * 100) / (total * fps)))
    }
  }
  try {
    signal.throwIfAborted()
    await output.start()
    // WebM and MP4 interleave packets. Keep both encoders draining concurrently.
    await Promise.all([video(), soundtrack?.add(audio)])
    signal.throwIfAborted()
    await output.finalize()
    return new Blob([output.target.buffer], { type: webm ? 'video/webm' : 'video/mp4' })
  } catch (e) {
    await output.cancel().catch(() => {})
    throw e
  }
}
