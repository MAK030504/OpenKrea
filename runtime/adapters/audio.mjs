// fal JS queue adapter. Contracts verified against
// https://fal.ai/api/openapi/queue/openapi.json?endpoint_id=<endpoint>
const routes = {
  clone: 'fal-ai/chatterbox/text-to-speech',
  score: 'fal-ai/ace-step',
  effects: 'fal-ai/mmaudio-v2/text-to-audio',
  soundtrack: 'fal-ai/mmaudio-v2',
  transcribe: 'fal-ai/whisper',
}

function inputFor({ task, rights, prompt, source, seconds, expression, translate }, dataFile) {
  if (rights !== true) throw Error('Confirm permission to upload and use these materials.')
  if (task !== 'transcribe' && (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000))
    throw Error('Enter up to 2,000 characters.')
  if (['clone', 'transcribe', 'soundtrack'].includes(task) &&
      (typeof source !== 'string' || source.length > 14700000 || !/;base64,[a-z0-9+/]+={0,2}$/i.test(source)))
    throw Error('Choose a recording or video up to 11 MB.')
  if (task === 'transcribe') {
    return {
      audio_url: dataFile(source, /^data:(audio\/(?:wav|mpeg|mp4|webm)|video\/(?:mp4|webm));base64,/),
      task: translate === true ? 'translate' : 'transcribe',
      chunk_level: 'segment',
    }
  }
  if (task === 'clone') {
    if (!Number.isFinite(expression) || expression < 0 || expression > 1)
      throw Error('Set expression between 0 and 1.')
    return {
      audio_url: dataFile(source, /^data:audio\/(?:wav|mpeg);base64,/),
      text: prompt,
      exaggeration: expression,
      enable_safety_checker: true,
    }
  }
  if (!Number.isInteger(seconds) || (task === 'score' ? seconds < 5 || seconds > 240 : seconds < 1 || seconds > 30))
    throw Error('Choose a supported duration.')
  if (task === 'score') return { tags: prompt, lyrics: '[inst]', duration: seconds, enable_safety_checker: true }
  if (task === 'soundtrack') {
    return { prompt, duration: seconds, video_url: dataFile(source, /^data:video\/mp4;base64,/) }
  }
  return { prompt, duration: seconds }
}

export async function runAudio(request, client, dataFile) {
  const { task, action, requestId } = request
  if (typeof task !== 'string' || !Object.hasOwn(routes, task)) throw Error('Unknown audio tool.')
  const endpoint = routes[task]
  if (action === 'submit') {
    if (request.confirmed !== true) throw Error('Confirm the charge before sending.')
    const input = inputFor(request, dataFile)
    const { request_id } = await client.queue.submit(endpoint, { input })
    return { requestId: request_id }
  }
  if (typeof requestId !== 'string' || !/^[a-z0-9_-]{1,128}$/i.test(requestId))
    throw Error('Invalid audio job.')
  if (action === 'cancel') {
    await client.queue.cancel(endpoint, { requestId })
    return { status: 'Cancellation requested' }
  }
  if (action !== 'status') throw Error('Unknown audio action.')
  const { status } = await client.queue.status(endpoint, { requestId })
  if (status !== 'COMPLETED') return { status }
  const { data } = await client.queue.result(endpoint, { requestId })
  if (task === 'transcribe') {
    if (!data.text?.trim()) throw Error('No speech was detected. Try a clearer recording.')
    return { status, text: data.text }
  }
  const { url } = (task === 'soundtrack' ? data.video : data.audio) || {}
  if (typeof url !== 'string' || !url.startsWith('https://'))
    throw Error('Result unavailable. Check your fal history.')
  return { status, url }
}
