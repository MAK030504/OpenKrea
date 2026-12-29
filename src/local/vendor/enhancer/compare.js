// Adapted from workingprototype/Fuobe bad7364c CompareSlider, MIT.
// See public/licenses/enhancer.txt. Native DOM binding for editable canvases.
export function compareSlider({ $, signal }) {
  const room = $('enhanceViewport'), box = $('enhanceBox')
  const range = $('compare'), original = $('before'), result = $('result')
  const update = () => {
    const view = $('enhanceView').value
    const split = view === 'Split'
    const pair = view === 'Side by side'
    const actual = $('actualSize').checked
    const copies = pair ? 2 : 1
    const scale = actual ? 1 : Math.min(
      room.clientWidth / (result.width * copies), room.clientHeight / result.height,
    )
    box.style.width = result.width * scale * copies + 'px'
    box.style.height = result.height * scale + 'px'
    box.dataset.view = view
    box.style.setProperty('--split', range.value + '%')
    range.disabled = !split
    original.hidden = view === 'Result'
    result.hidden = view === 'Original'
    original.style.clipPath = split ? 'inset(0 ' + (100 - range.value) + '% 0 0)' : ''
  }
  const move = (e) => {
    const rect = box.getBoundingClientRect()
    range.value = Math.min(100, Math.max(0, 100 * (e.clientX - rect.left) / rect.width))
    update()
  }
  box.onpointerdown = (event) => {
    if (range.disabled || event.button !== 0) return
    box.setPointerCapture(event.pointerId)
    move(event)
  }
  box.onpointermove = (e) => {
    if (e.buttons && box.hasPointerCapture(e.pointerId)) move(e)
  }
  const observer = new ResizeObserver(update)
  observer.observe(room)
  signal.addEventListener('abort', () => observer.disconnect(), { once: true })
  range.oninput = $('enhanceView').oninput = $('actualSize').oninput = update
  return update
}
