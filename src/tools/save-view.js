import { savePicture } from './file-import.js'

// Stay in the editor on a failed transaction. A user can still download
// or retry the exact pixels they were looking at.
export function saveView(context, button, canvas, title, openFiles = true) {
  const { signal, go, toast } = context
  button.onclick = async () => {
    button.disabled = true
    try {
      await savePicture(context, canvas, typeof title === 'function' ? title() : title)
      if (signal.aborted) return
      if (openFiles) go('files')
      else toast('Preview saved to Files.')
    } catch (error) {
      if (!signal.aborted) toast(error.message)
    } finally {
      button.disabled = false
    }
  }
}
