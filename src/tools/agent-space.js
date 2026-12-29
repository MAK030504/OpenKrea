// Private assistant settings live in the same IndexedDB as chat. idb-keyval's
// update transaction reserves a budget before another tab can spend it.
import { update } from 'idb-keyval'
const key = 'agent-space-v1'
export const levels = [64, 128, 256]
export const abilities = {
  chat: 'Write a draft',
  sprite: 'Make a pixel icon',
  generate: 'Create a picture locally',
  narration: 'Read a script aloud',
  print: 'Apply a print effect',
  caption: 'Add text to a picture',
  cutout: 'Cut out a subject',
  motion: 'Animate a camera move',
  schedule: 'Schedule a local draft',
}
export const starters = [
  ['Art director', 'Design', 'Describe the composition, lighting, color palette and camera angle as one visual brief.'],
  ['Producer', 'Film', 'Break the idea into numbered shots with brief camera directions.'],
  ['Copy editor', 'Writing', 'Edit the submitted copy for clarity. Preserve the meaning and return only the edited text.'],
  ['Narrator', 'Writing', 'Write a short, conversational spoken script. Return only the spoken words.'],
]
export const skills = [
  ['Shorten', 'Keep the result under 40 words.'],
  ['Storyboard', 'Write three numbered frames, each with a subject and action.'],
  ['Variants', 'Offer three distinct choices using different moods.'],
]

export function initial() {
  return {
    box: crypto.randomUUID(), bots: [], projects: [], notes: [],
    folders: ['Personal'], permissions: {}, selected: '', project: '', memory: '',
  }
}

export async function assistantStore(db) {
  let data
  async function change(apply) {
    let next
    await update(key, (stored = initial()) => {
      apply(stored)
      return (next = stored)
    }, db)
    data = next
    return data
  }
  await change(() => {})
  return { get data() { return data }, change }
}

function limited(text, max, name) {
  if (typeof text !== 'string' || !text.trim() || text.length > max)
    throw Error('Enter ' + name + ' up to ' + max + ' characters.')
  return text.trim()
}
export function botCard({ name, role, category, effort, limit }) {
  if (!levels.includes(effort) || !Number.isInteger(limit) || limit < 1 || limit > 1000)
    throw Error('Choose a writing length and a limit between 1 and 1,000 actions.')
  return { name: limited(name, 44, 'a name'), role: limited(role, 1000, 'instructions'),
    category: limited(category, 32, 'a category'), effort, limit }
}

// Sharing a card never includes memories, projects, permissions, credentials,
// automatic schedules or past messages. Imports always start as new bots.
export function addBot(data, card) {
  const safe = botCard(card)
  const base = safe.name.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu, '-').slice(0, 24) || 'helper'
  let handle = base
  let id = 1
  while (data.bots.some(bot => bot.handle === handle)) handle = base + '-' + ++id
  const bot = { ...safe, id: crypto.randomUUID(), handle, used: 0, frozen: false, memory: '' }
  data.bots.unshift(bot)
  data.selected = bot.id
  return bot
}

export function teamProject() {
  try {
    const item = JSON.parse(sessionStorage.getItem('openkrea-team-project'))
    if (typeof item?.id === 'string' && item.id && typeof item.name === 'string' && typeof item.notes === 'string')
      return { id: item.id, name: item.name.slice(0, 100), notes: item.notes.slice(0, 1600),
        workspace: item.workspace, userId: item.userId, revision: item.revision }
  } catch {}
}

export function briefFor(data, message, team) {
  const mention = message.match(/^@([\p{L}\p{N}_-]+)(?:\s+|$)/u)
  const bot = data.bots.find(b => mention ? b.handle === mention[1].toLowerCase() : b.id === data.selected)
  if (mention && !bot) throw Error('Unknown assistant. Choose a name from Bots.')
  const prompt = message.slice(mention?.[0].length || 0).trim()
  if (!prompt) throw Error('Write a request after the assistant’s name.')
  const project = data.projects.find(p => p.id === data.project)
  const notes = data.notes.filter(n => n.active)
  const context = [
    bot && 'Role: ' + bot.role,
    data.memory && 'My preferences: ' + data.memory,
    ...notes.map(n => n.kind + ' · ' + n.name + ': ' + n.text),
    project && 'Project ' + project.name + ': ' + project.notes,
    team && 'Team project ' + team.name + (team.notes && team.notes !== prompt ? ': ' + team.notes : ''),
    bot?.memory && 'Assistant memory: ' + bot.memory,
  ].filter(Boolean)
  const content = context.length ? context.join('\n') + '\nRequest: ' + prompt : prompt
  if (new TextEncoder().encode(content).length > 5200)
    throw Error('Shorten this request or remove some context before sending.')
  return { content, bot: bot?.id, project: project?.id, effort: bot?.effort, handle: bot?.handle,
    frozen: bot?.frozen, team: !!team }
}

export function permission(data, tool) {
  if (!Object.hasOwn(abilities, tool)) throw Error('Unknown assistant tool.')
  const policy = data.permissions[tool] || 'Ask'
  if (policy === 'Block') throw Error(abilities[tool] + ' is blocked. Change Permissions in Context.')
  return policy
}

export function reserve(data, scope, count) {
  if (!Number.isInteger(count) || count < 1 || count > 30) throw Error('Check your action budget.')
  const targets = [[data.bots, scope.bot], [data.projects, scope.project]]
    .filter(([, id]) => id)
    .map(([items, id]) => items.find(item => item.id === id))
  for (const target of targets) {
    if (!target) throw Error('This project or assistant was removed. Open the plan again.')
    if (target.used + count > target.limit)
      throw Error(target.name + ' has too few actions left. Increase its budget or use fewer steps.')
  }
  for (const target of targets) target.used += count
}

// Return only the actions that never started after a stop or a failure.
export function releaseUnused(data, scope, count) {
  if (!Number.isInteger(count) || count < 1 || count > 10) throw Error('Check the unused action count.')
  for (const [items, id] of [[data.bots, scope.bot], [data.projects, scope.project]]) {
    const item = items.find(item => item.id === id)
    if (item) item.used = Math.max(0, item.used - count)
  }
}

export function remember(data, scope, text) {
  const bot = data.bots.find(b => b.id === scope.bot)
  if (bot && !scope.frozen && !bot.frozen && !scope.team)
    bot.memory = (bot.memory + '\n' + text.trim()).trim().slice(-640)
}
