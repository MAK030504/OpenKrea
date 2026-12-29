import { inspectTracks } from './transfer-tracks.js'
import { transferReview } from './transfer-review.js'
import { pictureFile } from './references.js'

const descriptions = {
  recast: 'Change a person or outfit in a clip. Try the same presenter from two angles using the same description for both pictures.',
  'motion-transfer': 'Animate a character with movement from a video. Try a drawing and a clip of someone waving with their head and hands in view.',
}

function portrait(swap, first) {
  return `<fieldset data-reference data-source="portrait">
    <legend>${swap ? 'Reference picture' : 'Character picture'}</legend>
    <label>Choose a picture<input type="file" name="portrait" required accept="image/png,image/jpeg,image/webp"></label>
    <button type="button" data-files>From Files</button>
    <img hidden alt="Picture for this edit">
    ${swap ? '<label>What to replace<input name="target" required maxlength="300" placeholder="The presenter on the left"></label>' : ''}
    <label><input type="checkbox" name="portraitRights" required> I have permission to upload and use this picture.</label>
    ${first ? '' : '<button type="button" data-remove>Remove picture</button>'}
  </fieldset>`
}

export function transferFields(id) {
  const swap = id === 'recast'
  const sync = id === 'lipsync'
  return `<section class="transferFields">
    ${sync ? `<label>Start with<select name="speechMode">
        <option value="lipsync">Video and recording</option>
        <option value="portrait-audio">Portrait and recording</option>
        <option value="portrait-script">Portrait and script</option>
      </select></label>
      <label data-video>Model<select name="lipModel">
        <option value="lipsync-2">Sync Lipsync 2</option><option value="lipsync-2-pro">Sync Lipsync 2 Pro · higher cost</option>
      </select></label>
      <fieldset data-photo hidden disabled><legend>VEED Fabric</legend>
        <label>Portrait<input type="file" name="photo" required accept="image/png,image/jpeg,image/webp"></label>
        <button type="button" data-files>From Files</button><img hidden alt="Speaking portrait">
        <label>Output size<select name="resolution"><option>480p</option><option>720p</option></select></label>
      </fieldset>
      <fieldset data-script hidden disabled>
        <label>Speech<textarea name="script" required maxlength="2000" rows="3" placeholder="Welcome to my studio."></textarea></label>
        <label>Voice description<input name="voiceDescription" maxlength="500" placeholder="Soft, calm and unhurried"></label>
      </fieldset>` : `<p>${descriptions[id]}</p>`}
    ${swap ? `<label>Model<select name="editModel">
      <option value="recast">Kling O1</option><option value="recast-standard">Kling O3 Standard</option>
      <option value="recast-pro">Kling O3 Pro</option><option value="recast-4k">Kling O3 4K</option>
    </select></label>` : ''}
    <fieldset data-video>
      <label>Source video<input type="file" name="video" required accept="video/mp4,video/quicktime${sync ? ',video/webm' : ''}"></label>
      <video controls playsinline hidden id="faceVideo"></video>
    </fieldset>
    ${sync ? `<fieldset data-recording>
        <label>Speech track<input type="file" name="audio" required accept="audio/wav,audio/mpeg,audio/ogg,audio/mp4,audio/aac"></label>
        <audio id="faceAudio" hidden controls></audio>
      </fieldset>
      <label data-video>When lengths differ<select name="syncMode">
        <option value="cut_off">Trim to the shorter track</option>
        <option value="loop">Repeat the video</option>
        <option value="bounce">Play forward and back</option>
        <option value="silence">Fill with silence</option>
        <option value="remap">Adjust timing to fit</option>
      </select></label>` :
      `${swap ? '<small data-limits>MP4 or MOV · 3–10 seconds · 720–2160 pixels per side · 24–60 frames per second</small>' :
        `<label>Which way should the character face?<select name="orientation">
          <option value="video">Follow the video · up to 30 seconds</option>
          <option value="image">Follow the picture · up to 10 seconds</option>
        </select></label><small>MP4 or MOV and one picture, at least 340 pixels per side.</small>`}
      <div class="transferPictures">${portrait(swap, true)}</div>
      ${swap ? '<button type="button" data-add>Add another picture (up to 4)</button>' : ''}
      <label>Directions<textarea maxlength="1000" name="extra" placeholder="Optional details, such as a blue jacket"></textarea></label>
      <label><input type="checkbox" name="keepSound" checked> Keep sound from the video</label>`}
    <small>Use up to 11 MB in total. You’ll review this paid upload before anything goes to fal.</small>
    <label><input type="checkbox" name="rights" required> Everyone shown or heard agreed to this upload and edit.</label>
  </section>`
}

