import Fuse from 'fuse.js'

// Keep directions as editable sentences. Both local and hosted video routes
// can use the same draft without sending provider-specific control tokens.
const categories = {
  Camera: {
    Movement: [
      ['Closer', 'The camera moves slowly toward the subject.', 'Push in', 'zoom dolly forward'],
      ['Reveal', 'The camera pulls back to reveal the surroundings.', 'Pull back', 'zoom out dolly'],
      ['Follow right', 'The camera pans steadily to the right.', 'Pan right'],
      ['Follow left', 'The camera pans steadily to the left.', 'Pan left'],
      ['Look up', 'The camera tilts upward from the ground.', 'Tilt up'],
      ['Look down', 'The camera tilts down from above.', 'Tilt down'],
      ['Locked frame', 'The camera stays completely still on a tripod.', 'Still'],
    ],
    Framing: [
      ['Up close', 'Frame a tight close-up with the subject filling the shot.'],
      ['From below', 'Frame the subject from a low angle near the ground.'],
      ['High overhead', 'Look straight down at the scene from above.'],
      ['Wide view', 'Show the whole setting in a wide establishing shot.'],
    ],
    Lens: [
      ['Soft distance', 'A shallow focus leaves soft circles of light behind the subject.'],
      ['Edge to edge', 'Keep both nearby details and the distant background in sharp focus.'],
      ['Wide lens', 'A wide-angle lens exaggerates the distance between near and far objects.'],
    ],
  },
  Scene: {
    Style: [
      ['On location', 'Film a candid documentary scene with natural textures.'],
      ['Cut paper', 'Build the world from layers of hand-cut paper with visible fibers.'],
      ['Ink wash', 'Use flowing ink outlines and delicate watercolor washes.'],
    ],
    Structure: [
      ['Single take', 'Let the action unfold continuously in one unbroken shot.'],
      ['Two beats', 'Begin with a small detail, then cut to the entire scene.'],
    ],
    Performance: [
      ['Almost still', 'Use small, unhurried gestures and quiet pauses.'],
      ['Burst of energy', 'Build from a pause to a sudden burst of quick, expressive movement.'],
    ],
    Lighting: [
      ['Side window', 'Soft window light falls across the scene from the left.'],
      ['Evening rim', 'Low backlight outlines the subject against a darker background.'],
      ['Hard noon', 'Bright overhead sunlight casts short, sharply defined shadows.'],
    ],
  },
  Color: {
    Palette: [
      ['Embers', 'Use warm amber, burnt orange and deep brick reds.', null, 'sunset', '#582521 #cb562e #ffcb71'],
      ['Harbor', 'Use cool slate blues, sea green and pale mist.', null, 'ocean', '#344f72 #599692 #c9e3df'],
      ['Orchard', 'Use muted leaf green, pear yellow and cream.', null, 'garden', '#435d37 #c1c861 #ffeeca'],
      ['Night market', 'Pair inky blue shadows with bright pink and violet neon.', null, 'city', '#141f4b #d4439b #994cff'],
      ['Silver print', 'Use black and white with a broad range of silver grays.', null, 'monochrome', '#1b1b1b #828282 #fefefe'],
    ],
    Contrast: [
      ['Powder', 'Use gentle contrast with lifted shadows and soft highlights.'],
      ['Bold shadows', 'Use high contrast with strong blacks and bright highlights.'],
    ],
  },
}

export const cues = Object.entries(categories).flatMap(([category, groups]) =>
  Object.entries(groups).flatMap(([group, entries]) =>
    entries.map(([name, text, move, keywords, palette]) => ({
      name, text, move, keywords, palette, group, category,
    })),
  ),
)
const index = new Fuse(cues, {
  keys: ['name', 'group', 'category', 'move', 'keywords', 'text'],
  useTokenSearch: true,
  tokenMatch: 'all',
  threshold: 0.28,
  ignoreLocation: true,
})
export function searchCues(query, category) {
  return query.trim()
    ? index.search(query.trim()).map(({ item }) => item)
    : cues.filter((cue) => cue.category === category)
}

const lines = new Map(cues.map((cue) => [cue.text, cue]))
export function tagsFor(text) {
  return [...new Set(text.split('\n').map((line) => lines.get(line.trim())?.name).filter(Boolean))]
}
export function withCue(text, cue, remove = false) {
  const keep = text.split('\n').filter((line) => {
    const other = lines.get(line.trim())
    return remove ? other !== cue : other?.group !== cue.group
  })
  if (!remove) keep.push(cue.text)
  return keep.join('\n').trim()
}
const references = {
  start: 'the subject in the starting picture',
  middle: 'the subject in the middle picture',
  end: 'the subject in the ending picture',
}

export function resolveVideoPrompt(text, frames) {
  const resolved = text.trim().replace(/(?<![\p{L}\p{N}_.+-])@([\w-]*)/gu, (token, name) => {
    const key = name.toLowerCase()
    if (!Object.keys(frames).length)
      throw Error('This option uses words only. Remove ' + token + ' or attach the picture in Local video.')
    if (!Object.hasOwn(references, key) || !frames[key])
      throw Error('No picture matches ' + token + '. Attach it or remove the mention.')
    return references[key]
  })
  if (resolved.length > 2000) throw Error('Shorten the description to leave room for picture names.')
  return resolved
}
