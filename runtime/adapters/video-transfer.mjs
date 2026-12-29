import { lipSettings } from './direct-controls.mjs'
// Each entry is a fixed fal-js queue operation. See /models/<id>/api on fal.ai.
// Files stay as File/Blob values until the SDK uploads them after consent.
export const transferEndpoints = Object.freeze({
  recast: 'fal-ai/kling-video/o1/video-to-video/edit',
  'recast-standard': 'fal-ai/kling-video/o3/standard/video-to-video/edit',
  'recast-pro': 'fal-ai/kling-video/o3/pro/video-to-video/edit',
  'recast-4k': 'fal-ai/kling-video/o3/4k/video-to-video/edit',
  'portrait-audio': 'veed/fabric-1.0',
  'portrait-script': 'veed/fabric-1.0/text',
  lipsync: 'fal-ai/sync-lipsync/v2',
  'motion-transfer': 'fal-ai/kling-video/v2.6/pro/motion-control',
})

export function transferInput(request, dataFile) {
  const {
    kind, rights, video, audio, people, prompt = '', keepSound = request.keepAudio ?? true, orientation = 'video',
    syncMode = request.sync ?? 'cut_off',
  } = request
  if (rights !== true) throw Error('Confirm permission for all faces and voices in the clip.')
  let total = 0
  function upload(data, pattern) {
    const file = dataFile(data, pattern)
    total += file.size
    if (total > 11_000_000) throw Error('Choose files that add up to 11 MB or less.')
    return file
  }
  if (kind === 'portrait-audio' || kind === 'portrait-script') {
    const { resolution, text, voiceDescription = '' } = request
    if (!['480p', '720p'].includes(resolution)) throw Error('Choose an output size.')
    const image_url = upload(request.photo, /^data:image\/(?:png|jpeg|webp);base64,/)
    if (kind === 'portrait-audio')
      return { image_url, resolution, audio_url: upload(audio, /^data:audio\/(?:wav|mpeg|mp4|ogg|aac);base64,/) }
    if (typeof text !== 'string' || !text.trim() || text.length > 2000 ||
        typeof voiceDescription !== 'string' || voiceDescription.length > 500)
      throw Error('Check the script and voice description.')
    return { image_url, resolution, text: text.trim(),
      ...(voiceDescription.trim() && { voice_description: voiceDescription.trim() }) }
  }
  const video_url = upload(
    video,
    kind === 'lipsync'
      ? /^data:video\/(?:mp4|quicktime|webm);base64,/
      : /^data:video\/(?:mp4|quicktime);base64,/,
  )
  const input = { video_url, enable_safety_checker: true }
  if (kind === 'lipsync') {
    return {
      ...input,
      audio_url: upload(audio, /^data:audio\/(?:wav|mpeg|mp4|ogg|aac);base64,/),
      ...lipSettings({ lipModel: request.lipModel, sync: syncMode }),
    }
  }
  if (typeof keepSound !== 'boolean') throw Error('Choose whether to keep the video sound.')
  if (!Array.isArray(people) || !people.length || people.length > 4)
    throw Error('Choose one to four reference pictures.')
  if (typeof prompt !== 'string' || prompt.length > 1000) throw Error('Use up to 1,000 extra characters.')
  const images = people.map((person) => {
    if (person?.rights !== true) throw Error('Confirm permission for every reference picture.')
    return upload(person.image, /^data:image\/(?:png|jpeg|webp);base64,/)
  })
  if (kind === 'motion-transfer') {
    if (images.length !== 1 || !['video', 'image'].includes(orientation))
      throw Error('Choose one character and a direction to follow.')
    return {
      ...input,
      image_url: images[0],
      character_orientation: orientation,
      keep_original_sound: keepSound,
      ...(prompt.trim() && { prompt: prompt.trim() }),
    }
  }
  // Identical target labels group multiple angles of one person in a single instruction.
  const targets = new Map()
  people.forEach(({ target }, index) => {
    if (typeof target !== 'string' || !target.trim() || target.length > 300)
      throw Error('Describe what to replace in up to 300 characters.')
    const label = target.trim()
    if (!targets.has(label)) targets.set(label, [])
    targets.get(label).push('@Image' + (index + 1))
  })
  const lines = Array.from(targets, ([label, tags]) => 'Replace ' + label + ' using ' + tags.join(' and ') + '.')
  lines.push('Preserve the original cuts, timing, movements and camera angles.', prompt.trim())
  if (kind.startsWith('recast-')) lines.unshift('Edit @Video1.')
  const instruction = lines.join(' ').trim()
  if (instruction.length > 2500) throw Error('Shorten the descriptions or directions and try again.')
  return { ...input, image_urls: images, prompt: instruction, keep_audio: keepSound }
}
