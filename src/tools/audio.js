import WaveSurfer from 'wavesurfer.js'

function wav(buffer, start, end, gain, fade) {
  const rate = buffer.sampleRate
  const inputs = Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, i) =>
    buffer.getChannelData(i),
  )
  const channels = inputs.length
  const first = Math.round(start * rate)
  const frames = Math.min(buffer.length, Math.round(end * rate)) - first
  if (first < 0 || frames < 1 || !Number.isFinite(frames))
    throw Error('Check the selection start and end.')
  const bytes = frames * channels * 2
  const data = new DataView(new ArrayBuffer(44 + bytes))
  function text(at, string) {
    for (const [index, letter] of [...string].entries())
      data.setUint8(at + index, letter.charCodeAt(0))
  }
  const u32 = (i, v) => data.setUint32(i, v, true),
    u16 = (i, v) => data.setUint16(i, v, true)
  text(0, 'RIFF')
  u32(4, 36 + bytes)
  text(8, 'WAVEfmt ')
  u32(16, 16)
  u16(20, 1)
  u16(22, channels)
  u32(24, rate)
  u32(28, rate * channels * 2)
  u16(32, channels * 2)
  u16(34, 16)
  text(36, 'data')
  u32(40, bytes)
  for (let i = 0; i < frames; i++) {
    const volume =
      gain * (fade ? Math.min(1, i / (rate * 0.1), (frames - 1 - i) / (rate * 0.1)) : 1)
    for (let j = 0; j < channels; j++)
      data.setInt16(
        44 + 2 * (i * channels + j),
        Math.max(-1, Math.min(1, inputs[j][first + i] * volume)) * 32767,
        true,
      )
  }
  return new Blob([data], { type: 'audio/wav' })
}

export function audio({ screen, $, save, signal, go, toast }) {
  if (signal.aborted) return
  screen.innerHTML = `<div class="library"><h2>Audio</h2><div class="studioPanel">
    <div class="row"><input type="file" id="soundFile" accept="audio/*,video/*"><button id="speech">Text to speech ↗</button></div>
    <small>Import an audio or video file to trim its soundtrack locally. Up to 40 MB.</small>
    <div id="waves"></div>
    <div class="row"><label>Start (s)<input id="startAt" type="number" min="0" step="0.01" value="0"></label>
    <label>End (s)<input id="endAt" type="number" min="0" step="0.01" value="0"></label>
    <label>Volume<input id="gain" type="range" min="0" max="200" value="100"></label>
    <label><input id="fade" type="checkbox">Fade edges</label></div>
    <div class="row"><button disabled id="playEdit">Preview selection</button><audio id="audioResult" controls hidden></audio>
    <button id="saveAudio" disabled class="primary">Export WAV</button></div></div></div>`
  const wave = WaveSurfer.create({
    container: $('waves'),
    barWidth: 2,
    barGap: 2,
    waveColor: '#927af5',
    progressColor: '#fb9a6f',
    height: 170,
    mediaControls: true,
    sampleRate: 44100,
  })
  const player = $('audioResult')
  let url
  $('speech').onclick = () => go('speech')
  $('soundFile').onchange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    if (file.size > 40000000) return toast('Use a file under 40 MB.')
    try {
      $('playEdit').disabled = $('saveAudio').disabled = true
      await wave.loadBlob(file)
      if (signal.aborted) return
      $('startAt').value = 0
      $('endAt').value = wave.getDuration()
      $('playEdit').disabled = $('saveAudio').disabled = false
    } catch {
      toast('Could not decode this audio format.')
    }
  }
  function selected() {
    return wav(
      wave.getDecodedData(),
      +$('startAt').value,
      +$('endAt').value,
      +$('gain').value / 100,
      $('fade').checked,
    )
  }
  $('playEdit').onclick = async () => {
    try {
      wave.pause()
      URL.revokeObjectURL(url)
      player.src = url = URL.createObjectURL(selected())
      player.hidden = false
      await player.play()
    } catch (e) {
      toast(e.message)
    }
  }
  $('saveAudio').onclick = () => {
    try {
      save(selected(), 'selection.wav')
    } catch (e) {
      toast(e.message)
    }
  }
  signal.addEventListener(
    'abort',
    () => {
      wave.destroy()
      player.pause()
      URL.revokeObjectURL(url)
    },
    { once: true },
  )
}
