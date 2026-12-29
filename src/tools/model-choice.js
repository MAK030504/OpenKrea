export const localModels = [
  {
    id: 'z-image',
    name: 'Z-Image Turbo',
    file: 'Z-Image Turbo',
    license: 'Apache-2.0',
    edge: 512,
    vram: 8,
    memory: 16,
    unified: 24,
  },
  {
    id: 'sdxl',
    name: 'SDXL Base',
    file: 'sd_xl_base_1.0.safetensors',
    license: 'OpenRAIL',
    edge: 1024,
    vram: 8,
    unified: 24,
  },
  {
    id: 'sd15',
    name: 'Stable Diffusion 1.5',
    file: 'v1-5-pruned-emaonly.safetensors',
    license: 'OpenRAIL',
    edge: 512,
    vram: 4,
    unified: 16,
  },
]
export const localName = (file) =>
  localModels.find((m) => m.file === file)?.name || 'Custom local model'
export const localEdge = (file) => localModels.find((m) => m.file === file)?.edge || 512

// Never accept a bootstrap session from a web deployment, URL fragment, or a remote runner.
export function launcherSession(location, value) {
  if (location.protocol !== 'http:' || location.hostname !== '127.0.0.1') return null
  if (typeof value?.token !== 'string' || !value.token.trim() || typeof value.origin !== 'string')
    return null
  const match = /^http:\/\/127\.0\.0\.1:([1-9][0-9]{0,4})$/.exec(value.origin)
  if (!match || +match[1] > 65535) return null
  return { origin: value.origin, token: value.token.trim() }
}

export function fits(status, model) {
  if (!status || !model) return false
  if (status.unified) return status.memoryGB >= model.unified
  return status.memoryGB >= (model.memory || 8) && status.vramGB >= model.vram
}
export function recommendationFor(status, choice) {
  const selected = status?.manualOptions?.find((option) => option.id === choice)
  return selected || status?.recommendation
}
// Automatic selection requires an exact, permissive catalog recommendation.
// A custom checkpoint or an older runner cannot silently replace it.
function recommended(status, choice) {
  const rec = recommendationFor(status, choice)
  const local = localModels.find((m) => m.file === rec?.name && m.id === rec?.id)
  if (!local || (choice && choice !== local.id) || !fits(status, local)) return null
  if (!status.comfy || status.installing) return null
  if (local.license === 'OpenRAIL') return choice === local.id ? local : null
  return rec.license === local.license ? local : null
}
export function automaticModel(status) {
  const local = recommended(status)
  return local && status.recommendation.installed && status.models?.includes(local.file)
    ? local
    : null
}
export function suggestedDownload(status, choice) {
  const rec = recommendationFor(status, choice)
  const local = recommended(status, choice)
  if (!local || rec.installed || status.models?.includes(local.file)) return null
  if (
    !Number.isFinite(rec.gb) ||
    rec.gb <= 0 ||
    !Number.isFinite(status.diskGB) ||
    status.diskGB < Math.max(local.id === 'z-image' ? 14 : 0, Math.ceil(rec.gb) + 1)
  )
    return null
  if (!/^https:\/\/huggingface\.co\//.test(rec.url) || !rec.license) return null
  return local
}

export function launcherHint(platform) {
  const device = ['Mac', 'Windows', 'Linux'].find((os) => platform.includes(os.slice(0, 3)))
  return (
    'Download the ' +
    (device ? device + ' ' : '') +
    'app on your computer, unzip it and start OpenKrea.'
  )
}
