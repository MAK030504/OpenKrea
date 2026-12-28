import tracer from 'imagetracerjs'
export function vector({ screen, $, src, assets, upload, flatten, save, signal, keep, go }) {
  if (signal.aborted) return
  screen.innerHTML = `<div class="editDesk"><div class="meshWindow"><img alt="Vector preview" id="svgPreview"></div>
    <div class="properties"><h2>Vectorize</h2><div class="row"><button id="vecUpload">Upload</button><button id="vecPick">Select asset</button></div>
    <label>Colors<select id="colors"><option>4</option><option selected>8</option><option>16</option><option>32</option></select></label>
    <label>Detail<input type="range" min="0" max="24" value="15" id="detail"></label>
    <small id="vectorInfo"></small><button class="primary" id="svgSave">Download SVG</button><button id="vectorRaster">Save PNG to Files</button></div></div>`
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  let file,
    url,
    seq = 0
  async function choose(source) {
    const stamp = ++seq
    const image = new Image()
    image.src = source
    await image.decode()
    if (signal.aborted || stamp !== seq) return
    const scale = Math.min(1, 768 / Math.max(image.width, image.height))
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
    trace()
  }
  function trace() {
    const svg = tracer.imagedataToSVG(ctx.getImageData(0, 0, canvas.width, canvas.height), {
      numberofcolors: +$('colors').value,
      pathomit: 25 - $('detail').value,
      roundcoords: 2,
    })
    file = new Blob([svg], { type: 'image/svg+xml' })
    URL.revokeObjectURL(url)
    url = URL.createObjectURL(file)
    $('svgPreview').src = url
    $('vectorInfo').textContent =
      (svg.match(/<path/g) || []).length + ' paths · ' + Math.ceil(file.size / 1024) + ' KB'
  }
  $('colors').onchange = $('detail').onchange = trace
  $('vecPick').onclick = () => assets(choose)
  $('vecUpload').onclick = () => upload(choose)
  $('svgSave').onclick = () => save(file, 'trace.svg')
  $('vectorRaster').onclick = () => {
    const out = canvas.cloneNode()
    out.getContext('2d').drawImage($('svgPreview'), 0, 0)
    keep(out.toDataURL(), 'Vector preview')
    go('files')
  }
  signal.addEventListener('abort', () => URL.revokeObjectURL(url), { once: true })
  return choose(src || flatten().toDataURL())
}
