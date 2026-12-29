// Adapted from workingprototype/Fuobe workflows/comfyui at bad7364.
// See LICENSE-Fuobe.txt. ComfyUI is a separate service.
import { randomInt } from 'node:crypto'
import manifest from './z-image.files.json' with { type: 'json' }
import textGraph from './z-image-t2i.json' with { type: 'json' }
import referenceGraph from './z-image-i2i.json' with { type: 'json' }

export const zImage = Object.freeze({
  id: 'z-image',
  name: 'Z-Image Turbo',
  pixels: 512,
  fullPixels: 1024,
  minUnified: 24,
  minVRAM: 8,
  minRAM: 16,
  ...manifest,
  size: manifest.files.reduce((sum, file) => sum + file.size, 0),
})

export function composeZImage(
  { prompt, width, height, seed, strength, quality },
  reference,
  platform = process.platform,
) {
  const graph = structuredClone(reference ? referenceGraph : textGraph)
  const bound = (n) => Math.max(256, Math.min(Number(n) || 512, 1536))
  // Existing clients send canvas dimensions even for drafts. Require a deliberate
  // request before allocating a larger native latent or an editing mask.
  const limit = quality === 'full' ? zImage.fullPixels : zImage.pixels
  const scale = Math.min(1, limit / Math.max(bound(width), bound(height)))
  const fit = (n) => Math.max(256, Math.round((bound(n) * scale) / 16) * 16)
  for (const { class_type, inputs } of Object.values(graph)) {
    switch (class_type) {
      case 'LoadImage':
        inputs.image = reference
        break
      case 'CLIPLoader':
        // A mixed FP8 text encoder cannot be moved directly to Apple MPS.
        if (platform === 'darwin') inputs.device = 'cpu'
        break
      case 'CLIPTextEncode':
        inputs.text = prompt
        break
      case 'EmptySD3LatentImage':
      case 'ImageScale':
        Object.assign(inputs, { width: fit(width), height: fit(height) })
        break
      case 'KSampler':
        inputs.seed = Number.isSafeInteger(seed) && seed >= 0 ? seed : randomInt(2 ** 31)
        inputs.denoise = reference
          ? Math.min(1, Math.max(0.01, Number.isFinite(strength) ? strength : 0.65))
          : 1
        break
    }
  }
  return graph
}

function choices(node, key) {
  const input = node?.input?.required?.[key]
  return Array.isArray(input?.[0]) ? input[0] : input?.[1]?.options || []
}

// Probe only the required nodes. A broken optional loader cannot hide classic checkpoints.
export async function zImageAvailable(load) {
  const nodes = [...new Set(Object.values(textGraph).map((n) => n.class_type))]
  const result = await Promise.all(
    nodes.map(async (name) => {
      const node = (await load(name))?.[name]
      if (!node) return false
      const loader = {
        UNETLoader: ['unet_name', 0],
        CLIPLoader: ['clip_name', 1],
        VAELoader: ['vae_name', 2],
      }[name]
      if (name === 'CLIPLoader' && !choices(node, 'type').includes('lumina2')) return false
      if (!loader) return true
      return choices(node, loader[0]).includes(zImage.files[loader[1]].name)
    }),
  )
  return result.every(Boolean)
}
