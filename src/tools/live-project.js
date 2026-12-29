// IndexedDB preserves object identity, but can copy long data URL strings
// for each revision. Intern imported pixels across the local undo stack.
// The downloadable project remains a single independent openkrea-1 drawing.
export function canvasSession(history, cursor) {
  const images = new Map()
  const states = history.map(({ nodes, ...doc }) => ({
    ...doc,
    nodes: nodes.map((node) => {
      if (node.type !== 'Image') return node
      const { src, ...shape } = node
      if (!images.has(src)) images.set(src, { src })
      return { ...shape, image: images.get(src) }
    }),
  }))
  return { format: 'canvas-session-1', states, cursor }
}

export function readSession(saved) {
  if (saved.format === 'openkrea-1') return { history: [saved], cursor: 0 }
  const { states, cursor } = saved
  if (saved.format !== 'canvas-session-1' || !Array.isArray(states) || !Number.isInteger(cursor) || !states[cursor])
    throw Error('Could not read the saved canvas.')
  const history = states.map(({ nodes, ...doc }) => ({
    ...doc,
    nodes: nodes.map((node) => {
      if (node.type !== 'Image') return node
      const { image, ...shape } = node
      return { ...shape, src: image.src }
    }),
  }))
  return { history, cursor }
}
