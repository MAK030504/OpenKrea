// SPDX-License-Identifier: Apache-2.0
// Adapted from the OpenHeyGen local writer for OpenKrea.
// Official SmolLM2 export, pinned to a revision containing the matching tokenizer.
import { fetchVerified } from '../vendor/massless/model-runtime.js'

export const modelId = 'HuggingFaceTB/SmolLM2-360M-Instruct'
export const revision = 'a10cc1512eabd3dde888204e902eca88bddb4951'
export const root = 'https://huggingface.co/' + modelId + '/resolve/' + revision + '/'
export const assets = {
  'config.json': [846, '224f72354f10d617a359cc82ad15a3c96e866b9b2ffadb81997eeea9e88e22ee'],
  'generation_config.json': [
    132,
    '87b916edaaab66b3899b9d0dd0752727dff6666686da0504d89ae0a6e055a013',
  ],
  'tokenizer_config.json': [
    3764,
    '4ec77d44f62efeb38d7e044a1db318f6a939438425312dfa333b8382dbad98df',
  ],
  'tokenizer.json': [2104556, '9ca9acddb6525a194ec8ac7a87f24fbba7232a9a15ffa1af0c1224fcd888e47c'],
  'onnx/model_quantized.onnx': [
    364564671,
    '57987a3a24dc34ad2cb5e7e566840ccaece095e35a24ae4fc5b3086c7ddd6918',
  ],
}
const writer = { modelId, revision, assets, label: 'writer' }

/** Route Transformers.js through a fixed manifest. Unknown optional files are absent. */
export function modelFetch(localFiles, notify, pack = writer) {
  const { assets, modelId, revision } = pack
  const base = 'https://huggingface.co/' + modelId + '/resolve/'
  const root = base + revision + '/'
  const bootstrapRoot = base + 'main/'
  const totalSize = Object.values(assets).reduce((n, [bytes]) => n + bytes, 0)
  const sizes = new Map()
  const config = new Map()
  return async (input) => {
    const request = typeof input === 'string' ? input : (input?.url ?? input?.href)
    // Some Transformers.js versions probe the default config before applying
    // the revision option. Always substitute the pinned URL before any fetch.
    const name = request?.startsWith(root)
      ? request.slice(root.length)
      : request?.startsWith(bootstrapRoot)
        ? request.slice(bootstrapRoot.length)
        : ''
    const url = root + name
    if (!Object.hasOwn(assets, name)) return new Response(null, { status: 404 })
    const [size, sha256] = assets[name]
    const file = {
      url,
      size,
      sha256,
      localPath: localFiles ? '/__models/smollm2/' + name : undefined,
    }
    const buffer =
      config.get(name) ??
      (await fetchVerified(file, pack.label, (fraction, label) => {
        sizes.set(name, fraction * size)
        const bytes = [...sizes.values()].reduce((sum, n) => sum + n, 0)
        notify(Math.floor((100 * bytes) / totalSize), label)
      }))
    if (size < 4096) config.set(name, buffer)
    sizes.set(name, size)
    return new Response(buffer, {
      headers: {
        'content-type': name.endsWith('.json') ? 'application/json' : 'application/octet-stream',
        'content-length': String(size),
      },
    })
  }
}
