import test from 'node:test'
import assert from 'node:assert/strict'
import { runMedia } from '../adapters/media.mjs'

const wav = 'data:audio/wav;base64,UklGRg=='
const mp4 = 'data:video/mp4;base64,AAAAAA=='
const prompt = 'Quiet water'
const request = {
  kind: 'audio', action: 'submit', prompt, seconds: 8,
  confirmed: true, rights: true, source: wav, expression: 0.25,
}
const formats = {
  clone: ['chatterbox/text-to-speech', {text:prompt, audio_url:'audio/wav', exaggeration:0.25, enable_safety_checker:true}],
  score: ['ace-step', {tags:prompt, lyrics:'[inst]', duration:8, enable_safety_checker:true}],
  effects: ['mmaudio-v2/text-to-audio', {prompt, duration:8}],
  soundtrack: ['mmaudio-v2', {prompt, video_url:'video/mp4', duration:8}],
  transcribe: ['whisper', {task:'transcribe', chunk_level:'segment', audio_url:'audio/wav'}],
}

for (const [task, [endpoint, payload]] of Object.entries(formats)) {
  test(task + ' submits only the documented fields, previews, and cancels through fal', async () => {
    const route = 'fal-ai/' + endpoint
    const body = { ...request, task, source: task === 'soundtrack' ? mp4 : wav, arbitrary:true }
    let calls = 0
    const url = 'https://fal.media/my-result.wav'
    const client = {queue:{
      submit: async (id, {input}) => {
        calls++
        assert.equal(id, route)
        for (const field of ['audio_url','video_url']) if (field in input) {
          assert(input[field] instanceof Blob)
          input[field] = input[field].type
        }
        assert.deepEqual(input,payload)
        return {request_id:'abc'}
      },
      status: async (id, options) => {
        assert.equal(id, route)
        assert.deepEqual(options,{requestId:'abc'})
        return {status:'COMPLETED'}
      },
      result: async () => ({data:task==='transcribe' ? {text:prompt} : {[task==='soundtrack'?'video':'audio']:{url}}}),
      cancel: async (id,{requestId}) => {assert.equal(id,route); assert.equal(requestId,'abc')},
    }}
    await assert.rejects(runMedia({...body, rights:false},client),/permission/)
    await assert.rejects(runMedia({...body, confirmed:false},client),/charge/)
    assert.equal(calls,0)
    const job = {kind:'audio',task,...await runMedia(body,client)}
    assert.deepEqual(await runMedia({...job,action:'status'},client), {status:'COMPLETED',...task==='transcribe'?{text:prompt}:{url}})
    assert.equal((await runMedia({...job,action:'cancel'},client)).status,'Cancellation requested')
    assert.equal(calls,1)
  })
}
test('invalid settings, arbitrary URLs, invalid jobs and missing permissions never enter the queue', async () => {
  for (const [override, message] of [
    [{task:'clone',source:'https://example.org/clip.wav'}, /recording/],
    [{task:'clone',source:mp4},/compatible/],
    [{task:'clone',expression:2},/expression/],
    [{task:'score',seconds:4},/duration/],
    [{task:'soundtrack',seconds:32},/duration/],
    [{task:'effects',prompt:'  '},/characters/],
    [{task:'transcribe',action:'cancel',requestId:'../path'},/job/],
    [{task:'constructor'},/Unknown/],
  ]) await assert.rejects(runMedia({...request,...override},{}),message)
})
