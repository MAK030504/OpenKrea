// Shared by the Fuobe image and video workflows. Only use IDs returned by the local service.
import { comfyOrigin as base, json, request } from '../transport.mjs'

export async function postCommand(path, data) {
  const reply = await fetch(base + path, {
    ...json(data),
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  })
  if (!reply.ok) throw Error('Open the queue and stop this job there.')
}

export async function cancelLocalJob(key, call = request, post = postCommand) {
  if (!key || typeof key !== 'string') throw Error('Missing local job ID.')
  await post('/queue', { delete: [key] })
  const queue = await call(base + '/queue')
  if (queue.queue_running?.some((entry) => entry[1] === key)) {
    const stats = await call(base + '/system_stats')
    const [major, minor] = String(stats.system?.comfyui_version).split('.').map(Number)
    if (!(major >= 1 || (major === 0 && minor >= 42)))
      throw Error('This version cannot safely stop one running job. Stop it in the ComfyUI queue.')
    await post('/interrupt', { prompt_id: key })
  }
}
