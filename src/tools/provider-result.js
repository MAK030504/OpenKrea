// Validate the file returned by fal before keeping it in this browser.
// The download is separate from job submission and never receives a provider key.
export async function inspectWeights(file) {
  const bytes = new DataView(await file.slice(0, 8).arrayBuffer())
  const length = bytes.byteLength === 8 ? Number(bytes.getBigUint64(0, true)) : 0
  if (!length || length > 16_000_000 || length + 8 >= file.size)
    throw Error('The style file is incomplete.')
  const header = await file.slice(8, 8 + length).text()
  let fields
  try {
    if (header.startsWith('{')) fields = JSON.parse(header)
  } catch {
    throw Error('The style file has a damaged header. Check the original job on fal.')
  }
  // Safetensors indexes every byte exactly once. JSON key order is arbitrary,
  // including for empty tensors sharing an offset with the next tensor.
  const ranges = Object.entries(fields || {}).filter(([key]) => key !== '__metadata__')
    .map(([, tensor]) => tensor?.data_offsets)
  const invalid = Error('The style file is missing its weights. Check the original job on fal.')
  if (ranges.some(range => !Array.isArray(range) || range.length !== 2 ||
      !range.every(Number.isSafeInteger))) throw invalid
  ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let offset = 0
  for (const [start, end] of ranges) {
    if (start !== offset || end < start) throw invalid
    offset = end
  }
  if (offset !== file.size - 8 - length) throw invalid
}

export async function inspectMesh(file) {
  const header = new DataView(await file.slice(0, 20).arrayBuffer())
  if (header.byteLength !== 20 || header.getUint32(0, true) !== 0x46546c67 ||
      header.getUint32(4, true) !== 2 || header.getUint32(8, true) !== file.size ||
      header.getUint32(16, true) !== 0x4e4f534a) throw Error('The 3D file is incomplete.')
  const length = header.getUint32(12, true)
  if (!length || length >= file.size - 20) throw Error('The 3D file has no geometry.')
  const scene = JSON.parse(await file.slice(20, 20 + length).text())
  if (!scene.meshes?.some(mesh => mesh.primitives?.some(p => Number.isInteger(p.attributes?.POSITION))))
    throw Error('The 3D file has no surfaces.')
}

async function playable(file, tag, signal) {
  const player = document.createElement(tag)
  const url = URL.createObjectURL(file)
  const waiting = AbortSignal.any([signal, AbortSignal.timeout(30000)])
  const error = Error('This browser could not play the result.')
  const stop = () => player.onerror?.()
  try {
    waiting.throwIfAborted()
    await new Promise((resolve, reject) => {
      player.onerror = () => reject(error)
      player.onloadeddata = resolve
      waiting.addEventListener('abort', stop, { once: true })
      player.muted = true
      player.preload = 'auto'
      player.src = url
    })
    if (!Number.isFinite(player.duration) || player.duration <= 0 ||
        (tag === 'video' && !(player.videoWidth && player.videoHeight))) throw error
  } finally {
    waiting.removeEventListener('abort', stop)
    player.removeAttribute('src')
    player.load()
    URL.revokeObjectURL(url)
  }
}

const reviewed = new Set(['speech', 'mesh', 'remove', 'train', 'train-video', 'style', 'style-video'])
export function receiptId(receipt) {
  if (typeof receipt?.requestId !== 'string' || !/^[\w-]{1,128}$/.test(receipt.requestId))
    throw Error('No job number came back. Check fal before submitting again.')
  return receipt.requestId
}

export function resultLink(kind, url) {
  return typeof url === 'string' && (reviewed.has(kind)
    ? /^https:\/\/(?:[\w-]+\.)*fal\.media\/[^\s]+$/i.test(url)
    : /^https:\/\//i.test(url))
}

export async function downloadResult(kind, url, signal) {
  if (!resultLink(kind, url)) throw Error('Ask fal for a secure result link.')
  const response = await fetch(url, {
    credentials: 'omit', referrerPolicy: 'no-referrer',
    ...(reviewed.has(kind) && { redirect: 'error' }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(240000)]),
  })
  if (!response.ok) throw Error('The download link may have expired.')
  const file = await response.blob()
  signal.throwIfAborted()
  if (!file.size) throw Error('The downloaded file is empty.')
  if (kind === 'train' || kind === 'train-video') await inspectWeights(file)
  else if (kind === 'mesh') {
    await inspectMesh(file)
    return file.slice(0, file.size, 'model/gltf-binary')
  }
  else if (['style', 'remove', 'references'].includes(kind)) {
    const image = await createImageBitmap(file)
    image.close()
    if (kind === 'remove') {
      const header = new DataView(await file.slice(0, 8).arrayBuffer())
      if (header.byteLength !== 8 || header.getUint32(0) !== 0x89504e47 || header.getUint32(4) !== 0x0d0a1a0a)
        throw Error('The cutout was not a PNG. Check the original result on fal.')
      return file.slice(0, file.size, 'image/png')
    }
  } else await playable(file, kind === 'speech' ? 'audio' : 'video', signal)
  return file
}

export async function saveProviderAttachment(ctx, file, metadata) {
  await ctx.filesReady
  ctx.signal.throwIfAborted()
  const id = crypto.randomUUID()
  const row = {
    id, blobKey: 'attachment-' + id, kind: 'attachment', created: Date.now(), size: file.size,
    mime: file.type, ...metadata,
  }
  await ctx.storeFiles([row, ...ctx.allFiles()], [[row.blobKey, file]])
}

export function resultName(kind, blob) {
  const ext = { 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mpeg': 'mp3', 'audio/mp3': 'mp3',
    'audio/ogg': 'ogg', 'audio/mp4': 'm4a', 'image/jpeg': 'jpg', 'image/webp': 'webp',
    'video/webm': 'webm', 'video/quicktime': 'mov' }[blob.type]
  return kind + '.' + ({ train: 'safetensors', mesh: 'glb' }[kind] || ext ||
    { style: 'png', references: 'png', remove: 'png', speech: 'wav' }[kind] || 'mp4')
}
