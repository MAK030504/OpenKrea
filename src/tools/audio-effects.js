// Use the same decoded WaveSurfer buffer for the original waveform, offline
// Web Audio graph and export. Render just the selection, with no remote I/O.
export async function applyEffect(buffer, first, last, effect, amount) {
  const rate = buffer.sampleRate
  const start = Math.round(first * rate)
  const frames = Math.min(buffer.length, Math.round(last * rate)) - start
  if (!(frames > 0) || start < 0) throw Error('Check the selection start and end.')
  if (frames > rate * 180)
    throw Error('Trim the selection to three minutes or less to use effects.')
  const context = new OfflineAudioContext(Math.min(buffer.numberOfChannels, 2), frames, rate)
  const source = context.createBufferSource()
  source.buffer = buffer
  const dry = context.createGain(),
    wet = context.createGain()
  wet.gain.value = amount
  dry.gain.value = 1 - amount
  source.connect(dry).connect(context.destination)
  wet.connect(context.destination)
  if (effect === 'echo') {
    const delay = context.createDelay()
    delay.delayTime.value = 0.18
    const gain = context.createGain()
    gain.gain.value = 0.45
    source.connect(delay).connect(wet)
    source.connect(wet)
    delay.connect(gain).connect(delay)
  } else {
    const filter = context.createBiquadFilter()
    filter.type = effect === 'radio' ? 'bandpass' : effect === 'soft' ? 'lowpass' : 'highpass'
    filter.frequency.value = effect === 'radio' ? 1400 : effect === 'soft' ? 1000 : 180
    filter.Q.value = effect === 'radio' ? 1.5 : 0.7
    source.connect(filter).connect(wet)
  }
  source.start(0, start / rate)
  return context.startRendering()
}