async function checkSource(id, file, video, orientation, extended) {
  if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration <= 0)
    throw Error('Wait for a playable video preview or choose a different clip.')
  if (id === 'lipsync') return
  const short = Math.min(video.videoWidth, video.videoHeight)
  if (id === 'motion-transfer') {
    const limit = orientation === 'image' ? 10 : 30
    if (short < 340 || video.duration > limit)
      throw Error('Use a clip at least 340 pixels per side and up to ' + limit + ' seconds.')
    return
  }
  if (extended) {
    if (video.duration < 3 || video.duration > 15 || short < 720 || Math.max(video.videoWidth, video.videoHeight) > 3840)
      throw Error('Use a 3–15 second clip between 720 and 3840 pixels per side.')
    return
  }
  if (video.duration < 3 || video.duration > 10.05 || short < 720 ||
    Math.max(video.videoWidth, video.videoHeight) > 2160)
    throw Error('Use a 3–10 second video between 720 and 2160 pixels per side.')
  const { fps } = await inspectTracks(file).catch(() => {
    throw Error('Could not read the frame rate. Export your clip as MP4 and try again.')
  })
  if (fps < 24 || fps > 60) throw Error('Choose a clip with 24–60 frames per second.')
}

export function bindTransfer({ id, form, signal, dataURL, toast, assets }) {
  const panel = form.querySelector('.transferFields')
  const field = name => form.elements.namedItem(name)
  const video = panel.querySelector('video')
  const audio = panel.querySelector('audio')
  const add = panel.querySelector('[data-add]')
  const pictures = panel.querySelector('.transferPictures')
  const previews = new Map()
  let revision = 0
  function clear(preview) {
    if (!previews.has(preview)) return
    preview.pause?.()
    preview.hidden = true
    preview.removeAttribute('src')
    URL.revokeObjectURL(previews.get(preview))
    previews.delete(preview)
  }
  signal.addEventListener('abort', () => previews.forEach((url, el) => clear(el)), { once: true })
  function revokeConsent() {
    revision++
    field('rights').checked = false
    for (const box of panel.querySelectorAll('[name=portraitRights]')) box.checked = false
  }
  const mode = () => field('speechMode')?.value || field('editModel')?.value || id
  const extended = () => mode().startsWith('recast-')
  function draw() {
    if (audio) {
      const photo = mode() !== 'lipsync'
      const script = mode() === 'portrait-script'
      for (const [key, enabled] of Object.entries({ video: !photo, recording: !script, photo, script })) {
        for (const el of panel.querySelectorAll('[data-' + key + ']')) {
          el.hidden = !enabled
          if ('disabled' in el) el.disabled = !enabled
          else el.querySelector('select').disabled = !enabled
          if (!enabled) el.querySelector('video,audio')?.pause()
        }
      }
    }
    if (add) panel.querySelector('[data-limits]').textContent = extended()
      ? 'MP4 or MOV · 3–15 seconds · 720–3840 pixels per side'
      : 'MP4 or MOV · 3–10 seconds · 720–2160 pixels per side · 24–60 frames per second'
  }
  function setFile(input, file) {
    const selection = new DataTransfer()
    if (file) selection.items.add(file)
    input.files = selection.files
    input.dispatchEvent(new Event('change', { bubbles: true }))
  }
  panel.addEventListener('click', event => {
    if (!event.target.matches('[data-files]')) return
    const input = event.target.closest('fieldset').querySelector('[type=file]')
    assets(async url => {
      try {
        const file = await pictureFile(url, { signal })
        if (form.inert || !input.isConnected) return
        if (!input.accept.split(',').includes(file.type)) throw Error('Choose a PNG, JPEG or WebP picture.')
        setFile(input, new File([file], 'From Files', { type: file.type }))
      } catch (error) { if (!signal.aborted) toast(error.message) }
    })
  })
  function resize(count) {
    if (!add) return
    while (pictures.childElementCount > count) {
      clear(pictures.lastElementChild.querySelector('img'))
      pictures.lastElementChild.remove()
    }
    while (pictures.childElementCount < count) pictures.insertAdjacentHTML('beforeend', portrait(true, false))
    add.hidden = pictures.childElementCount >= 4
  }
  if (add) {
    add.onclick = () => {
      if (pictures.childElementCount >= 4) return
      revokeConsent()
      resize(pictures.childElementCount + 1)
      pictures.lastElementChild.querySelector('input').focus()
    }
    pictures.onclick = event => {
      if (!event.target.matches('[data-remove]')) return
      const item = event.target.closest('fieldset')
      clear(item.querySelector('img'))
      item.remove()
      add.hidden = false
      revokeConsent()
    }
  }
  panel.oninput = ({ target }) => {
    revision++
    if (!['rights', 'portraitRights'].includes(target.name)) field('rights').checked = false
  }
  panel.onchange = ({ target }) => {
    if (target.type !== 'file') {
      if (!['rights', 'portraitRights'].includes(target.name)) field('rights').checked = false
      return draw()
    }
    revokeConsent()
    const item = target.closest('fieldset')
    const preview = target.name === 'video' ? video : target.name === 'audio' ? audio : item.querySelector('img')
    clear(preview)
    if (!target.files.length) return
    const url = URL.createObjectURL(target.files[0])
    previews.set(preview, url)
    preview.src = url
    preview.hidden = false
  }

  async function read() {
    const selected = revision
    const file = field('video').files[0]
    const files = [...panel.querySelectorAll('[type=file]:enabled')].map(input => input.files[0])
    if (files.some(item => !item?.size) || files.reduce((sum, item) => sum + item.size, 0) > 11_000_000)
      throw Error('Choose files that add up to 11 MB or less.')
    if (!field('rights').checked) throw Error('Confirm permission first.')
    const orientation = field('orientation')?.value
    if (audio && (!field('audio').matches(':disabled')) &&
        (!Number.isFinite(audio.duration) || audio.duration <= 0))
      throw Error('Wait for the speech preview or choose another recording.')
    if (mode().startsWith('portrait-')) {
      if (!panel.querySelector('[data-photo] img').naturalWidth) throw Error('Choose a readable portrait.')
      const request = { kind: mode(), photo: await dataURL(field('photo').files[0]),
        rights: true, resolution: field('resolution').value }
      if (mode() === 'portrait-script') {
        request.text = field('script').value.trim()
        if (!request.text) throw Error('Write a short script first.')
        request.voiceDescription = field('voiceDescription').value.trim()
      } else request.audio = await dataURL(field('audio').files[0])
      signal.throwIfAborted()
      if (revision !== selected) throw Error('Review the new selection first.')
      return request
    }
    await checkSource(id, file, video, orientation, extended())
    const request = { kind: mode(), video: await dataURL(file), rights: true, prompt: '' }
    if (audio) {
      request.lipModel = field('lipModel').value
      request.audio = await dataURL(field('audio').files[0])
      request.syncMode = field('syncMode').value
    } else {
      request.people = []
      for (const item of pictures.children) {
        if (!item.querySelector('[name=portraitRights]').checked)
          throw Error('Confirm permission for every picture.')
        const picture = item.querySelector('img')
        const { naturalWidth: width, naturalHeight: height } = picture
        if (!width || !height) throw Error('Wait for each picture to open or choose another one.')
        if (orientation && (Math.min(width, height) < 340 || width / height < 0.4 || width / height > 2.5))
          throw Error('Use a picture at least 340 pixels per side. Crop very tall or wide pictures first.')
        const target = item.querySelector('[name=target]')?.value.trim()
        if (!orientation && !target) throw Error('Describe what to replace for each picture.')
        const image = await dataURL(item.querySelector('[type=file]').files[0])
        request.people.push({ image, target, rights: true })
      }
      if (orientation) request.orientation = orientation
      request.prompt = field('extra').value
      request.keepSound = field('keepSound').checked
    }
    signal.throwIfAborted()
    if (revision !== selected) throw Error('Your selection changed. Review permission and try again.')
    return request
  }
  const review = (row, blob, entry) =>
    transferReview({ row, blob, entry, id, signal, toast, selected: () => field('video').files[0] })
  draw()
  return { read, review, draw, resize, setFile }
}
