// Render project-owned layouts directly from the local art module and saved runs.
// No server, model, credentials or remote assets. Run after npm ci.
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'

const here = (name) => new URL(name, import.meta.url)
async function asset(file, type) {
  return 'data:' + type + ';base64,' + (await readFile(here(file))).toString('base64')
}
const font = await asset(
  '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2',
  'font/woff2',
)
const logo = await asset('logo-on-dark.svg', 'image/svg+xml')
const art = await asset('../../src/art.js', 'text/javascript')
const photo = await asset('../runs/image/output.png', 'image/png')
const icon = await asset('../runs/workflow/output.png', 'image/png')
const common = `@font-face {font-family:Inter;src:url(${font});font-weight:100 900}
  * {box-sizing:border-box;margin:0}
  body {font-family:Inter,sans-serif;background:#131517;color:#fbf9ef}
  main {position:absolute;inset:0}
  h1 {font-weight:620;letter-spacing:-.067em;line-height:1.02}
  .brand {height:3.4vw}
  .tag {font-weight:570;letter-spacing:.14em;font-size:1vw;color:#b7b9bb}
  .label {display:flex;align-items:center;gap:1vw}
  .label:before {content:'';background:#f5da68;width:.75vw;height:.75vw;border-radius:100%}
  em {font-style:normal;color:#f5da68}
  .hero {padding:4vw 4.5vw;display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start}
  .still {position:absolute;right:2vw;top:2vw;width:calc(100vh - 4vw);border-radius:1.5vw}
  .hero h1 {font-size:6vw;margin-top:2.2vw}
  .hero h1 em {display:block}
  .hero p {font-size:1.79vw;line-height:1.45;letter-spacing:-.02em;color:#c9c9c9;margin-top:1.7vw}
  .note {display:flex;align-items:center;gap:1vw;color:#bcbdc0;font-size:1.18vw;letter-spacing:.01em}
  .note b {font-weight:520;color:#faf7ee}
  .note i {font-style:normal;color:#626467}
  .mini {width:4vw;border-radius:.6vw;image-rendering:pixelated}
  .social h1 {font-size:6.45vw}
  .social .brand {height:4.2vw}
  .social p {font-size:1.95vw}
  .social .tag {font-size:1.1vw}
  .gallery {padding:3.5vw 4vw;display:flex;flex-direction:column;justify-content:space-between}
  .gallery header,footer,figcaption {display:flex;justify-content:space-between;align-items:center}
  .gallery h1 {font-size:4.5vw}
  .gallery section {display:grid;grid-template-columns:repeat(4,1fr);gap:1.3vw}
  canvas {width:100%;display:block;border-radius:.85vw}
  figcaption {margin-top:1.2vw;font-size:1.6vw;letter-spacing:-.035em}
  footer {padding-top:1.4vw;border-top:1px solid #36393d;font-size:1.25vw;color:#c9c9c9}
  footer span {display:flex;gap:.55vw}
  footer i {display:block;width:1.25vw;height:1.25vw;border-radius:100%}
`
function cover(social) {
  return `<main class="hero ${social ? 'social' : ''}">
    <img class="brand" src="${logo}">
    <img class="still" src="${photo}">
    <div>
      <div class="tag label">${social ? 'OPEN SOURCE STUDIO' : 'LOCAL IMAGE GENERATION'}</div>
      ${
        social
          ? '<h1>Make an image.<em>Save the steps.</em></h1><p>Draw, edit and build reusable workflows<br>in your browser.</p>'
          : '<h1>Still life with<em>lemon light.</em></h1><p>One prompt and a local model turned<br>a windowsill into a sunlit scene.</p>'
      }
    </div>
    ${
      social
        ? '<div class="note"><img class="mini" src="' +
          icon +
          '"><b>OpenKrea</b><i>/</i>Pixel art and local diffusion</div>'
        : '<div class="note"><b>Z-Image Turbo</b><i>/</i>768 × 768 px<i>/</i>Apple silicon</div>'
    }
  </main>`
}

const browser = await chromium.launch({
  ...(existsSync(chromium.executablePath()) ? {} : { channel: 'chrome' }),
  args: ['--disable-gpu', '--disable-background-networking'],
})
try {
  const page = await browser.newPage({ offline: true })
  await page.route('**/*', (route) => route.abort())
  for (const [name, width, height] of [
    ['hero-banner.webp', 1600, 900],
    ['social-preview.png', 1280, 640],
    ['canvas-showcase.webp', 1600, 900],
  ]) {
    const gallery = name === 'canvas-showcase.webp'
    const main = gallery
      ? `<main class="gallery">
        <header><img class="brand" src="${logo}"><span class="tag label">CANVAS STUDY &nbsp; 01</span></header>
        <h1>One drawing, <em>three print looks.</em></h1>
        <section></section>
        <footer>Drawn in OpenKrea &nbsp; / &nbsp; Live browser effects
          <span>${['#f8e9c5', '#edaf68', '#ef492d', '#2255b9', '#155344'].map((color) => '<i style="background:' + color + '"></i>').join('')}</span>
        </footer>
      </main>`
      : cover(name === 'social-preview.png')
    await page.setViewportSize({ width, height })
    await page.setContent(
      '<!doctype html><meta charset="utf-8"><style>' + common + '</style>' + main,
    )
    if (gallery)
      await page.evaluate(async (source) => {
        const { examples, render, looks } = await import(source)
        const canvas = document.createElement('canvas')
        canvas.width = canvas.height = 1024
        const c = canvas.getContext('2d')
        c.fillStyle = examples[0].paper
        c.fillRect(0, 0, 1024, 1024)
        for (const node of examples[0].nodes) {
          if (node.type === 'Line') {
            const [x, y, u, v] = node.points
            c.beginPath()
            c.moveTo(x, y)
            c.lineTo(u, v)
            c.strokeStyle = node.stroke
            c.lineWidth = node.strokeWidth
            c.stroke()
          } else {
            const path = new Path2D(node.data || '')
            if (node.type === 'Circle') path.arc(node.x, node.y, node.radius, 0, 2 * Math.PI)
            c.fillStyle = node.fill
            c.fill(path)
          }
        }
        for (const look of ['Original', ...Object.keys(looks).filter((n) => n !== 'Original')]) {
          const item = document.createElement('figure')
          const output = document.createElement('canvas')
          output.width = output.height = 1024
          render(canvas, output, look, 1)
          const caption = document.createElement('figcaption')
          caption.textContent = look
          item.append(output, caption)
          document.querySelector('section').append(item)
        }
      }, art)
    await page.evaluate(async () => {
      await Promise.all([...document.images].map((image) => image.decode()))
      await document.fonts.ready
    })
    assert(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth === innerWidth &&
          document.documentElement.scrollHeight === innerHeight &&
          (!document.querySelector('.still') ||
            document.querySelector('h1').getBoundingClientRect().right <
              document.querySelector('.still').getBoundingClientRect().left),
      ),
    )
    const png = await page.screenshot()
    const bytes = name.endsWith('.png')
      ? png
      : Buffer.from(
          await page.evaluate(
            async (source) => {
              const picture = new Image()
              picture.src = source
              await picture.decode()
              const canvas = document.createElement('canvas')
              canvas.width = picture.width
              canvas.height = picture.height
              canvas.getContext('2d').drawImage(picture, 0, 0)
              return canvas.toDataURL('image/webp', 0.96).split(',')[1]
            },
            'data:image/png;base64,' + png.toString('base64'),
          ),
          'base64',
        )
    await writeFile(here(name), bytes)
    console.log(name, width, height, bytes.length)
  }
} finally {
  await browser.close()
}
