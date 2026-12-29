import { get, set } from 'idb-keyval'
import { ArrowRight } from 'lucide'
import { render, looks } from '../art.js'
import { option } from './controls.js'
import { starterGraph, modules, renderGraph } from './pipeline.js'

export async function nodes(context) {
  const {
    screen,
    $,
    badge,
    ico,
    db,
    flatten,
    assets,
    toast,
    keep,
    go,
    signal,
    params,
    runner,
    openTool,
  } = context
  if (params.get('tab') === 'filters') {
    const saved = await get('workflow', db)
    return workflow(saved)
  }
  screen.innerHTML = `<div class="nodeLanding projectLanding">
    <div class="banner">
      <div class="nodeDemo" aria-hidden="true"></div>
      <h1>${badge('nodes')}Node Editor</h1>
      <p>Connect image models, local ComfyUI and browser effects to build reusable workflows.</p>
      <button class="primary" id="workflow">New Workflow ${ico(ArrowRight)}</button>
    </div>
    <div class="library"><div id="projectTabs"></div></div>
  </div>`
  const tabs = $('projectTabs')
  $('workflow').onclick = () => openTool('graph')
  // Render the same connected starter graph that opens in the editor.
  const preview = screen.querySelector('.nodeDemo')
  const entries = new Map(starterGraph.map((entry) => [entry.id, entry]))
  const cards = renderGraph({
    entries: starterGraph,
    sources: new Map([[1, flatten()]]),
    runner,
    signal,
    onUpdate(id, canvas) {
      const entry = entries.get(id)
      const card = document.createElement('figure')
      card.innerHTML =
        '<b>' +
        modules[entry.type].label +
        '</b><figcaption>' +
        (entry.value || '1024 × 1024') +
        '</figcaption>'
      card.querySelector('figcaption').before(canvas)
      preview.append(card)
    },
  })
  await Promise.all([
    cards,
    import('./apps.js').then((module) => module.projectTabs(context, tabs)),
  ])
  function workflow(steps = ['Cyanotype', 'Mono']) {
    if (signal.aborted) return
    const source = flatten(),
      out = document.createElement('canvas')
    out.width = out.height = 1024
    function run() {
      out.getContext('2d').drawImage(source, 0, 0)
      for (const name of steps) render(out, out, name, 0.72)
    }
    function layout() {
      screen.innerHTML =
        '<div class="nodeBoard"><div class="row"><button id="overview">← Back to overview</button><b>Quick filters</b><span class="space"></span><button id="resetChain">Reset filters</button><button id="addStep">+ Add filter</button><button id="storeSteps">Save workflow</button><button id="saveOutput" class="primary">Save output to Files</button></div><div class="chain"><button id="changeInput">Input</button>' +
        steps
          .map(
            (s, i) =>
              '<div>' +
              option('step' + i, 'Filter', Object.keys(looks)) +
              '<button data-remove="' +
              i +
              '">Remove</button></div>',
          )
          .join('') +
        '<div id="nodeResult">Output</div></div></div>'
      $('overview').onclick = () => go('nodes')
      $('resetChain').onclick = () => {
        steps = ['Cyanotype', 'Mono']
        layout()
      }
      $('changeInput').append(source)
      $('changeInput').onclick = () =>
        assets(async (src) => {
          const img = new Image()
          img.src = src
          await img.decode()
          if (signal.aborted) return
          source.getContext('2d').drawImage(img, 0, 0, 1024, 1024)
          run()
        })
      $('nodeResult').append(out)
      steps.forEach((s, i) => {
        $('step' + i).value = s
        $('step' + i).onchange = (e) => {
          steps[i] = e.target.value
          run()
        }
      })
      for (const b of screen.querySelectorAll('[data-remove]'))
        b.onclick = () => {
          steps.splice(+b.dataset.remove, 1)
          layout()
        }
      $('addStep').onclick = () => {
        steps.push('Riso')
        layout()
      }
      $('storeSteps').onclick = async () => {
        await set('workflow', steps, db)
        toast('Workflow saved.')
      }
      $('saveOutput').onclick = () => {
        keep(out.toDataURL(), 'Workflow')
        go('files')
      }
      run()
    }
    layout()
  }
}
