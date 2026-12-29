import { get } from 'idb-keyval'
import { examples } from './gallery.js'

// A copy, an unsaved canvas and a reference to a real file must not be
// interchangeable. Keep order and duplicates, including quarantined sources.
export function sourceLinks(item, files) {
  return (item.generationContext?.refs || []).map((ref, index) => {
    const label = 'Reference ' + (index + 1)
    if (ref.id) {
      const source = files.find((file) => file.id === ref.id)
      const sample = examples.find((example) => example.id === ref.id)
      if (sample) return { label, example: sample }
      if (!source) return { label, reason: 'Original removed' }
      if (source.deletedAt) return { label, reason: 'In Trash · restore the original in Files' }
      return { label, source }
    }
    const example = examples.find((entry) => entry.src === ref.sample)
    if (example) return { label, example }
    if (/^data:image\/(png|jpeg|webp);base64,/i.test(ref.snapshot))
      return { label, canvas: ref.snapshot }
    return { label, reason: 'Original unavailable' }
  })
}

export function sourceDetails(item) {
  const { recipe = {}, provenance = {}, generationContext = {} } = item
  const community = generationContext.community
  return [
    ['Created', item.created && new Date(item.created).toLocaleString()],
    ['Source', community ? 'Community · ' + community.origin : provenance.origin],
    ['Creator ID', community?.artist],
    ['Post ID', community?.post],
    ['Board', generationContext.board?.name],
    ['Model', recipe.model || provenance.model],
    ['Provider', recipe.provider],
    ['Prompt', recipe.draft || item.prompt || (item.kind === 'generation' ? item.title : '')],
    ['Style', recipe.style],
    ['Strength', provenance.styleStrength],
    ['Trigger', provenance.trigger],
    ['Generation ID', provenance.requestId],
    ['Training ID', provenance.styleJob],
    ['Aspect', recipe.aspect],
    ['Resolution', recipe.quality && recipe.quality + ' px'],
    ['Steps', recipe.steps],
    ['Seed', recipe.seed],
    ['Blend', recipe.referenceCount > 1 && recipe.mix + '%'],
    ['Redraw', recipe.redraw != null && recipe.redraw + '%'],
    ['Original size', provenance.width && provenance.height && provenance.width + ' × ' + provenance.height],
  ].filter(([, value]) => value !== undefined && value !== null && value !== '' && value !== false)
}

// Never include job handles, raw references, signed model links or service
// credentials in the collection index. Share file has no index at all.
export function collectionMetadata(item) {
  const only = (row, fields) =>
    Object.fromEntries(fields.filter((name) => Object.hasOwn(row, name)).map((name) => [name, row[name]]))
  const data = only(item, ['id', 'title', 'mime', 'size', 'width', 'height', 'kind', 'created',
    'collection', 'tags', 'star', 'deletedAt', 'prompt'])
  if (item.recipe) data.recipe = only(item.recipe, ['draft', 'model', 'style', 'aspect', 'quality', 'seed',
    'steps', 'pixel', 'provider', 'referenceCount', 'mix', 'redraw'])
  if (item.provenance) data.provenance = only(item.provenance, ['width', 'height', 'model', 'styleStrength'])
  return data
}

export function appliedStyle(item, jobs) {
  const p = item.provenance
  const id = p?.styleJob || (p?.trigger && item.kind === 'attachment' ? p.requestId : null)
  return id ? jobs.find((job) => job.requestId === id && job.url && (!job.kind || job.kind === 'train')) : null
}

function node(tag, text) {
  const result = document.createElement(tag)
  result.textContent = text
  return result
}

export async function showSource(ctx, item, current, panel, open, draw) {
  const { db, allFiles, storeFiles, openAsset, openTool } = ctx
  const details = node('details', '')
  details.className = 'assetSource'
  details.append(node('summary', 'Source and settings'))
  const fields = node('dl', '')
  for (const [label, value] of sourceDetails(item)) fields.append(node('dt', label), node('dd', value))
  details.append(fields)
  panel.before(details)
  const action = (text, click) => {
    const button = node('button', text)
    button.type = 'button'
    button.onclick = click
    details.append(button)
  }
  if (item.deletedAt) return
  for (const { label, source, example, canvas, reason } of sourceLinks(item, allFiles())) {
    if (source) action(label + ' · ' + source.title, () => open(source))
    else if (example || canvas)
      action(label + ' · ' + (example?.title || 'Saved canvas'), () => openAsset('image', example?.src || canvas))
    else details.append(node('p', label + ' · ' + reason))
  }
  let jobs
  try {
    jobs = (await get('jobs-train', db) || []).filter((job) => job.url && (!job.kind || job.kind === 'train'))
  } catch {
    if (!current.aborted) details.append(node('p', 'Training history is unavailable. Reopen Files to retry.'))
    return
  }
  if (current.aborted) return
  function use(title, job) {
    action(title + ' · ' + (job.trigger || job.title), () =>
      openTool('style', { weights: job.url, trigger: job.trigger, styleJob: job.requestId }))
  }
  const applied = appliedStyle(item, jobs)
  if (applied) use('Reuse trained style', applied)
  else if (item.provenance?.styleJob)
    details.append(node('p', 'The original training job is no longer available on this device.'))
  if (!item.src) return
  const related = item.generationContext?.linkedStyle
  if (!jobs.length && !related) return
  const linked = jobs.find((job) => job.requestId === related)
  if (linked) use('Open related style', linked)
  const label = node('label', 'Related style · for later use only')
  const select = node('select', '')
  select.add(new Option('No link', ''))
  for (const job of jobs) select.add(new Option([job.title, job.trigger, job.requestId].filter(Boolean).join(' · '), job.requestId))
  if (related && !linked) select.add(new Option('Missing training job', related))
  select.value = related || ''
  label.append(select)
  details.append(label)
  select.onchange = async () => {
    select.disabled = true
    try {
      const generationContext = { refs: [], ...item.generationContext }
      if (select.value) generationContext.linkedStyle = select.value
      else delete generationContext.linkedStyle
      const updated = { ...item, generationContext }
      await storeFiles(allFiles().map((file) => file === item ? updated : file))
      if (current.aborted) return
      draw()
      await open(updated, true)
    } catch {
      if (current.aborted) return
      select.disabled = false
      select.value = related || ''
      details.append(node('p', 'Could not save the link. Free some browser storage and retry.'))
    }
  }
}
