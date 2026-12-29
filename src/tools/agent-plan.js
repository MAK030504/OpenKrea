import { get, set } from 'idb-keyval'
import { resultPanel } from './agent-result.js'
import { writeLocal } from '../local/writer/client.js'
import { writerId } from '../local/writer/draft.js'
import { renderGraph, modules } from './pipeline.js'
import { loadImage } from './references.js'
import { briefFor, permission, reserve, releaseUnused } from './agent-space.js'
import { checkPlan, makeRecipe, outputs, parseSuggestion, plannerPrompt, recommendation } from './agent-recipes.js'

const asFile = canvas => new Promise((resolve, reject) =>
  canvas.toBlob(blob => blob ? resolve(blob) : reject(Error('Could not save this picture. Try again.')), 'image/png'))

export async function planPanel(ui) {
  const { $, host, dialog, signal, brief, inputs, currentDraft, runner, store, change, db, element, input,
    choice, button, card, line, say, attachTeam, team, openTool, planDraft } = ui
  const project = team.project
  const resultKey = project?.userId
    ? ['agent-last-result-v1', project.workspace, project.userId, project.id]
    : 'agent-last-result-v1'
  element(host, 'p', 'Turn a brief or an attached picture into an editable workflow. Review every action before running it on this computer.')
  const teamCard = attachTeam(host, notes => {
    text.value = notes
    invalidate()
    text.focus()
  })
  const form = card(host)
  const text = input(form, 'Creative brief', brief.value || (project ? '' : currentDraft().slice(0, 2000)), 'area', 2000)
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
      keepDraft()
      dialog.close()
      if ($('agentOptions').hidden) $('agentAdd').click()
      $('agentFile').click()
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
  // Returning from setup or the file picker restores the draft, never the
  // previous approvals. A different brief or team starts a fresh review.
  function keepDraft() {
    planDraft.saved = { project, brief: brief.value, text: text.value, effort: effort.value,
      planner: planner.value, output: output.value, budget: budget.value }
  }
  const resume = planDraft.saved
  delete planDraft.saved
  if (resume && resume.project === project && resume.brief === brief.value) {
    text.value = resume.text
    if (planners.some(([value]) => value === resume.planner)) planner.value = resume.planner
    effort.value = resume.effort
    output.value = resume.output
    budget.value = resume.budget
  }
  const advice = element(form, 'small')
  const review = element(host, 'div')
  const saved = element(host, 'div')
  let dispose
  let job
  const stop = button(dialog.querySelector('header'), 'Stop', () => job?.abort())
  signal.addEventListener('abort', () => stop.remove(), { once: true })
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
    form.inert = review.inert = saved.inert = true
    if (teamCard) teamCard.inert = true
    stop.hidden = false
    const abort = AbortSignal.any([signal, job.signal])
    try {
      await work(abort)
    } catch (error) {
      if (!signal.aborted) say(abort.aborted ? 'Stopped. You can retry.' : error.message)
    } finally {
      job = undefined
      form.inert = review.inert = saved.inert = false
      if (teamCard) teamCard.inert = false
      stop.hidden = true
    }
  }
  button(form, 'Review plan', () => busy(async abort => {
    if (!text.value.trim()) throw Error('Write a brief or choose an example first.')
    invalidate()
    const scope = briefFor(store.data, text.value, await team.verify(abort))
    abort.throwIfAborted()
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
    const workflow = {
      name: 'Assistant · ' + title.split(' · ')[0],
      entries: entries.map(n => n.type === 'input' ? { ...n, image: photo.image } : n),
    }
    element(panel, 'b', title + ' · ' + tools.length + (tools.length === 1 ? ' action' : ' actions') + ' · No provider fee')
    element(panel, 'p', instruction)
    const remaining = element(panel, 'small')
    function showBudget() {
      const data = store.data
      const limits = [data.bots.find(b => b.id === scope.bot), data.projects.find(p => p.id === scope.project)]
      remaining.textContent = limits.filter(Boolean).map(item =>
        item.name + ' · ' + Math.max(0, item.limit - item.used) + ' actions left').join(' · ')
      remaining.hidden = !remaining.textContent
    }
    showBudget()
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
        keepDraft()
        dialog.close()
        runner.pair('comfyui')
        return
      }
      await team.verify(execution)
      if (entries[0].type === 'input' && !sources.size)
        sources.set(entries[0].id, await loadImage(photo.image))
      execution.throwIfAborted()
      const pending = new Set(tools.filter(t => !cache.has(t.id)).map(t => t.id))
      await change(data => {
        checkPlan(data, entries, +budget.value, approved)
        if (pending.size) reserve(data, scope, pending.size)
      })
      try {
        showBudget()
        execution.throwIfAborted()
        const [result] = await renderGraph({ entries, runner, cache, sources, signal: execution,
          allowGeneration: true, note: say,
          onStep(n, state, position, total) {
            labels.get(n.id).textContent = state
            if (state === 'Running') {
              pending.delete(n.id)
              say('Step ' + position + ' of ' + total + ' · ' + modules[n.type].label)
            }
          },
        })
        const record = { at: Date.now(), instruction, workflow, output: result instanceof Blob ? result : await asFile(result), note: '' }
        await team.verify(execution)
        execution.throwIfAborted()
        dispose?.()
        saved.replaceChildren()
        dispose = resultPanel(ui, saved, record, resultKey)
        run.hidden = true
        saved.scrollIntoView({ block: 'nearest' })
        await set(resultKey, record, db).then(
          () => say('Latest result saved in this browser. Download it before replacing it.'),
          () => say('Storage is full. Download this result now.'),
        )
      } catch (e) {
        for (const label of labels.values())
          if (label.textContent === 'Running') label.textContent = execution.aborted ? 'Stopped' : 'Failed'
        run.textContent = execution.aborted ? 'Resume plan' : 'Retry failed step'
        throw e
      } finally {
        if (pending.size) await change(data => releaseUnused(data, scope, pending.size))
        showBudget()
      }
    }), true)
    if (action === 'picture' && (!runner.checkpoint() || runner.mode() !== 'comfyui')) {
      run.textContent = 'Set up a local image model'
    }
    button(actions, 'Open in Node Editor', async () => {
      await team.verify(signal)
      if (!signal.aborted) openTool('graph', workflow)
    })
    say('Review the selected tools. Progress will appear beside each step.')
    panel.scrollIntoView({ block: 'nearest' })
  }), true)
  const previous = await get(resultKey, db).catch(() => {
    if (!signal.aborted && !dispose) say('Could not open the last result. Check browser storage and reopen Plan.')
  })
  if (!signal.aborted && previous && !dispose) dispose = resultPanel(ui, saved, previous, resultKey)
}
