// A tool owns one route and one mount lifetime. Its release is independent of the contract.
export function createRegistry(defaults, overrides = {}) {
  const entries = new Map()
  for (const [id, tool] of Object.entries({ ...defaults, ...overrides })) {
    if (
      !/^[a-z0-9][a-z0-9-]*$/.test(id) ||
      tool?.contract !== 1 ||
      !/^\d+\.\d+\.\d+$/.test(tool.version) ||
      typeof tool.mount !== 'function'
    )
      throw Error('Invalid tool ' + id + '. Expected contract 1, version and mount().')
    const entry = {
      ...tool,
      id,
      label: tool.label ?? defaults[id]?.label,
      icon: tool.icon ?? defaults[id]?.icon,
      color: tool.color ?? defaults[id]?.color,
    }
    if (!entry.label || !entry.icon || !entry.color)
      throw Error('Missing navigation metadata for ' + id)
    entries.set(id, Object.freeze(entry))
  }
  if (!entries.has('home')) throw Error('Missing home tool')
  let current
  const dispose = () => {
    current?.abort()
    current = undefined
  }
  const resolve = (id) => entries.get(id) ?? entries.get('home')
  function mount(id, context) {
    dispose()
    const tool = resolve(id)
    current = new AbortController()
    const { signal } = current
    return tool.mount({ ...context, id: tool.id, signal })
  }
  return { resolve, mount, dispose, ids: [...entries.keys()] }
}
