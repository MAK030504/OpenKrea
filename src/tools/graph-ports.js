// The graph editor and the portable graph validator use the same port schema.
export const maxFanOut = 8
export function inputType(spec, index) {
  if (index >= spec.inputs || index < 0) return null
  return spec.ports?.[index] || 'image'
}
export const outputType = (spec) => (spec.output === null ? null : spec.output || 'image')

export function portIssue(specs, source, target, index, count) {
  const expected = inputType(specs[target], index)
  if (!expected || outputType(specs[source]) !== expected)
    return 'Connect a matching ' + (expected || 'input') + ' port.'
  if (count > maxFanOut) return 'One output can feed up to ' + maxFanOut + ' inputs.'
}

export function decoratePorts({ node, modules, type, source, nodes, create, wire, screen, note }) {
  const spec = modules[type]
  const output = outputType(spec)
  const mark = (port, key) => {
    port.dataset.kind = key
    port.title = key + ' ' + (port.classList.contains('input') ? 'input' : 'output')
  }
  node.querySelectorAll('.input').forEach((port, i) => mark(port, inputType(spec, i)))
  if (!output) return
  mark(node.querySelector('.output'), output)
  const next = document.createElement('button')
  next.textContent = '↗'
  next.title = 'Connect ' + output + ' to another step'
  next.setAttribute('aria-label', 'Connect from ' + spec.label)
  next.className = 'graphNext'
  node.querySelector('.graphLabel button').before(next)
  next.onclick = () => {
    const rows = nodes()
    if (rows.find((n) => +n.id === source).outputs.output_1.connections.length >= maxFanOut)
      return note('One output can feed up to ' + maxFanOut + ' inputs.')
    const dialog = document.createElement('dialog')
    dialog.className = 'graphPrompts graphLinks'
    dialog.setAttribute('aria-label', 'Compatible steps')
    dialog.innerHTML =
      '<div class="row"><b></b><button>Close</button></div><p>Choose an available input or add a new step.</p><section></section><section></section>'
    dialog.querySelector('button').onclick = () => dialog.close()
    dialog.querySelector('b').textContent = spec.label + ' · ' + output + ' output'
    const [existing, add] = dialog.querySelectorAll('section')
    const choice = (where, text, connect) => {
      const button = document.createElement('button')
      button.textContent = text
      button.onclick = () => {
        dialog.close()
        connect()
      }
      where.append(button)
    }
    const available = (id, newTarget, visited = new Set()) => {
      if (id === newTarget) return false
      if (visited.has(newTarget)) return true
      visited.add(newTarget)
      const target = rows.find((row) => +row.id === newTarget)
      return Object.values(target.outputs).every((port) =>
        port.connections.every((c) => available(id, +c.node, visited)),
      )
    }
    for (const row of rows) {
      if (+row.id === source || !available(source, +row.id)) continue
      Object.values(row.inputs).forEach((port, i) => {
        if (!port.connections.length && inputType(modules[row.name], i) === output)
          choice(
            existing,
            '#' + row.id + ' ' + modules[row.name].label + ' · input ' + (i + 1),
            () => wire(source, row.id, i),
          )
      })
    }
    if (rows.length < 24)
      for (const [key, child] of Object.entries(modules)) {
        const i = Array.from({ length: child.inputs }, (_, index) =>
          inputType(child, index),
        ).indexOf(output)
        if (i >= 0)
          choice(add, 'Add ' + child.label, () => {
            const id = create(key)
            if (id) wire(source, id, i)
          })
      }
    if (!existing.children.length && !add.children.length)
      dialog.querySelector('p').textContent =
        'No compatible inputs are available. Remove a connection or a step first.'
    dialog.onclose = () => dialog.remove()
    screen.append(dialog)
    dialog.showModal()
  }
}
