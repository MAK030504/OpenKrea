export const localModels = [
  {
    id: 'sdxl',
    name: 'SDXL Base',
    file: 'sd_xl_base_1.0.safetensors',
    edge: 1024,
    vram: 8,
    unified: 24,
  },
  {
    id: 'sd15',
    name: 'Stable Diffusion 1.5',
    file: 'v1-5-pruned-emaonly.safetensors',
    edge: 512,
    vram: 4,
    unified: 16,
  },
]
export const localName = (file) =>
  localModels.find((m) => m.file === file)?.name || 'Custom local model'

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
  return status.memoryGB >= 8 && status.vramGB >= model.vram
}
export function automaticModel(status) {
  if (!status?.comfy || status.installing) return null
  return localModels.find((m) => status.models?.includes(m.file) && fits(status, m)) || null
}
export function suggestedDownload(status) {
  const rec = status?.recommendation
  const local = localModels.find((m) => m.file === rec?.name && m.id === rec?.id)
  if (
    !local ||
    !fits(status, local) ||
    !status.comfy ||
    status.installing ||
    rec.installed ||
    status.models?.includes(local.file)
  )
    return null
  if (
    !Number.isFinite(rec.gb) ||
    rec.gb <= 0 ||
    !Number.isFinite(status.diskGB) ||
    status.diskGB < Math.ceil(rec.gb) + 1
  )
    return null
  if (!/^https:\/\/huggingface\.co\//.test(rec.url) || !rec.license) return null
  return local
}

export function launcherHint(platform) {
  if (/Mac/i.test(platform)) return 'Unzip the Mac app and open Start OpenKrea.command.'
  if (/Win/i.test(platform)) return 'Unzip the Windows app and open Start OpenKrea.cmd.'
  if (/Linux/i.test(platform)) return 'Unzip the Linux app and open Start OpenKrea.sh.'
  return 'On a computer, unzip the app and open Start OpenKrea.'
}
