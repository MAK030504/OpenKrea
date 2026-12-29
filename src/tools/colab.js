import { dimensions, promptWithStyle } from './references.js'

export function imageJob(state, images, seed) {
  return {
    format: 'openkrea-image/1',
    prompt: promptWithStyle(state.draft || '', state.style),
    ...dimensions(state.aspect, 1024),
    seed,
    redraw: +state.redraw,
    ...(images ? { reference: images.toDataURL().split(',')[1] } : {}),
  }
}

export function colab({ $, signal, state, save, upload, go, reference, readSeed }) {
  const dialog = $('colabDialog')
  dialog.innerHTML = `
    <h2>Google Colab</h2>
    <div class="stack">
      <p>Render one image in a private GPU notebook. Review model terms, GPU availability and costs before running.</p>
      <a download="Studio-Colab.ipynb" href="${new URL('../../runtime/Studio-Colab.ipynb', import.meta.url).href}">Download notebook</a>
      <button id="exportJob">Export image job</button>
      <small id="jobPrivacy"></small>
      <a target="_blank" rel="noopener noreferrer" href="https://colab.research.google.com/">Open Google Colab ↗</a>
      <p>Upload the notebook and keep Z-Image Turbo selected. Step 1 checks the GPU before downloading 12.17 GB. SDXL is optional and has use restrictions. In step 3 enable <b>import_openkrea_job</b> and choose your job JSON. Download the PNG and stop the runtime. Files records this import as Colab. It cannot verify which model made the image.</p>
      <button id="returnColab" class="primary">Import result to Files</button>
      <button id="closeColab">Close</button>
    </div>`
  $('openColab').onclick = () => {
    $('jobPrivacy').textContent =
      'The job contains your prompt, style text, size, seed' +
      (state.refs.length ? ' and blended reference image.' : '.') +
      ' Upload only to a trusted notebook.'
    dialog.showModal()
  }
  $('closeColab').onclick = () => dialog.close()
  $('exportJob').onclick = () => {
    try {
      const job = imageJob(state, reference(), readSeed())
      save(new Blob([JSON.stringify(job)], { type: 'application/json' }), 'image-job.json')
    } catch (e) {
      $('jobPrivacy').textContent = e.message
    }
  }
  $('returnColab').onclick = () => {
    dialog.close()
    upload(() => {
      if (!signal.aborted) go('files')
    }, 'Colab')
  }
}
