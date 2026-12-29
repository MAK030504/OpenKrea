// Evaluate the tools after the shared base classes. The original loaders
// expect webpack context keys relative to the directory, starting with "./".
import app from './app.js'

function context(files, lazy = false) {
  const modules = new Map(Object.entries(files).map(([name, module]) =>
    [name.replace(/^\.\/[^/]+\//, './'), module]))
  const load = key => lazy ? modules.get(key)() : modules.get(key)
  load.keys = () => Array.from(modules.keys())
  return load
}

app.catalog = {
  modules: context(import.meta.glob('./modules/**/*.js', { eager: true })),
  tools: context(import.meta.glob('./tools/**/*.js', { eager: true })),
  languages: context(import.meta.glob('./languages/*.json'), true),
}
