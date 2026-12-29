// Shared by the shot planner and paired app. Time ranges are directions in
// the prompt. Seedance makes one clip with a single overall duration.
export const draftLifetime = 14 * 24 * 60 * 60 * 1000
export const shotRatios = ['16:9', '9:16', '1:1', '21:9', '4:3', '3:4']
export function planShots(shots, extend = false) {
  if (!Array.isArray(shots) || !shots.length || shots.length > 30)
    throw Error('Use between 1 and 30 shots.')
  let seconds = 0
  const lines = shots.map((shot, i) => {
    if (typeof shot?.text !== 'string' || !shot.text.trim())
      throw Error('Describe shot ' + (i + 1) + '.')
    if (!Number.isInteger(shot.seconds) || shot.seconds < 1 || shot.seconds > 30)
      throw Error('Use whole seconds from 1 to 30 for each shot.')
    if (/@(?:start|middle|end)\b/i.test(shot.text))
      throw Error('Remove the picture tags or use Local video to set keyframes.')
    const start = seconds
    seconds += shot.seconds
    return shots.length > 1 ? `[${start}s–${seconds}s] ${shot.text.trim()}` : shot.text.trim()
  })
  if (seconds < 4 || seconds > 30) throw Error('The shots must add up to 4–30 seconds.')
  const prefix = extend ? 'Continue from the end of @Video1, matching motion and lighting. ' : ''
  const prompt = prefix + lines.join('\nCut to ')
  if (prompt.length > 2000) throw Error('Shorten the directions to fit 2,000 characters including timings.')
  return { prompt, duration: String(seconds) }
}

export function canFinish({ draftId, startedAt }, now = Date.now()) {
  return typeof draftId === 'string' && !!draftId.trim() && draftId.length <= 8192 &&
    Number.isSafeInteger(startedAt) && startedAt > 0 && startedAt <= now && now < startedAt + draftLifetime
}
