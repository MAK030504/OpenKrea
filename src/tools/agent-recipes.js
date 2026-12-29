import { portableGraph } from './pipeline.js'
import { abilities, permission } from './agent-space.js'

export const outputs = [
  ['poster', 'Captioned photo'],
  ['print', 'Two-color print'],
  ['cutout', 'Transparent cutout'],
  ['clip', 'Camera clip'],
  ['speech', 'Read aloud · English, 124 MB'],
  ['icon', 'Pixel icon · 36 MB'],
  ['picture', 'Local image · model setup required'],
]
export function recommendation(text, photo) {
  if (/\b(voice|speech|narration|read aloud)\b/i.test(text)) return 'speech'
  if (photo) {
    if (/\b(video|clip|move|zoom|pan)\b/i.test(text)) return 'clip'
    if (/\b(background|cutout|cut out)\b/i.test(text)) return 'cutout'
    if (/\b(print|cyanotype)\b/i.test(text)) return 'print'
    return 'poster'
  }
  return /\b(photo|photograph|picture|illustration)\b/i.test(text) ? 'picture' : 'icon'
}
export function plannerPrompt(request, output, photo) {
  const options = outputs.filter(([id]) => photo || ['speech','icon','picture'].includes(id))
  if (output !== 'auto' && !options.some(([id]) => id === output))
    throw Error('Attach a picture before planning this result.')
  const allowed = output === 'auto' ? options.map(([id, description]) => id + ' for ' + description).join(', ') : output
  return 'Choose one action from ' + allowed + '. Return exactly two lines. First line is the action code only. Second is a short English caption, spoken script or visual prompt under 160 characters.\n' +
    (photo ? 'Photo: ' + photo.text + '\n' : '') + request
}
export function parseSuggestion(raw, selected) {
  const [code, ...words] = raw.trim().split(/\r?\n/)
  const action = code.trim().toLowerCase()
  if (!outputs.some(([id]) => id === action) || (selected !== 'auto' && action !== selected) ||
      !words.join(' ').trim())
    throw Error('The model did not return a usable plan. Try the quick planner or select an output.')
  return { action, instruction: words.join(' ').trim().slice(0, action === 'picture' ? 1200 : 180) }
}

// Only studio recipes produce graph entries. Model text can select an existing
// recipe or suggest text, never send arbitrary graph nodes to a provider.
export function makeRecipe(action, instruction, photo, effort) {
  if (!outputs.some(([id]) => id === action)) throw Error('Choose a supported result.')
  if (!['speech', 'picture', 'icon'].includes(action) && !photo)
    throw Error('Attach a picture to the chat before making this result.')
  const entries = []
  function add(type, ids = [], value, extra = {}) {
    const id = entries.length + 1
    entries.push({ id, type, x: 35 + 280 * (id - 1), y: 90, value, parents: ids.map(n => [n]), ...extra })
    return id
  }
  const text = instruction.trim()
  const print = parent => add('print', [parent], 'Cyanotype', { mix: effort === 256 ? 92 : 70 })
  if (action === 'speech') {
    const script = add('text', [], text)
    add('audioOut', [add('narration', [script], '1')])
  } else {
    let image
    if (action === 'picture' || action === 'icon')
      image = add(action === 'picture' ? 'generate' : 'sprite', [], text, { seed: 17 })
    else image = add('input')
    if (action === 'print' || (effort === 256 && ['poster', 'clip'].includes(action))) image = print(image)
    if (action === 'cutout') image = add('cutout', [image], '42')
    if (action === 'poster') image = add('caption', [image, add('text', [], text)], 'Bottom')
    if (action === 'clip') {
      const camera = /left/i.test(text) ? 'Pan left' : /right/i.test(text) ? 'Pan right' :
        /out|back/i.test(text) ? 'Pull back' : 'Push in'
      add('videoOut', [add('motion', [image], camera)])
    } else add('output', [image])
  }
  return portableGraph(entries)
}
export function checkPlan(data, entries, budget, approved) {
  const tools = entries.filter(n => !['text', 'input', 'audioOut', 'videoOut', 'output'].includes(n.type))
  if (!tools.length || !Number.isSafeInteger(budget) || budget > 10 || tools.length > budget)
    throw Error('Review your action limit. This plan needs ' + tools.length + ' actions.')
  return tools.map(n => {
    const ask = permission(data, n.type) === 'Ask'
    if (ask && approved && !approved.has(n.id)) throw Error('Approve ' + abilities[n.type] + ' first.')
    return { id: n.id, title: abilities[n.type], ask }
  })
}
