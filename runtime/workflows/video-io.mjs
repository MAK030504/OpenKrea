import { randomUUID } from 'node:crypto'
import { comfyOrigin } from '../transport.mjs'

export function frameBlob(value) {
  const match =
    typeof value === 'string' && /^data:image\/(png|jpeg|webp);base64,([a-zA-Z0-9+/=]+)$/.exec(value)
  if (!match || match[2].length > 6 * 1024 * 1024)
    throw Error('Use PNG, JPEG or WebP frames of at most 4 MiB each.')
  const bytes = Buffer.from(match[2], 'base64')
  if (bytes.length > 4 * 1024 * 1024) throw Error('Use at most 4 MiB per frame.')
  const valid =
    match[1] === 'png'
      ? bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))
      : match[1] === 'jpeg'
        ? bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255
        : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
  if (!valid) throw Error('Frame type does not match file.')
  const body = new FormData()
  body.append('image', new Blob([bytes], { type: 'image/' + match[1] }), randomUUID() + '.' + match[1])
  return body
}
export async function readVideo(file) {
  const res = await fetch(
    comfyOrigin +
      '/view?' +
      new URLSearchParams({ filename: file.filename, subfolder: file.subfolder || '', type: 'output' }),
    { redirect: 'error', signal: AbortSignal.timeout(90000) },
  )
  if (
    !res.ok ||
    !['video/mp4', 'application/octet-stream'].includes(res.headers.get('content-type')?.split(';')[0])
  )
    throw Error('Fetch the MP4 in ComfyUI instead.')
  let bytes = 0
  const chunks = []
  for await (const chunk of res.body) {
    bytes += chunk.length
    if (bytes > 48 * 1024 * 1024) throw Error('Video exceeds 48 MiB. Open the saved file in ComfyUI.')
    chunks.push(chunk)
  }
  const buffer = Buffer.concat(chunks)
  if (buffer.toString('ascii', 4, 8) !== 'ftyp') throw Error('Unexpected video format.')
  return 'data:video/mp4;base64,' + buffer.toString('base64')
}

// The browser supplies a bounded stereo PCM track, already mixed to the clip
// duration. ComfyUI's upload endpoint accepts audio under the same form key.
export function soundBlob(value, seconds) {
  const bad = 'Choose a short audio file or make the voice again.'
  const frames = (seconds * 16 + 1) * 3000
  if (typeof value !== 'string' || value.length > 1_400_000) throw Error(bad)
  const match = /^data:audio\/wav;base64,([a-zA-Z0-9+/]+={0,2})$/.exec(value)
  if (!match) throw Error(bad)
  const data = Buffer.from(match[1], 'base64')
  if (data.length !== 44 + frames * 4 || data.toString('ascii', 0, 4) !== 'RIFF' ||
    data.readUInt32LE(4) !== data.length - 8 || data.toString('ascii', 8, 16) !== 'WAVEfmt ' ||
    data.readUInt32LE(16) !== 16 || data.readUInt16LE(20) !== 1 || data.readUInt16LE(22) !== 2 ||
    data.readUInt32LE(24) !== 48000 || data.readUInt32LE(28) !== 192000 ||
    data.readUInt16LE(32) !== 4 || data.readUInt16LE(34) !== 16 ||
    data.toString('ascii', 36, 40) !== 'data' || data.readUInt32LE(40) !== frames * 4)
    throw Error(bad)
  const body = new FormData()
  body.append('image', new Blob([data], { type: 'audio/wav' }), randomUUID() + '.wav')
  return body
}
