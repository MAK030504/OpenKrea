import { surface } from './references.js'

// The document and its undo stack belong to the same-origin miniPaint frame.
// Only serializable project data and the finished pixels cross this boundary.
export async function photoLayers(frame, { image, document, view, signal, save, changed }) {
  let timer
  const ready = new Promise((resolve, reject) => {
    const fail = () => reject(Error('Could not open Layers. Reload OpenKrea and try again.'))
    frame.onerror = fail
    frame.onload = () => {
      const editor = frame.contentWindow.miniPaint
      if (!editor) return fail()
      editor.ready.then(() => resolve(editor), fail)
    }
    timer = setTimeout(fail, 30000)
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
  frame.src = './minipaint/index.html'
  const editor = await ready.finally(() => {
    clearTimeout(timer)
    frame.onload = frame.onerror = null
  })
  signal.throwIfAborted()
  const host = frame.contentWindow
  const { AppConfig: config, Layers: layers, State: history, DocumentFile: file } = host
  const gui = layers.Base_gui
  await editor.open(document || image, { name: document ? 'Picture.json' : 'Picture.png' })
  signal.throwIfAborted()
  if (!config.layer || !file.file) throw Error('Could not open this picture. Try a smaller file.')
  if (view?.zoom > 0) {
    gui.GUI_preview.zoom_data.move_pos = view.position
    config.ZOOM = view.zoom
    await gui.GUI_preview.zoom()
  } else gui.GUI_preview.zoom_auto(true)
  signal.throwIfAborted()

  const onChange = history.on_history_change.bind(history)
  history.on_history_change = () => {
    onChange()
    if (!signal.aborted) changed()
  }
  editor.on_save = () => save(true)
  signal.addEventListener('abort', () => {
    editor.on_save = null
    history.on_history_change = onChange
    frame.remove()
  }, { once: true })

  return {
    canUndo: () => history.can_undo(),
    canRedo: () => history.can_redo(),
    undo: () => history.undo_action(),
    redo: () => history.redo_action(),
    // Finish text editing and asynchronous undo before taking a copy.
    async commit(fromFrame = false) {
      await history.queue
      await gui.finish_tool_changes()
      signal.throwIfAborted()
      // The frame counts its own Ctrl+S callback as one background task.
      if (history.running_actions || config.background_tasks > Number(fromFrame) || host.document.querySelector('#popups .popup'))
        throw Error('Finish the current layer action, then try again.')
    },
    composite() {
      const canvas = surface(config.WIDTH, config.HEIGHT)
      layers.convert_layers_to_canvas(canvas.getContext('2d'), null, false)
      return canvas
    },
    async snapshot() {
      const action = file.get_last_change()
      const document = await editor.export({ type: 'JSON' })
      const view = { zoom: config.ZOOM, position: layers.get_world_coords(0, 0) }
      return { document, view, saved: () => file.mark_saved(file.file, action) }
    },
    focus() {
      host.dispatchEvent(new host.Event('resize'))
      host.focus()
    },
  }
}
