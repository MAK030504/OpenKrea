// Adapter for a user-managed ACE-Step instance. No request can set an origin, path or remote source.
export const origin = 'http://127.0.0.1:8001'
export async function runScore(input, env, send = fetch) {
  const call = async (path, body) => {
    const response = await send(origin + path, {
      method: body ? 'POST' : 'GET',
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
      headers: {
        'Content-Type': 'application/json',
        ...(env.ACESTEP_API_KEY && { Authorization: 'Bearer ' + env.ACESTEP_API_KEY }),
      },
      body: body && JSON.stringify(body),
    }).catch(() => {
      throw Error('Start the ACE-Step API on port 8001 of the runner machine.')
    })
    if (!response.ok) throw Error('ACE-Step returned HTTP ' + response.status)
    return response
  }
  const json = async (path, body) => {
    const value = await (await call(path, body)).json()
    if (value.error || value.code !== 200) throw Error('Check the local ACE-Step API and its configuration.')
    return value.data
  }
  if (input.action === 'submit') {
    const { prompt, lyrics, seconds, tempo } = input
    if (
      input.original !== true ||
      typeof prompt !== 'string' ||
      !prompt.trim() ||
      prompt.length > 2400 ||
      typeof lyrics !== 'string' ||
      lyrics.length > 6000
    )
      throw Error('Confirm rights and enter a description for an original track.')
    if (
      !Number.isInteger(seconds) ||
      seconds < 10 ||
      seconds > 300 ||
      (tempo !== null && (!Number.isInteger(tempo) || tempo < 60 || tempo > 180))
    )
      throw Error('Check length and tempo.')
    const data = await json('/release_task', {
      prompt,
      lyrics: lyrics.trim() || '[Instrumental]',
      audio_format: 'mp3',
      audio_duration: seconds,
      batch_size: 1,
      ...(tempo && { bpm: tempo }),
    })
    if (!data.task_id) throw Error('ACE-Step returned no task ID.')
    return { requestId: data.task_id }
  }
  if (input.action !== 'status' || !/^[a-zA-Z0-9_-]{1,120}$/.test(input.requestId || ''))
    throw Error('Invalid task.')
  const [entry] = await json('/query_result', { task_id_list: [input.requestId] })
  if (!entry || entry.task_id !== input.requestId || entry.status === 2)
    throw Error('ACE-Step generation failed. Inspect its terminal.')
  if (entry.status === 0) return { status: 'running' }
  const [result] = JSON.parse(entry.result)
  if (!result?.file?.startsWith('/v1/audio?path=')) throw Error('Unexpected audio response.')
  const media = await call(result.file)
  if (!/^audio\/(mpeg|mp3)\b/.test(media.headers.get('content-type') || ''))
    throw Error('Expected MP3 audio.')
  const bytes = await media.arrayBuffer()
  if (!bytes.byteLength || bytes.byteLength > 20 * 1024 * 1024) throw Error('Invalid output length.')
  return { data: 'data:audio/mpeg;base64,' + Buffer.from(bytes).toString('base64') }
}
export default { id: 'score', contract: 'local-score/1', version: '1.0.0', run: runScore }
