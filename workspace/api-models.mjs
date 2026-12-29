import { imageSize } from 'image-size'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { HTTPException } from 'hono/http-exception'
import { authenticatedApi, comfyOrigin, readImage } from '../runtime/transport.mjs'
const comfyService = async () => (await import('../runtime/adapters/comfyui.mjs')).default
import agent from '../runtime/adapters/agent.mjs'
import { describe, inputs } from './api-schema.mjs'

export const fail = (status, message) => { throw new HTTPException(status, { message }) }
const mimes = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }
export function checkImage(bytes, mime) {
  if (bytes.length > 8 * 1024 ** 2) fail(413, 'Use an image under 8 MiB.')
  let info
  try { info = imageSize(bytes) } catch {}
  if (!info || mimes[info.type] !== mime || !info.width || !info.height || info.width * info.height > 16_000_000)
    fail(422, 'Use a valid PNG, WebP or JPEG up to 16 megapixels.')
}
export function checkModel(me, model) {
  if (model.startsWith('fal-ai/') && (!me.paid || !process.env.FAL_KEY ||
      process.env.OPENKREA_FAL_WORKSPACE !== me.workspace))
    fail(403, 'Ask the workspace owner to enable fal and grant paid access to this key.')
  if (['local:comfyui', 'local:ollama'].includes(model) &&
      process.env.OPENKREA_LOCAL_WORKSPACE !== me.workspace)
    fail(403, 'Ask the workspace owner to allow this workspace to use local models.')
}

export async function discovery(auth, me) {
  const allowed = Object.keys(inputs).filter(model => {
    try { checkModel(me, model) } catch { return false }
    if (auth.billing.canUse) return auth.billing.canUse(me, model)
    if (model.startsWith('fal-ai/')) return true
    try { auth.billing.quote(me, model); return true } catch { return false }
  })
  const [image, chat] = await Promise.all([
    allowed.includes('local:comfyui') ? comfyService().then(s => s.inventory()) : null,
    allowed.includes('local:ollama') ? agent.run({}).catch(() => null) : null,
  ])
  return allowed.map(name => {
    const model = { model: name, paid: name.startsWith('fal-ai/'), schema: describe(inputs[name]) }
    if (name === 'local:comfyui') model.checkpoints = image?.models || []
    if (name === 'local:ollama') model.chatModels = chat?.models || []
    return model
  })
}

export async function execute({ job, auth, me, asset, signal, verify }) {
  const { model, input } = job
  switch (model) {
    case 'local:grayscale': {
      const source = await loadImage(Buffer.from(asset(input.assetId).bytes))
      const canvas = createCanvas(source.width, source.height)
      const ctx = canvas.getContext('2d')
      ctx.filter = 'grayscale(100%)'
      ctx.drawImage(source, 0, 0)
      return { image: canvas.toDataURL('image/png') }
    }
    case 'local:comfyui': {
      const { checkpoint, assetId, ...options } = input
      const comfy = await comfyService()
      const installed = await comfy.inventory()
      if (!installed.models.includes(checkpoint)) fail(422, 'Choose an installed ComfyUI checkpoint.')
      if (assetId) {
        const file = asset(assetId)
        options.image = 'data:' + file.mime + ';base64,' + Buffer.from(file.bytes).toString('base64')
      }
      verify()
      const url = await comfy.generate({ ...options, model: checkpoint }, 1500, signal)
      return { image: await readImage(url, comfyOrigin) }
    }
    case 'local:ollama': return agent.run(input, signal)
    case 'workspace-app': return auth.apps.run(me, input.appId, input.fields, signal)
    case 'fal-ai/flux/schnell':
    case 'fal-ai/flux-lora': {
      const params = { prompt: input.prompt, num_images: 1, image_size: { width: 1024, height: 1024 } }
      if (input.styleId) {
        const style = auth.styles(me).find(s => s.id === input.styleId)
        if (!style || !/^https:\/\/(?:[\w-]+\.)*fal\.media\//i.test(style.weights)) fail(404, 'Style unavailable.')
        params.loras = [{ path: style.weights, scale: 1 }]
        if (style.trigger) params.prompt = style.trigger + ' ' + input.prompt
      }
      verify()
      // One attempt only. Do not replay a billable request on connection errors.
      const call = authenticatedApi('https://fal.run', 'Key ' + process.env.FAL_KEY)
      const result = await call('/' + model, params)
      return { image: await readImage(result.images[0].url) }
    }
  }
  fail(422, 'Unknown model.')
}
