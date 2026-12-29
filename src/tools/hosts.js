import { apps, archive } from './hosts-archive.js'
import { ArrowDownToLine, FileInput, ArrowUpRight } from 'lucide'
import license from '../../LICENSE?raw'
import './hosts.css'

const modules = import.meta.glob('../../hosts/*/*', {
  query: '?raw',
  import: 'default',
})

export function hosts({ screen, save, toast, signal, upload, openAsset, assets, params, ico, state }) {
  screen.innerHTML = `<section class="hostDesk">
    <div class="hostHeading"><h1>Desktop apps</h1><a href="#app">My devices</a></div>
    <p>Edit a texture or frame, then return a new PNG to your project without changing the original.</p>
    <nav aria-label="Choose a desktop app"></nav>
    <p class="hostExample">Try a square crop on your image, download it and bring the new PNG back.</p>
    <div class="hostFlow">
      <section>
        <h2></h2>
        <p data-setup></p>
        <button data-get>${ico(ArrowDownToLine)} Get plug-in</button>
      </section>
      <section>
        <h3>Open a selection</h3>
        <p data-take></p>
        <button class="primary" data-take-file>${ico(FileInput)} Choose PNG</button>
        <small>Opening a file saves it to Files in this browser. Only choose images you have permission to edit.</small>
      </section>
      <section>
        <h3>Return an edit</h3>
        <p>Use Download PNG in Edit, or choose an existing image below.</p>
        <button data-return>${ico(ArrowUpRight)} Choose saved image</button>
        <p data-put></p>
      </section>
    </div>
  </section>`
  const $ = (s) => screen.querySelector('.hostDesk ' + s)
  const links = $('nav')
  function show(app) {
    state.id = app.id
    for (const button of links.children)
      button.setAttribute('aria-pressed', button.dataset.id === app.id)
    $('h2').textContent = app.label + ' · ' + app.kind
    for (const slot of ['setup', 'take', 'put']) $('[data-' + slot + ']').textContent = app[slot]
    $('[data-get]').onclick = async () => {
      try {
        const zip = await archive(app, modules, license)
        if (!signal.aborted) save(zip, app.id + '.zip')
      } catch {
        toast('Could not load this plug-in. Check your connection and try again.')
      }
    }
    $('[data-return]').onclick = () => assets(async (src) => {
      try {
        const image = new Image()
        image.src = src
        await image.decode()
        if (signal.aborted) return
        const canvas = document.createElement('canvas')
        canvas.width = image.naturalWidth
        canvas.height = image.naturalHeight
        canvas.getContext('2d').drawImage(image, 0, 0)
        canvas.toBlob((blob) => save(blob, app.id + '-edit.png'))
      } catch {
        toast('Choose a local image from Files and try again.')
      }
    })
  }
  for (const app of apps) {
    const btn = document.createElement('button')
    btn.dataset.id = app.id
    btn.textContent = app.label
    btn.onclick = () => show(app)
    links.append(btn)
  }
  $('[data-take-file]').onclick = () => upload((src) => {
    if (!signal.aborted) openAsset('edit', src)
  })
  show(apps.find((app) => app.id === (params.get('app') || state.id)) || apps.find(app => app.id === 'photoshop'))
}
