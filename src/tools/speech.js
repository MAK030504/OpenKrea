import { media } from './media.js'
import { audio } from './audio.js'

export function speech(ctx) {
  if (ctx.params.get('provider') === 'fal') {
    media(ctx)
    const script = ctx.screen.querySelector('textarea')
    const length = document.createElement('output')
    const update = () => {
      const count = Array.from(script.value.trim()).length
      length.textContent = count + ' characters · Check the fal rate before confirming this paid request.'
    }
    script.after(length)
    script.addEventListener('input', update)
    update()
    const back = document.createElement('a')
    back.href = '#speech'
    back.textContent = '← Use free speech on this device'
    ctx.screen.firstElementChild.prepend(back)
    return
  }
  return audio(ctx)
}
