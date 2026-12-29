import { resolveVideoPrompt } from './video-cues.js'
import { imagineShortcut } from './hosted-images.js'

// Pass drafts in memory. The ImagineArt form owns the model choice, file
// previews, permissions, price review and paid submission.
export function videoDraft(kind, draft) {
  const { source, endImage, middle, audio, video, prompt = '', seconds, ratio } = draft
  if (middle) throw Error('Remove the middle picture to use ImagineArt, or keep it in Local video.')
  if (endImage && !source) throw Error('Add a starting picture to use an ending picture with ImagineArt.')
  const bytes = [source, endImage, audio, video].reduce((sum, file) => {
    if (file instanceof Blob) return sum + file.size
    if (typeof file !== 'string' || !file.startsWith('data:')) return sum
    const payload = file.length - file.indexOf(',') - 1
    return sum + payload * 3 / 4 - (file.endsWith('==') ? 2 : file.endsWith('=') ? 1 : 0)
  }, 0)
  if (bytes > 11 * 1024 ** 2)
    throw Error('Use smaller files totalling up to 11 MiB or open ImagineArt to add a public link.')
  const text = kind === 'video' ? resolveVideoPrompt(prompt, { start: source, end: endImage }) : prompt
  return { kind, source, endImage, video, audio, prompt: text, seconds, ratio }
}

export function imagineChoice(ctx, kind, label, draft) {
  return imagineShortcut(ctx, kind, label, async () => {
    const current = await draft()
    if (current) return videoDraft(kind, current)
  }).row
}
