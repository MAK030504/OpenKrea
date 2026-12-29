import { sharpen } from './frame-detail.js'
import { ChevronDown, Image as Picture, Plus, Globe } from 'lucide'
import { photos } from '../photos.js'
import { catalog } from './discover.js'
import { detailLayer, matchColors } from './enhance-detail.js'
import { localVideo } from './local-video.js'
import { option } from './controls.js'
import { chooseProject, listProjects } from './saved-projects.js'
const info = {
  enhancer: ['Upscale images and adjust contrast, saturation and detail in your browser.', 12],
  video: ['Animate an image into a video with camera moves and timing controls.', 4],
  ads: ['Create a campaign image with your product, headline and brand colors.', 14],
}
function slider(id, label, value, min, max) {
  return (
    '<label>' +
    label +
    '<input type="range" id="' +
    id +
    '" min="' +
    min +
    '" max="' +
    max +
    '" value="' +
    value +
    '"></label>'
  )
}
export function assetEditor(context) {
  const {
    screen,
    $,
    src,
    id,
    ico,
    badge,
    label,
    openAsset,
    openTool,
    routeData,
    assets,
    upload,
    toast,
    save,
    place,
    go,
    keep,
    signal,
    state,
    db,
  } = context
  if (id === 'motion' && !src)
    return import('./motion-templates.js').then(({ motionStart }) =>
      signal.aborted ? undefined : motionStart(context),
    )
  if (id === 'edit')
    return import('./photo-editor.js').then(({ photoEditor }) =>
      signal.aborted ? undefined : photoEditor(context),
    )
  if (id === 'video' && (routeData?.frames || routeData?.restore || routeData?.resume))
    return import('./sequence.js').then((module) =>
      signal.aborted ? undefined : module.sequence(context),
    )
  const kit = id === 'ads' ? routeData?.kit : null
  if (id === 'enhancer' && routeData?.image) return editor(id, routeData.image)
  if (src || kit?.image) return editor(id, src || kit.image)
  landing(id)
  function landing(id) {
    const [caption, pic] = info[id]
    const choose = (src) => openAsset(id, src)
    if (id === 'ads') {
      screen.innerHTML = `<section class="campaignStart">
        <h1>${badge('ads')}${label('ads')}</h1>
        <p>Build a campaign from your website or a product photo.</p>
        <div class="campaignChoices">
          <button id="brandWebsite">${ico(Globe)}Import from website</button>
          <button id="savedAsset">${ico(Picture)}Select asset</button>
        </div>
        <button id="openKit">Set up a brand kit manually</button>
        <div class="row"><button id="uploadPhoto">Upload product</button><button id="adCutout">Remove background</button></div>
      </section>`
      $('brandWebsite').onclick = () => openTool('ad-studio', { importBrand: true })
      $('savedAsset').onclick = () => assets(choose)
      $('uploadPhoto').onclick = () => upload(choose)
      $('openKit').onclick = () => go('ad-studio')
      $('adCutout').onclick = () => go('remove')
      return
    }
    screen.innerHTML =
      '<div class="modelbar"><button id="samplePick"><span>Source</span> Browser ' +
      ico(ChevronDown) +
      '</button></div><div class="landing"><div class="intro ' +
      (id === 'enhancer' ? 'enhance-photo' : '') +
      '"><img src="' +
      photos[pic] +
      '"><h1>' +
      badge(id) +
      label(id) +
      '</h1><p>' +
      caption +
      '</p><div class="row"><button id="uploadPhoto">' +
      ico(Plus) +
      'Upload</button><button id="savedAsset">' +
      ico(Picture) +
      'Select asset</button></div><small>PNG, JPEG or WebP · 25 MB</small></div></div>'
    const routes = {
      video: ['film', 'animate', 'video-editor', 'lipsync'],
      enhancer: ['video-enhancer', 'vectorize'],
    }
    const nav = document.createElement('div')
    nav.className = 'relatedTools'
    for (const tool of routes[id]) {
      const btn = document.createElement('button')
      btn.textContent = label(tool) + ' ↗'
      btn.onclick = () => go(tool)
      nav.append(btn)
    }
    screen.querySelector('.intro').append(nav)
    $('samplePick').onclick = $('savedAsset').onclick = () => assets(choose)
    $('uploadPhoto').onclick = () => upload(choose)
    if (id === 'enhancer') {
      $('samplePick').innerHTML = '<span>Model</span> Browser · RDN ' + ico(ChevronDown)
      const models = document.createElement('dialog')
      models.className = 'videoModels'
      models.innerHTML =
        '<div class="row"><h2>Enhance</h2><span class="space"></span><button aria-label="Close model selector">×</button></div><button>Resize and sharpen · Browser</button><button>AI upscale 2× · RDN</button><button>Creative details · ComfyUI</button><button>Video Enhancer</button>'
      const [close, resize, rdn, details, video] = models.querySelectorAll('button')
      close.onclick = () => models.close()
      resize.onclick = () => {
        models.close()
        assets(choose)
      }
      for (const [b, mode] of [
        [rdn, 'rdn'],
        [details, 'details'],
      ])
        b.onclick = () => {
          models.close()
          assets((image) => openTool('enhancer', { image, mode }))
        }
      video.onclick = () => go('video-enhancer')
      screen.append(models)
      $('samplePick').onclick = () => models.showModal()
    }
    if (id === 'video') {
      const trigger = $('samplePick')
      const textVideo = context.textVideo
      trigger.innerHTML =
        '<span>Model</span> ' +
        (textVideo ? 'Wan 2.1 VACE' : 'Camera motion') +
        ' ' +
        ico(ChevronDown)
      const menu = document.createElement('dialog')
      menu.className = 'videoModels'
      menu.innerHTML =
        '<div class="row"><h2>Video models</h2><span class="space"></span><button aria-label="Close model selector">×</button></div><button><b>Camera motion</b><small>Browser · Select a still image</small></button>'
      menu.querySelector('button').onclick = () => menu.close()
      menu.lastElementChild.onclick = () => {
        menu.close()
        assets(choose)
      }
      for (const [model, route, host, caption] of catalog.filter(([, route]) =>
        ['film', 'animate', 'recast', 'lipsync'].includes(route),
      )) {
        const entry = document.createElement('button')
        entry.innerHTML = '<b>' + model + '</b><small>' + caption + ' · ' + host + ' · Paid</small>'
        entry.onclick = () => {
          menu.close()
          openTool(route, {
            compose: true,
            prompt: textVideo && route === 'film' ? state.videoPrompt : undefined,
          })
        }
        menu.append(entry)
      }
      screen.append(menu)
      trigger.onclick = () => menu.showModal()
      const welcome = screen.querySelector('.landing')
      welcome.className = 'videoStudio'
      if (textVideo) {
        welcome.classList.add('filmStudio')
        welcome.innerHTML = `<section class="videoComposer">
          <div class="row"><b>Text to video</b><small>Local Wan · 3–5 seconds · Silent MP4</small></div>
          <div class="row videoPrompt"><textarea aria-label="Video draft" maxlength="2000" placeholder="Describe a scene and its movement…"></textarea>
          <button class="primary" id="localVideo">Local video</button><button id="composeMedia">Paid Wan draft ↗</button></div>
          <div class="row"><button id="filmShots">Animate stills</button><button id="filmEditor">Edit a video</button><small>Review saved fal jobs in Paid Wan draft.</small></div>
        </section>`
        const prompt = welcome.querySelector('textarea')
        prompt.value = state.videoPrompt = routeData?.returnDraft ?? state.videoPrompt ?? ''
        prompt.oninput = () => (state.videoPrompt = prompt.value)
        localVideo(context, { menu, prompt })
        $('composeMedia').onclick = () => openTool('film', { compose: true, prompt: prompt.value })
        $('filmShots').onclick = () => go('video')
        $('filmEditor').onclick = () => go('video-editor')
        return
      }
      const quick = screen.querySelector('.intro .row')
      const videoText = document.createElement('div')
      videoText.className = 'videoStart'
      videoText.innerHTML = `<div class="shotStack"><img alt="" src="${photos[0]}"><img alt="" src="${photos[4]}"><img alt="" src="${photos[6]}"></div>
        <h1>Make a video</h1>
        <p>Set the camera, order your shots and cut between stills.</p>
        <div class="row"><button id="sequenceStart" class="primary">Create sequence</button><button id="sequenceDemo">Try example</button></div>
        <div class="row"><button id="sequenceResume">Continue draft</button><button id="sequenceRestore" hidden>Open saved project</button></div>`
      const panel = document.createElement('section')
      panel.className = 'videoComposer'
      panel.innerHTML = `<div class="row"><b>Camera motion</b><small>One still · Browser</small></div>
        <div class="row videoPrompt"><textarea aria-label="Video draft" maxlength="2000" placeholder="Describe a scene for text to video…"></textarea>
        <button class="primary" id="localVideo">Local video</button><button id="wanDraft">Paid Wan draft ↗</button></div>`
      panel.firstElementChild.append(quick)
      panel.append(nav)
      welcome.replaceChildren(videoText, panel)
      $('sequenceStart').onclick = () => assets((src) => openTool('video', { frames: [src] }))
      $('sequenceDemo').onclick = () =>
        openTool('video', { frames: [photos[0], photos[4], photos[6]], name: 'Across the valley' })
      $('sequenceResume').hidden = !state.sequence
      $('sequenceResume').onclick = () => openTool('video', { resume: true })
      const restore = $('sequenceRestore')
      const unavailable = () => toast('Saved sequences unavailable.')
      restore.onclick = () =>
        chooseProject({
          ...context,
          tool: 'video-sequence-v1',
          title: 'Saved sequences',
          open: (id) => openTool('video', { restore: id }),
          note: toast,
        }).catch(unavailable)
      listProjects(db, 'video-sequence-v1')
        .then((saved) => {
          if (saved.length && !signal.aborted) restore.hidden = false
        })
        .catch(unavailable)
      const prompt = panel.querySelector('textarea')
      prompt.value = state.videoPrompt || ''
      prompt.oninput = () => (state.videoPrompt = prompt.value)
      localVideo(context, { menu, prompt })
      $('wanDraft').onclick = () => openTool('film', { compose: true, prompt: prompt.value })
    }
  }
  async function editor(id, src) {
    const img = new Image()
    img.src = src
    try {
      await img.decode()
    } catch {
      return toast('Could not decode image.')
    }
    if (signal.aborted) return
    const clip = ['motion', 'video'].includes(id),
      enhance = id === 'enhancer',
      text = ['motion', 'ads'].includes(id)
    screen.innerHTML =
      '<div class="editDesk"><div id="picture"><canvas id="result"></canvas><canvas id="before"></canvas></div><section class="properties"><h2>' +
      badge(id) +
      label(id) +
      '</h2><button id="change">Change image</button>' +
      (clip
        ? option('moves', 'Camera', ['Push in', 'Pull back', 'Pan right', 'Pan left']) +
          slider('duration', 'Seconds', 3, 1, 10)
        : '') +
      (enhance
        ? option('scale', 'Scale', ['2×', '1×', '4×']) +
          slider('compare', 'Compare', 50, 0, 100) +
          slider('sharp', 'Sharpness', 28, 0, 100) +
          '<button id="superResolution">AI upscale 2×</button><small id="aiInfo">Local neural model · RGB images up to 2048 px per side.</small>' +
          '<details id="creativeDetail"><summary>Creative details · ComfyUI</summary><textarea id="detailPrompt" aria-label="Detail prompt" maxlength="1800" placeholder="Describe the detail to recover…"></textarea>' +
          slider('denoiseDetail', 'AI strength', 33, 5, 100) +
          slider('resemblance', 'Resemblance', 38, 0, 100) +
          '<label>Match color<input id="detailColor" type="checkbox" checked></label><button id="enhanceDetail">Generate details</button><button id="clearDetail" hidden>Clear details</button><small id="detailInfo">Local redraw may change the image. Strength affects the next run.</small></details>'
        : option('aspect', 'Crop', ['Original', '1:1', '4:5', '9:16', '16:9'])) +
      (text
        ? '<input id="headline" placeholder="Headline" value="Into the wild" maxlength="55"><input id="tagline" placeholder="Tagline" value="Explore the collection" maxlength="60"><label>Text color<input type="color" id="letterColor" value="#ffffff"></label>' +
          slider('placement', 'Position', 75, 15, 90)
        : '') +
      slider('light', 'Brightness', 100, 20, 180) +
      slider('contrast', 'Contrast', enhance ? 115 : 100, 20, 180) +
      slider('color', 'Saturation', 100, 0, 200) +
      '<small id="resolutionInfo"></small>' +
      (clip
        ? '<button class="primary" id="record">Export video</button>'
        : '<button class="primary" id="keep">Save to Files</button>') +
      '<button id="exportArt">Download PNG</button><button id="send">Send to Realtime</button></section></div>'
    const c = $('result')
    if (id === 'motion') {
      const studio = document.createElement('button')
      studio.textContent = 'Edit keyframes ↗'
      studio.onclick = () =>
        openTool('motion-studio', {
          image: src,
          headline: $('headline').value,
          tagline: $('tagline').value,
          color: $('letterColor').value,
          seconds: +$('duration').value,
        })
      $('change').after(studio)
    }
    if (clip) {
      const cut = document.createElement('button')
      cut.textContent = 'Build sequence'
      cut.onclick = () => openTool('video', { frames: [src] })
      screen.querySelector('.properties').append(cut)
    }
    let mark
    if (kit) {
      $('headline').value = kit.title
      $('tagline').value = kit.cta
      $('letterColor').value = kit.ink
      if (kit.logo) {
        mark = new Image()
        mark.src = kit.logo
        await mark.decode()
        if (signal.aborted) return
      }
    }
    if (id === 'ads') {
      const kitButton = document.createElement('button')
      kitButton.textContent = 'Brand kit with this product'
      kitButton.onclick = () => openAsset('ad-studio', src)
      screen.querySelector('.properties').append(kitButton)
    }
    const ctx = c.getContext('2d'),
      before = $('before'),
      box = $('picture')
    let ai, generated, matched
    if (enhance) {
      const action = $('enhanceDetail'),
        status = $('detailInfo')
      $('creativeDetail').open = routeData?.mode === 'details'
      action.onclick = async () => {
        const prompt = $('detailPrompt').value.trim()
        if (!prompt) return (status.textContent = 'Write a prompt first.')
        if (context.runner.mode() !== 'comfyui') return context.runner.pair('comfyui')
        action.disabled = true
        status.textContent = 'Redrawing locally…'
        try {
          generated = await detailLayer(
            context.runner,
            img,
            prompt,
            +$('denoiseDetail').value / 100,
            signal,
          )
          matched = matchColors(generated, img)
          $('clearDetail').hidden = false
          status.textContent =
            'Detail layer · ' +
            generated.width +
            ' × ' +
            generated.height +
            ' px. Adjust resemblance to mix with the source.'
          draw()
        } catch (e) {
          if (!signal.aborted) status.textContent = e.message
        } finally {
          action.disabled = false
        }
      }
      $('clearDetail').onclick = () => {
        generated = matched = null
        $('clearDetail').hidden = true
        status.textContent = 'Detail layer removed.'
        draw()
      }
      const button = $('superResolution'),
        info = $('aiInfo')
      button.onclick = async () => {
        if (ai) {
          ai = null
          button.textContent = 'AI upscale 2×'
          info.textContent = 'Local resize'
          $('scale').disabled = false
          draw()
          return
        }
        button.disabled = true
        info.textContent = 'Loading local model…'
        try {
          const { upscale } = await import('./upscale.js')
          ai = await upscale(img, signal, (n) => (info.textContent = 'Processing · ' + n + '%'))
          if (signal.aborted) return
          $('scale').value = '2×'
          $('scale').disabled = true
          button.textContent = 'Use conventional resize'
          info.textContent = 'UpscalerJS · RDN 2×'
          draw()
        } catch (e) {
          if (!signal.aborted) info.textContent = e.message
        } finally {
          button.disabled = false
        }
      }
    }
    before.hidden = !enhance
    function draw(t = 0) {
      const ratio = ($('aspect')?.value || 'Original').split(':')
      const ar = ratio.length === 2 ? ratio[0] / ratio[1] : img.width / img.height
      const mult = enhance ? parseInt($('scale').value) : 1
      const w = Math.min(img.width, img.height * ar),
        h = w / ar
      const m = Math.min(mult, (clip ? 1280 : 4096) / Math.max(w, h))
      const W = Math.max(2, Math.round((w * m) / 2) * 2),
        H = Math.max(2, Math.round((h * m) / 2) * 2)
      if (c.width !== W || c.height !== H) {
        c.width = W
        c.height = H
      }
      const move = $('moves')?.value
      const zoom = !clip
        ? 1
        : move === 'Push in'
          ? 1 + t * 0.25
          : move === 'Pull back'
            ? 1 + (1 - t) * 0.25
            : 1.3
      const x =
        (img.width - w / zoom) * (move === 'Pan right' ? t : move === 'Pan left' ? 1 - t : 0.5)
      const args = [img, x, (img.height - h / zoom) / 2, w / zoom, h / zoom, 0, 0, W, H]
      ctx.save()
      ctx.filter =
        'brightness(' +
        $('light').value +
        '%) contrast(' +
        $('contrast').value +
        '%) saturate(' +
        $('color').value +
        '%)'
      ctx.imageSmoothingQuality = 'high'
      if (ai) ctx.drawImage(ai, 0, 0, W, H)
      else ctx.drawImage(...args)
      if (generated) {
        ctx.globalAlpha = 1 - +$('resemblance').value / 100
        ctx.drawImage($('detailColor').checked ? matched : generated, 0, 0, W, H)
      }
      ctx.restore()
      if (enhance) {
        before.width = W
        before.height = H
        before.getContext('2d').drawImage(...args)
        updateWipe()
        sharpen(c, +$('sharp').value / 100)
      }
      if (text) {
        const y = (H * +$('placement').value) / 100
        const x = W * 0.07 + (clip ? 0.04 * W * t : 0)
        ctx.fillStyle = $('letterColor').value
        ctx.shadowColor = '#0009'
        ctx.shadowBlur = W * 0.016
        const font = kit?.font || 'Inter Variable'
        if (kit) {
          const edge = Math.min(W, H)
          let left = x
          if (mark) {
            const scale = (edge * 0.13) / Math.max(mark.width, mark.height)
            ctx.drawImage(mark, x, edge * 0.05, mark.width * scale, mark.height * scale)
            left += mark.width * scale + edge * 0.025
          }
          ctx.font = '600 ' + edge * 0.043 + 'px "' + font + '"'
          ctx.fillText(kit.brand, left, edge * 0.13, W - left - x)
          ctx.fillStyle = kit.accent
          ctx.fillRect(x, y - W * 0.09, W * 0.12, edge * 0.009)
          ctx.fillStyle = $('letterColor').value
        }
        ctx.font = '650 ' + W * 0.083 + 'px "' + font + '", sans-serif'
        ctx.fillText($('headline').value, x, y, W * 0.83)
        ctx.font = '450 ' + W * 0.033 + 'px "' + font + '", sans-serif'
        ctx.fillText($('tagline').value, x, y + Math.min(H * 0.07, W * 0.06), W * 0.82)
        ctx.shadowBlur = 0
      }
      $('resolutionInfo').textContent =
        W +
        ' × ' +
        H +
        (clip
          ? ' · ' + $('duration').value + ' s'
          : enhance
            ? ai
              ? ' · Neural super-resolution'
              : ' · Local resize and sharpening'
            : ' · Local processing')
    }
    function updateWipe() {
      before.style.clipPath = 'inset(0 ' + (100 - $('compare').value) + '% 0 0)'
    }
    let frame, recorder
    const loop = (ms) => {
      draw(((ms / 1000) % +$('duration').value) / +$('duration').value)
      frame = requestAnimationFrame(loop)
    }
    if (clip) frame = requestAnimationFrame(loop)
    else {
      draw()
      screen.querySelector('.properties').oninput = (e) => {
        if (['detailPrompt', 'denoiseDetail'].includes(e.target.id)) return
        if (e.target.id === 'compare') updateWipe()
        else draw()
      }
    }
    signal.addEventListener(
      'abort',
      () => {
        cancelAnimationFrame(frame)
        if (recorder) {
          recorder.onstop = null
          if (recorder.state === 'recording') recorder.stop()
          recorder.stream.getTracks().forEach((t) => t.stop())
        }
      },
      { once: true },
    )
    if (enhance && routeData?.mode === 'rdn') $('superResolution').click()
    $('change').onclick = () => assets((src) => openAsset(id, src))
    $('exportArt').onclick = () => c.toBlob((blob) => save(blob, id + '.png'))
    $('send').onclick = () => {
      go('realtime')
      place(c.toDataURL())
    }
    if (!clip)
      $('keep').onclick = () => {
        keep(c.toDataURL(), label(id) + ' · ' + new Date().toLocaleTimeString())
        go('files')
      }
    else
      $('record').onclick = () => {
        if (!window.MediaRecorder || !c.captureStream)
          return toast('This browser does not support recording.')
        cancelAnimationFrame(frame)
        const btn = $('record'),
          chunks = [],
          seconds = +$('duration').value
        btn.disabled = true
        btn.textContent = 'Recording…'
        const stream = c.captureStream(30)
        recorder = new MediaRecorder(stream, { videoBitsPerSecond: 6000000 })
        recorder.ondataavailable = (e) => chunks.push(e.data)
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop())
          save(
            new Blob(chunks, { type: recorder.mimeType }),
            id + (recorder.mimeType.includes('mp4') ? '.mp4' : '.webm'),
          )
          btn.disabled = false
          btn.textContent = 'Export video'
          frame = requestAnimationFrame(loop)
        }
        draw(0)
        recorder.start()
        const start = performance.now()
        const step = (ms) => {
          const t = (ms - start) / 1000 / seconds
          draw(Math.min(1, t))
          if (t >= 1) recorder.stop()
          else frame = requestAnimationFrame(step)
        }
        frame = requestAnimationFrame(step)
      }
  }
}
