// Keep native text undo and dialogs in charge while they're being edited.
export function studioShortcuts({ signal, undo, redo, save, play }) {
  undo.title = 'Undo (Ctrl or Command + Z)'
  redo.title = 'Redo (Ctrl or Command + Shift + Z)'
  save.title = 'Save (Ctrl or Command + S)'
  if (play) play.title = 'Play or pause (Space)'
  document.addEventListener(
    'keydown',
    (event) => {
      if (
        event.defaultPrevented ||
        event.isComposing ||
        event.altKey ||
        document.querySelector('dialog[open]')
      )
        return
      const key = event.key.toLowerCase()
      const command = event.metaKey || event.ctrlKey
      const field = event.target.closest('input:not([type=range]),select,textarea,[contenteditable=true]')
      let button
      if (command && key === 's' && !event.shiftKey) button = save
      else if (field) return
      else if (command && key === 'z') button = event.shiftKey ? redo : undo
      else if (command && key === 'y') button = redo
      else if (!command && key === ' ' && !event.target.closest('input,button')) button = play
      if (!button) return
      event.preventDefault()
      if (button.disabled || button.closest('[inert]') || event.repeat) return
      if (field) field.blur()
      button.click()
    },
    { signal },
  )
}
