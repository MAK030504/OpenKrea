// https://fal.ai/models/fal-ai/video-upscaler/api
// Upload only the rendered interval. Do not accept remote video URLs here.
export const restorationEndpoint = 'fal-ai/video-upscaler'
export function restorationInput({ video, rights }) {
  if (rights !== true) throw Error('Confirm permission to upload this clip.')
  const match = typeof video === 'string' && /^data:(video\/(?:mp4|webm));base64,/.exec(video)
  if (!match) throw Error('Choose an MP4 or WebM render.')
  const base64 = video.slice(match[0].length)
  const data = Buffer.from(base64, 'base64')
  if (!data.length || data.length > 11000000 || data.toString('base64') !== base64)
    throw Error('Use a readable clip up to 11 MB. Try a shorter trim.')
  return { video_url: new Blob([data], { type: match[1] }), scale: 2, enable_safety_checker: true }
}
