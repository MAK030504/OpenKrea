import { ArrowRight } from 'lucide'
import { starterGraph, modules, renderGraph } from './pipeline.js'

export async function nodes(context) {
  const { screen, $, badge, ico, flatten, signal, params, runner, openTool } = context
  if (params.get('tab') === 'filters') {
    const { quickFilters } = await import('./quick-filters.js')
    return quickFilters(context)
  }
  screen.innerHTML = `<div class="nodeLanding projectLanding">
    <div class="banner">
      <div class="nodeDemo" aria-hidden="true"></div>
      <h1>${badge('nodes')}Workflows</h1>
      <p>Connect image models, local ComfyUI and browser effects to build reusable workflows.</p>
      <button class="primary" id="workflow">Edit this graph ${ico(ArrowRight)}</button>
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
}
