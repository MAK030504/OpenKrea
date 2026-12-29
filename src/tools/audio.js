import WaveSurfer from 'wavesurfer.js'

import { wav } from './wave-file.js'

export function audio({ screen, $, save, signal, go, toast, openTool, routeData }) {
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
    <button id="saveAudio" disabled class="primary">Export WAV</button><button disabled id="toMotion">Use in Motion Studio</button></div></div></div>`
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
  async function load(file) {
    if (!file) return
    if (file.size > 40000000) return toast('Use a file under 40 MB.')
    try {
      $('toMotion').disabled = $('playEdit').disabled = $('saveAudio').disabled = true
      await wave.loadBlob(file)
      if (signal.aborted) return
      $('startAt').value = 0
      $('endAt').value = wave.getDuration()
      $('toMotion').disabled = $('playEdit').disabled = $('saveAudio').disabled = false
    } catch {
      if (!signal.aborted) toast('Could not decode this audio format.')
    }
  }
  $('soundFile').onchange = (e) => load(e.target.files[0])
  if (routeData?.audio instanceof Blob) load(routeData.audio)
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
  $('toMotion').onclick = () => {
    try {
      if (+$('endAt').value - +$('startAt').value > 45)
        return toast('Trim the selection to 45 seconds or less.')
      openTool('motion-studio', { audio: selected() })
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
