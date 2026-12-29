import { get, set } from 'idb-keyval'
import { zipSync, strToU8 } from 'fflate'
import { JSUndoManager } from '../local/vendor/scene-undo.js'
import { writeLocal } from '../local/writer/client.js'
import { writerId } from '../local/writer/draft.js'
import { renderGraph, modules } from './pipeline.js'
import { loadImage } from './references.js'
import { briefFor, permission, reserve, teamProject } from './agent-space.js'
import { checkPlan, makeRecipe, outputs, parseSuggestion, plannerPrompt, recommendation } from './agent-recipes.js'

const resultKey = 'agent-last-result-v1'
const asFile = canvas => new Promise((resolve, reject) =>
  canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('Could not save this picture. Try again.')), 'image/png'))
const readData = blob => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(Error('Could not open this result. Try the download.'))
  reader.readAsDataURL(blob)
})

function openGraph({ openTool }, entries, photo) {
  openTool('graph', {
    name: 'Assistant workflow',
    entries: entries.map(n => n.type === 'input' ? { ...n, image: photo.image } : n),
  })
}

function resultPanel(ui, parent, record) {
  const { save, db, signal, say, element, input, button, line, put, openAsset, openTool, openVideo } = ui
  const { output } = record
  const kind = output.type.split('/')[0]
  const ext = { image: 'png', audio: 'wav', video: 'webm' }[kind]
  const group = element(parent, 'section', '', 'agentResult')
  element(group, 'b', 'Latest result · ' + new Date(record.at).toLocaleString())
  const media = element(group, kind === 'image' ? 'img' : kind)
  media.controls = true
  media.src = URL.createObjectURL(output)
  const dispose = () => {
    if (kind !== 'image') media.pause()
    URL.revokeObjectURL(media.src)
    media.removeAttribute('src')
  }
  signal.addEventListener('abort', dispose, { once: true })
  const note = input(group, 'Feedback for this result', record.note, 'area', 1000)
  const buttons = line(group)
  const undo = element(buttons, 'button', 'Undo')
  const redo = element(buttons, 'button', 'Redo')
  const commands = new JSUndoManager()
  const sync = () => { undo.disabled = !commands.canUndo(); redo.disabled = !commands.canRedo() }
  const apply = text => { note.value = previous = text; sync() }
  let previous = note.value
  note.oninput = () => {
    const before = previous
    const after = previous = note.value
    commands.record({ undo: () => apply(before), redo: () => apply(after) })
    sync()
  }
  undo.onclick = () => commands.undo()
  redo.onclick = () => commands.redo()
  sync()
  button(buttons, 'Save feedback', async () => {
    await set(resultKey, { ...record, note: note.value }, db)
    say('Saved with this result in your browser.')
  })
  button(buttons, 'Use feedback in chat', () => {
    if (!note.value.trim()) throw Error('Add feedback first.')
    put(record.instruction + '\nRevision: ' + note.value.trim())
  })
  const actions = line(group)
  button(actions, 'Download ' + ext.toUpperCase(), () => save(output, 'assistant.' + ext))
  button(actions, 'Export with feedback', async () => {
    const files = { ['result.' + ext]: new Uint8Array(await output.arrayBuffer()),
      'feedback.txt': strToU8(note.value), 'instructions.txt': strToU8(record.instruction) }
    save(new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' }), 'assistant-result.zip')
  })
  button(actions, 'Edit result', async () => {
    if (kind === 'image') {
      const src = await readData(output)
      if (!signal.aborted) openAsset('edit', src)
    } else if (kind === 'audio') openTool('audio', { audio: output })
    else openVideo(output)
  })
  return dispose
}

export async function planPanel(ui) {
  const { $, host, dialog, signal, brief, inputs, currentDraft, runner, store, change, db, element, input,
    choice, button, card, line, say, attachTeam } = ui
  element(host, 'p', 'Turn a brief or an attached picture into an editable workflow. Review every action before running it on this computer.')
  attachTeam(host)
  const form = card(host)
  const text = input(form, 'Creative brief', brief.value || currentDraft().slice(0, 2000), 'area', 2000)
  text.placeholder = 'A mint green teapot with a brass handle'
  const examples = line(form)
  button(examples, 'Try a pixel icon', () => {
    text.value = 'A mint green teapot with a brass handle'
    output.value = 'icon'
    invalidate()
  })
  button(examples, 'Try a voiceover', () => {
    text.value = 'Morning arrives slowly. The first cup of tea is ready.'
    output.value = 'speech'
    invalidate()
  })
  const photo = inputs.photo()
  if (photo) {
    const ref = line(form)
    element(ref, 'img').src = photo.image
    element(ref, 'small', photo.text)
  } else {
    button(form, 'Attach a picture in chat', () => {
      dialog.close()
      if ($('agentOptions').hidden) $('agentAdd').click()
      $('agentFile').focus()
    })
  }
  const planners = [['quick', 'Quick · match words to tools'], [writerId, 'Local writer · 367 MB']]
  for (const model of $('agentModel').options)
    if (model.value !== writerId) planners.push([model.value, model.textContent])
  const planner = choice(form, 'Planner', planners)
  const effort = choice(form, 'Effort', [[64, 'Brief'], [128, 'Standard'], [256, 'Detailed · extra color pass for posters and clips']], 128)
  const output = choice(form, 'Result', [['auto', 'Choose for me'], ...outputs])
  const budget = input(form, 'Maximum tool actions per run', '3', 'number')
  budget.min = 1
  budget.max = 10
  const advice = element(form, 'small')
  const review = element(host, 'div')
  const saved = element(host, 'div')
  let dispose
  let job
  const stop = button(host, 'Stop', () => job?.abort())
  stop.hidden = true
  function invalidate() {
    review.replaceChildren()
    say('')
    advice.textContent = planner.value === 'quick'
      ? 'Uses your exact words. Choose a local writing model to incorporate saved notes, roles and project instructions.'
      : 'Planning uses one writing action and your active context. The local writer may download 367 MB. Paired models appear after you connect Ollama in chat.'
  }
  form.addEventListener('input', invalidate)
  invalidate()
  async function busy(work) {
    if (job) return
    job = new AbortController()
    form.inert = review.inert = true
    stop.hidden = false
    const abort = AbortSignal.any([signal, job.signal])
    try {
      await work(abort)
    } catch (error) {
      if (!signal.aborted) say(abort.aborted ? 'Stopped. You can retry.' : error.message)
    } finally {
      job = undefined
      form.inert = review.inert = false
      stop.hidden = true
    }
  }
  button(form, 'Review plan', () => busy(async abort => {
    if (!text.value.trim()) throw Error('Write a brief or choose an example first.')
    invalidate()
    const scope = briefFor(store.data, text.value, teamProject())
    let instruction = text.value.replace(/^@\S+\s*/, '').trim()
    let action = output.value
    if (planner.value === 'quick') {
      if (action === 'auto') action = recommendation(instruction, photo)
    } else {
      const prompt = plannerPrompt(scope.content, action, photo)
      if (permission(store.data, 'chat') === 'Ask' &&
          !confirm('Use one local writing action with ' + planner.selectedOptions[0].text + '?\n\n' + scope.content)) return
      await change(d => { permission(d, 'chat'); reserve(d, scope, 1) })
      abort.throwIfAborted()
      say('Preparing a plan…')
      const maxTokens = +effort.value
      const proposal = planner.value === writerId
        ? await writeLocal({ prompt, maxTokens, localFiles: runner.launched(), signal: abort,
            onProgress: (count, label) => say(label + (count < 100 ? ' · ' + count + '%' : '')) })
        : (await runner.agent({ model: planner.value, maxTokens, messages: [{ role: 'user', content: prompt }] }, abort)).text
      abort.throwIfAborted()
      const parsed = parseSuggestion(proposal, action)
      action = parsed.action
      instruction = parsed.instruction
    }
    const entries = makeRecipe(action, instruction, photo, +effort.value)
    const tools = checkPlan(store.data, entries, +budget.value)
    const panel = card(review)
    const title = outputs.find(([id]) => id === action)[1]
    element(panel, 'b', title + ' · ' + tools.length + (tools.length === 1 ? ' action' : ' actions') + ' · No provider fee')
    element(panel, 'p', instruction)
    const approved = new Set()
    const labels = new Map()
    for (const entry of entries) {
      const tool = tools.find(t => t.id === entry.id)
      const row = line(panel)
      if (tool?.ask) {
        const box = element(row, 'input')
        box.type = 'checkbox'
        box.setAttribute('aria-label', 'Approve ' + tool.title)
        box.onchange = () => box.checked ? approved.add(entry.id) : approved.delete(entry.id)
      }
      const name = tool?.title || modules[entry.type].label
      element(row, 'span', name + (entry.type === 'motion' ? ' · ' + entry.value : '') + (tool?.ask ? ' · Approve' : ''))
      labels.set(entry.id, element(row, 'small', 'Waiting'))
    }
    const cache = new Map()
    const sources = new Map()
    const actions = line(panel)
    const run = button(actions, 'Run approved steps', () => busy(async execution => {
      if (action === 'picture' && (!runner.checkpoint() || runner.mode() !== 'comfyui')) {
        dialog.close()
        runner.pair('comfyui')
        return
      }
      const pending = tools.filter(t => !cache.has(t.id)).length
      await change(data => {
        checkPlan(data, entries, +budget.value, approved)
        if (pending) reserve(data, scope, pending)
      })
      execution.throwIfAborted()
      if (entries[0].type === 'input' && !sources.size)
        sources.set(entries[0].id, await loadImage(photo.image))
      try {
        const [result] = await renderGraph({ entries, runner, cache, sources, signal: execution,
          allowGeneration: true, note: say,
          onStep(n, state, position, total) {
            labels.get(n.id).textContent = state
            if (state === 'Running') say('Step ' + position + ' of ' + total + ' · ' + modules[n.type].label)
          },
        })
        const record = { at: Date.now(), instruction, output: result instanceof Blob ? result : await asFile(result), note: '' }
        execution.throwIfAborted()
        dispose?.()
        saved.replaceChildren()
        dispose = resultPanel(ui, saved, record)
        run.hidden = true
        saved.scrollIntoView({ block: 'nearest' })
        await set(resultKey, record, db).then(
          () => say('Latest result saved in this browser. Download it before replacing it.'),
          () => say('Storage is full. Download this result now.'),
        )
      } catch (e) {
        run.textContent = 'Retry failed step'
        throw e
      }
    }), true)
    if (action === 'picture' && (!runner.checkpoint() || runner.mode() !== 'comfyui')) {
      run.textContent = 'Set up a local image model'
    }
    button(actions, 'Open in Node Editor', () => openGraph(ui, entries, photo))
    say('Review the selected tools. Progress will appear beside each step.')
    panel.scrollIntoView({ block: 'nearest' })
  }), true)
  const previous = await get(resultKey, db).catch(() => {
    if (!signal.aborted && !dispose) say('Could not open the last result. Check browser storage and reopen Plan.')
  })
  if (!signal.aborted && previous && !dispose) dispose = resultPanel(ui, saved, previous)
}
