import { Upload, Menu } from 'lucide'
import './asset-entry.css'

export function entryNav(host, ico) {
  host.insertAdjacentHTML(
    'afterbegin',
    `    <nav>
      <a class="entryBrand" href="#home">OpenKrea</a>
      <div class="entryLinks">
      <a href="#apps">Apps</a><a href="#image">Image</a><a href="#video">Video</a><a href="#enhancer">Enhancer</a>
      <a href="#nodes">Workflows</a><a href="#edit">Edit</a><a href="#realtime">Realtime</a></div>
      <div class="row"><a class="entryOpen" href="#home">Open studio</a><a href="#files">Files</a><button aria-label="Show tools" aria-expanded="false">${ico(Menu)}</button></div>
    </nav>`,
  )
  const nav = host.querySelector('nav')
  const more = nav.querySelector('button')
  more.onclick = () => more.setAttribute('aria-expanded', nav.classList.toggle('opened'))
}

// Public tool links can open directly here, without a project or provider.
export function assetEntry(
  { screen, signal, upload, assets, ico, openAsset, id },
  {
    title,
    subtitle,
    detail,
    example,
    before,
    after,
    beforeLabel = 'Original',
    afterLabel = 'Result',
    tip,
    controls,
    action,
  },
) {
  if (signal.aborted) return
  screen.innerHTML = `<div class="assetEntry">
    <div class="entryBody">
      <section>
        <div class="entryTrail"><a href="#home">OpenKrea</a> / <a href="#apps">Apps</a> / ${title}</div>
        <h1>${title}</h1>
        <p>${subtitle}</p>
        <div class="entryDrop"><button data-choose>${ico(Upload)} Upload image</button>
          <button data-assets>Choose from Files</button>
        </div>
        ${detail ? `<small>${detail}</small>` : ''}
      </section>
      <div class="entryDemo">
        <span>${beforeLabel}</span><span>${afterLabel}</span>
        <input aria-label="Compare example" type="range" min="0" max="100" value="38">
      </div>
    </div>
    <section class="entryTips"><div><h2>Try it on this device</h2><button data-example>Open example</button></div><div><p>${tip}</p>${action || ''}</div></section>
    ${controls || ''}
  </div>`
  const $ = (s) => screen.querySelector(s)
  const choose = (src) => {
    if (!signal.aborted) openAsset(id, src)
  }
  $('[data-choose]').onclick = () => upload(choose)
  $('[data-assets]').onclick = () => assets(choose)
  $('[data-example]').onclick = () => choose(example)
  entryNav($('.assetEntry'), ico)
  const demo = $('.entryDemo'),
    range = demo.querySelector('input')
  before.classList.add('entryBefore')
  demo.prepend(before, after)
  const compare = () => (before.style.clipPath = 'inset(0 ' + (100 - range.value) + '% 0 0)')
  range.oninput = compare
  compare()
}
