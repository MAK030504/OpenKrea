import test from 'node:test'
import assert from 'node:assert/strict'
import { runScore, origin } from '../adapters/score.mjs'
test('local score adapter constrains task parameters and result addresses', async () => {
  const input = { action: 'submit', prompt: 'test', lyrics: '', tempo: null, seconds: 30, original: true }
  const response = (data) => Response.json({ code: 200, data })
  const send = async (url, options) => {
    assert.equal(new URL(url).origin, origin)
    assert.equal(options.redirect, 'error')
    if (url.endsWith('/release_task')) {
      const body = JSON.parse(options.body)
      assert.equal(body.audio_duration, 30)
      assert.equal(body.audio_format, 'mp3')
      return response({ task_id: 'r' })
    }
    if (url.endsWith('/query_result'))
      return response([{ task_id: 'r', status: 1, result: '[{"file":"/v1/audio?path=x"}]' }])
    return new Response('fixture', { headers: { 'Content-Type': 'audio/mpeg' } })
  }
  await assert.rejects(runScore({ ...input, original: false }, {}, send), /rights/)
  assert.deepEqual(await runScore(input, {}, send), { requestId: 'r' })
  const poll = { action: 'status', requestId: 'r' }
  await assert.rejects(
    runScore(poll, {}, async () =>
      response([{ task_id: 'r', status: 1, result: '[{"file":"https://example.org"}]' }]),
    ),
    /Unexpected/,
  )
  assert.match((await runScore(poll, {}, send)).data, /^data:audio\/mpeg;base64,/)
})
