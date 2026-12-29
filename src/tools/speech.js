import { media } from './media.js'
import { audio } from './audio.js'

export function speech(ctx) {
  if (ctx.params.get('provider') === 'fal') {
    media(ctx)
    const back = document.createElement('a')
    back.href = '#speech'
    back.textContent = '← Use free speech on this device'
    ctx.screen.firstElementChild.prepend(back)
    return
  }
  return audio(ctx)
}
