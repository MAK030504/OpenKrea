// Only request public-looking HTTPS names. This is a client-side guard, not DNS resolution.
export function siteURL(input, base) {
  let url
  try {
    url = new URL(input, base)
  } catch {
    throw Error('Enter a complete HTTPS website address.')
  }
  if (
    url.protocol !== 'https:' ||
    url.port ||
    url.username ||
    url.password ||
    !/^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]+$/i.test(url.hostname) ||
    /\.(?:local|localhost|lan|home|internal|localdomain|arpa|onion)$/i.test(url.hostname)
  )
    throw Error('Use a public HTTPS hostname without credentials or a custom port.')
  url.hash = ''
  return url.href
}

export const htmlLimit = 2_000_000

export async function readResource(url, logo, signal) {
  const limit = logo ? 4_000_000 : htmlLimit
  const control = new AbortController()
  try {
    const response = await fetch(siteURL(url), {
      mode: 'cors',
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.any([signal, control.signal, AbortSignal.timeout(12000)]),
    })
    if (!response.ok || !response.body)
      throw Error('Website returned HTTP ' + response.status + '.')
    const mime = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
    if (
      logo
        ? !['image/jpeg', 'image/png', 'image/webp'].includes(mime)
        : !['text/html', 'application/xhtml+xml'].includes(mime)
    )
      throw Error(logo ? 'Use a PNG, JPEG or WebP logo.' : 'This address did not return HTML.')
    if (Number(response.headers.get('Content-Length')) > limit)
      throw Error('File exceeds ' + limit / 1e6 + ' MB.')
    const reader = response.body.getReader(),
      chunks = []
    let size = 0
    while (true) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.length
      if (size > limit) throw Error('File exceeds ' + limit / 1e6 + ' MB.')
      chunks.push(value)
    }
    return new Blob(chunks, { type: mime })
  } finally {
    control.abort()
  }
}

export async function logoPng(blob) {
  // Ignore image markup and re-encode raster bytes before display or storage.
  const bytes = new Uint8Array(await blob.slice(0, 12).arrayBuffer())
  if (!(
    [137, 80, 78, 71, 13, 10, 26, 10].every((v, i) => bytes[i] === v) ||
    [255, 216, 255].every((v, i) => bytes[i] === v) ||
    (String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
      String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP')
  ))
    throw Error('Use a PNG, JPEG or WebP logo.')
  const image = await createImageBitmap(blob)
  try {
    const c = document.createElement('canvas')
    const scale = Math.min(1, 1024 / Math.max(image.width, image.height))
    c.width = Math.max(1, Math.round(image.width * scale))
    c.height = Math.max(1, Math.round(image.height * scale))
    c.getContext('2d').drawImage(image, 0, 0, c.width, c.height)
    return c.toDataURL()
  } finally {
    image.close()
  }
}
