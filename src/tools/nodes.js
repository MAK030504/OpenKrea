import { get, set } from 'idb-keyval'
import { ArrowRight } from 'lucide'
import { render, looks } from '../art.js'
import { option } from './controls.js'
export function nodes(context) {
  const { screen, $, badge, ico, db, flatten, assets, toast, keep, go, signal } = context
  screen.innerHTML =
    '<div class="nodeLanding"><div class="banner"><h1>' +
    badge('nodes') +
    'Node Editor</h1><p>Build reusable image workflows with ComfyUI, hosted image models and browser effects.</p><button class="primary" id="workflow">New Workflow ' +
    ico(ArrowRight) +
    '</button></div><div class="library"><div id="projectTabs"></div><button id="resume">Open last workflow</button><button id="freeform">Freeform graph editor →</button></div></div>'
  const tabs = $('projectTabs')
  import('./apps.js')
    .then((module) => module.projectTabs(context, tabs))
    .catch((e) => toast(e.message))
  $('freeform').onclick = () => go('graph')
  $('workflow').onclick = () => workflow()
  $('resume').onclick = async () => workflow(await get('workflow', db))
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
        '<div class="nodeBoard"><div class="row"><button id="addStep">+ Add filter</button><button id="storeSteps">Save workflow</button><button id="saveOutput" class="primary">Save output to Files</button></div><div class="chain"><button id="changeInput">Input</button>' +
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
      $('changeInput').append(source)
      $('changeInput').onclick = () =>
        assets(async (src) => {
          const img = new Image()
          img.src = src
          await img.decode()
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
