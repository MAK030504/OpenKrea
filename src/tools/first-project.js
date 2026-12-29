import { driver } from 'driver.js'
import 'driver.js/dist/driver.css'
import './first-project.css'

// Change the same controls that manual edits use, including their history events.
// The example edits a fresh picture. Save to Files leaves the saved draft intact.
export function firstProject({ $, signal }) {
  function adjustment(id, title, description, value) {
    const field = $(id)
    let changed = false
    field.addEventListener('input', () => { changed = true }, { signal })
    return {
      element: field,
      focus: 'element',
      popover: {
        title,
        description,
        nextBtnText: 'Apply & continue',
        onNextClick() {
          if (!changed) {
            field.value = value
            field.dispatchEvent(new Event('input', { bubbles: true }))
            field.dispatchEvent(new Event('change', { bubbles: true }))
          }
          tour.moveNext()
        },
      },
    }
  }
  const tour = driver({
    animate: false,
    showButtons: ['close', 'next'],
    showProgress: true,
    allowClose: true,
    closeBtnLabel: 'Leave guide',
    popoverClass: 'photoGuide',
    scrollIntoView: { block: 'center', inline: 'nearest' },
    steps: [
      adjustment(
        'aspect',
        'Frame the portrait',
        'Pick a crop, or continue to try a square on this example photo.',
        '1:1',
      ),
      adjustment(
        'color',
        'Choose a color level',
        'Move the slider, or continue to try black and white.',
        '0',
      ),
      {
        element: $('keep'),
        popover: {
          title: 'Keep a copy',
          description: 'Save this picture in Files on this browser. You can download it there or open it for another edit.',
          doneBtnText: 'Save copy',
          onDoneClick() {
            tour.destroy()
            $('keep').click()
          },
        },
      },
    ],
  })
  signal.addEventListener('abort', () => {
    if (tour.isActive()) tour.destroy()
  }, { once: true })
  tour.drive()
}

export function showExample(field, title, description, label, action) {
  const tour = driver({
    animate: false,
    popoverClass: 'photoGuide',
    showButtons: ['close', 'next'],
    doneBtnText: label || 'Got it',
    closeBtnLabel: 'Leave guide',
    scrollIntoView: { block: 'center', inline: 'nearest' },
    steps: [{
      element: field,
      popover: { title, description },
      onHighlightStarted() {
        const details = field.closest('details')
        if (details) details.open = true
      },
    }],
    onDoneClick() {
      tour.destroy()
      if (!field.isConnected || field.matches(':disabled')) return
      if (action) action()
      else field.focus()
    },
  })
  tour.drive()
  return () => {
    if (tour.isActive()) tour.destroy()
  }
}
