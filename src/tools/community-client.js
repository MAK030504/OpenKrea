// PocketBase SDK (MIT), public/community/LICENSE.txt. Sessions stay in memory.
import PocketBase, { BaseAuthStore } from 'pocketbase'
import { loadImage, surface } from './references.js'

export function galleryOrigin(input) {
  let url
  try {
    url = new URL(input)
  } catch {}
  if (!url || url.username || url.password || url.pathname !== '/' || url.search || url.hash ||
      (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname))))
    throw Error('Use your gallery’s secure address, without a path or password.')
  return url.origin
}

export function communityClient(address) {
  const origin = galleryOrigin(address)
  const pb = new PocketBase(origin, new BaseAuthStore())
  pb.beforeSend = (url, options) => ({
    url,
    options: { ...options, cache: 'no-store', credentials: 'omit', redirect: 'error' },
  })
  const members = pb.collection('studio_members')
  const posts = pb.collection('studio_posts')
  const grants = pb.collection('studio_grants')
  const member = () => pb.authStore.isValid && pb.authStore.record
  const mine = () => {
    if (!member()) throw Error('Sign in to your gallery first.')
    return member().id
  }
  const filter = (expr, params) => pb.filter(expr, params)
  async function person(handle) {
    if (!/^[a-z0-9_]{3,32}$/.test(handle)) throw Error('Use a gallery name with 3–32 lowercase letters, numbers or underscores.')
    return members.getFirstListItem(filter('handle = {:handle}', { handle }), { fields: 'handle,bio,id' })
  }
  return {
    origin,
    member,
    person,
    cancel: () => pb.cancelAllRequests(),
    logout() {
      pb.cancelAllRequests()
      pb.authStore.clear()
    },
    async signIn(email, password, handle) {
      if (handle !== undefined) await members.create({ email, password, passwordConfirm: password, handle })
      return members.authWithPassword(email, password)
    },
    async updateBio(bio) {
      const updated = await members.update(mine(), { bio })
      pb.authStore.save(pb.authStore.token, updated)
    },
    list({ page, query, artist, category }) {
      const rules = []
      if (query) rules.push('(title ~ {:term} || owner.handle ~ {:term})')
      if (artist) rules.push('owner = {:artist}')
      if (category === 'featured') rules.push('featured = true')
      else if (category) rules.push('category = {:category}')
      return posts.getList(page, 12, {
        filter: filter(rules.join(' && '), { term: query, artist, category }),
        expand: 'owner', sort: '-featured,-created,-id',
      })
    },
    url: (row, file, thumb) => pb.files.getURL(row, file, thumb ? { thumb: '400x400' } : {}),
    publish(title, category, pictures) {
      return posts.create({ title, owner: mine(), category, pictures })
    },
    unpublish: (id) => posts.delete(id),
    shares(page, sent) {
      return grants.getList(page, 12, {
        filter: filter((sent ? 'owner' : 'viewer') + ' = {:id}', { id: mine() }),
        expand: 'owner,viewer', sort: '-created,-id',
      })
    },
    grant(viewer, title, attachment) {
      if (viewer === mine()) throw Error('Choose a different member.')
      return grants.create({ viewer, title, owner: mine(), attachment })
    },
    revoke: (id) => grants.delete(id),
    async download(id, signal) {
      // Always ask the server again, even if this row is still in the inbox.
      const row = await grants.getOne(id)
      const token = await pb.files.getToken()
      const url = pb.files.getURL(row, row.attachment, { token })
      const response = await fetch(url, {
        signal, cache: 'no-store', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
      })
      if (!response.ok) throw Error('This file is no longer shared. Refresh the list.')
      return response.blob()
    },
  }
}

// Export just the rendered pixels. No EXIF, private prompts, local identifiers,
// reference images or source file names are submitted as part of a post.
export async function pictureForPost(row, index, signal) {
  const image = await loadImage(row.src)
  signal.throwIfAborted()
  const scale = Math.min(1, 2048 / Math.max(image.width, image.height))
  const canvas = surface(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)))
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.94))
  if (!blob || blob.size > 8000000) throw Error('Choose a smaller picture and retry.')
  return new File([blob], 'frame-' + index + '.' + blob.type.split('/')[1], { type: blob.type })
}

export async function pictureFromPost(url, signal) {
  const response = await fetch(url, { credentials: 'omit', redirect: 'error', signal })
  if (!response.ok || Number(response.headers.get('content-length')) > 8000000)
    throw Error('This picture is unavailable or too large. Refresh the gallery.')
  const blob = await response.blob()
  if (!/^image\/(png|jpeg|webp)$/.test(blob.type) || blob.size > 8000000)
    throw Error('Choose a PNG, JPEG or WebP picture under 8 MB.')
  const image = await createImageBitmap(blob)
  try {
    if (image.width * image.height > 16777216) throw Error('Choose a smaller picture.')
    const canvas = surface(image.width, image.height)
    canvas.getContext('2d').drawImage(image, 0, 0)
    return canvas.toDataURL('image/webp', 0.96)
  } finally {
    image.close()
  }
}
