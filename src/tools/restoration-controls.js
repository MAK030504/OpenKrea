const frames = (rates) => rates.map(n => '<option value="' + n + '"' + (n === 24 ? ' selected' : '') + '>' + n + ' fps</option>').join('')

export const restorationControls = `
  <h2>Restore and retime</h2>
  <label>Clean up<select name="restoration">
    <option value="none">Off</option>
    <option value="light">Reduce flicker</option>
    <option value="strong">Reduce noise</option>
    <option value="ai">AI detail · on device</option>
  </select></label>
  <label>Speed<select name="speed">
    <option value="1">Normal</option>
    <option value="0.5">Half speed</option>
    <option value="0.25">Quarter speed</option>
  </select></label>
  <label>Loop<select name="repeats">
    <option value="1">Play once</option>
    <option value="2">Play twice</option>
    <option value="3">Play 3 times</option>
  </select></label>
  <label>Motion<select name="smoothing">
    <option value="hold">Original frames</option>
    <option value="flow">Fill in motion</option>
  </select></label>
  <label data-bridge hidden>Repair short freezes<input type="checkbox" name="bridge" checked></label>
  <label>Export rate<select name="frameRate">${frames([24, 25, 30, 48, 50, 60, 120])}</select></label>
  <details class="movieRate" hidden>
    <summary>Advanced · source frames</summary>
    <label>Read at<select name="cadence">${frames([12, 15, 16, 20, 23.976, 24, 25, 29.97, 30, 48, 50, 59.94, 60, 120])}</select></label>
    <small>Match the original frame rate for clean cuts. For clips with uneven timing, choose the closest rate.</small>
  </details>
  <small data-restore-note></small>
`

export function readTiming(field) {
  return {
    speed: +field('speed').value,
    repeats: +field('repeats').value,
    frameRate: +field('frameRate').value,
    cadence: +field('cadence').value,
    smoothing: field('smoothing').value,
    restoration: field('restoration').value,
    bridge: field('smoothing').value === 'flow' && field('bridge').checked,
  }
}

export function explainTiming($, settings, total) {
  const { smoothing, restoration, speed, frameRate, cadence } = settings
  const flow = smoothing === 'flow'
  const clean = restoration !== 'none'
  $('[data-bridge]').hidden = !flow
  $('.movieRate').hidden = !flow && !clean
  const lines = ['Output ' + total.toFixed(2) + ' s at ' + frameRate + ' fps.']
  if (speed < 1 && !settings.mute) lines.push('Sound slows and drops in pitch with the clip.')
  if (flow || clean) lines.push('Render to see cleanup and motion changes. Cuts are kept separate.')
  if (flow && frameRate <= speed * cadence)
    lines.push('Choose a higher export rate or slow the clip to add more frames.')
  if (restoration === 'ai')
    lines.push('The built-in AI enlarges each frame 2× before resizing. Try one second first.')
  if (total > 90) lines.push('Shorten the clip to keep the output under 90 seconds.')
  $('[data-restore-note]').textContent = lines.join(' ')
}
