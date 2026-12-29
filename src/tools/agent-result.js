import { update } from 'idb-keyval'
import { zipSync, strToU8 } from 'fflate'
import { JSUndoManager } from '../local/vendor/scene-undo.js'
import { agentPhoto } from './agent-inputs.js'

const readData = blob => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result)
  reader.onerror = () => reject(Error('Could not open this result. Try the download.'))
  reader.readAsDataURL(blob)
})

export function resultPanel(ui, parent, record, resultKey) {
  const { save, db, signal, say, element, input, button, line, put, openAsset, openTool, openVideo,
    screen, inputs, keep, team } = ui
  const { output } = record
  const kind = output.type.split('/')[0]
  const ext = { image: 'png', audio: 'wav', video: 'webm' }[kind]
  const group = element(parent, 'section', '', 'agentResult')
  element(group, 'b', 'Latest result · ' + new Date(record.at).toLocaleString())
  const media = element(group, kind === 'image' ? 'img' : kind)
  media.controls = true
  const original = URL.createObjectURL(output)
  media.src = record.marked || original
  if (kind === 'image') media.alt = record.instruction
  const dispose = () => {
    signal.removeEventListener('abort', dispose)
    if (kind !== 'image') media.pause()
    URL.revokeObjectURL(original)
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
  async function saveFeedback() {
    await team.verify(signal)
    signal.throwIfAborted()
    await update(resultKey, current => {
      if (current && current.at > record.at)
        throw Error('There is a newer result in another tab. Export this one with feedback to keep both.')
      return { ...record, note: note.value }
    }, db)
    if (!signal.aborted) say('Saved with this result in your browser.')
  }
  button(buttons, 'Save feedback', saveFeedback)
  button(buttons, 'Use feedback in chat', async () => {
    if (!note.value.trim() && !record.marked) throw Error('Add feedback first.')
    const photo = record.marked && await agentPhoto(record.marked)
    signal.throwIfAborted()
    if (photo) inputs.restore(photo)
    const revision = '\nRevision: ' + (note.value.trim() || 'Use the marked picture as a reference.')
    put(record.instruction.slice(0, ui.brief.maxLength - revision.length) + revision)
  })
  const actions = line(group)
  if (kind === 'image') {
    const marks = line(group)
    media.after(marks)
    const mark = button(marks, 'Mark up picture', async () => {
      const [{ annotateFrame }] = await Promise.all([import('./sequence-annotate.js'), import('./sequence.css')])
      signal.throwIfAborted()
      // Save editable shapes and the flattened copy. Recreate the original
      // image URL for the sequence editor whenever this result is reopened.
      const mount = element(screen, 'div')
      element(mount, 'div', '', 'sequence').style.display = 'contents'
      const annotation = record.shapes && { source: original, shapes: record.shapes, blank: false }
      try {
        await annotateFrame({
          screen: mount, shot: { src: original, annotation }, blank: false, signal, toast: say,
          confirm(src, markup) {
            record.marked = src
            record.shapes = markup.shapes
            preview()
            keep(src, 'Marked assistant result')
            saveFeedback().catch(error => { if (!signal.aborted) say(error.message) })
          },
        })
      } finally {
        const editor = mount.querySelector('dialog')
        if (editor?.open) editor.addEventListener('close', () => mount.remove(), { once: true })
        else mount.remove()
      }
    })
    const clear = button(marks, 'Restore original', async () => {
      delete record.marked
      delete record.shapes
      preview()
      await saveFeedback()
    })
    const download = button(marks, 'Download marked PNG', async () =>
      save(await (await fetch(record.marked)).blob(), 'assistant-marked.png'))
    function preview() {
      media.src = record.marked || original
      mark.textContent = record.marked ? 'Edit marks' : 'Mark up picture'
      clear.hidden = download.hidden = !record.marked
    }
    preview()
  } else {
    button(buttons, 'Add playback time', () => {
      const at = '[' + media.currentTime.toFixed(2) + ' s] '
      if (note.value.length + at.length > note.maxLength) throw Error('Shorten the feedback to add a time.')
      note.setRangeText(at, note.selectionStart, note.selectionEnd, 'end')
      note.oninput()
      note.focus()
    })
  }
  button(actions, 'Download ' + ext.toUpperCase(), () => save(output, 'assistant.' + ext))
  button(actions, 'Export with feedback', async () => {
    const files = { ['result.' + ext]: new Uint8Array(await output.arrayBuffer()),
      'feedback.txt': strToU8(note.value), 'instructions.txt': strToU8(record.instruction) }
    if (record.marked) files['marked.png'] = new Uint8Array(await (await fetch(record.marked)).arrayBuffer())
    save(new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' }), 'assistant-result.zip')
  })
  if (record.workflow) button(actions, 'Reopen workflow in Nodes', async () => {
    await team.verify(signal)
    if (!signal.aborted) openTool('graph', record.workflow)
  })
  button(actions, 'Edit result', async () => {
    if (kind === 'image') {
      const src = record.marked || await readData(output)
      if (!signal.aborted) openAsset('edit', src)
    } else if (kind === 'audio') openTool('audio', { audio: output })
    else openVideo(output)
  })
  return dispose
}
