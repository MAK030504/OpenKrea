import assert from 'node:assert/strict'
import test from 'node:test'
import { runMedia } from '../adapters/media.mjs'

const base = {
  action: 'submit', confirmed: true, prompt: 'A glass jug', voice: 'af_heart',
  path: 'https://v3.fal.media/files/a.safetensors', source: 'data:image/png;base64,YQ==',
}
for (const [kind, field, value, invalid, output, property] of [
  ['mesh', 'texture', 2048, 128, 'model_mesh', 'texture_size'],
  ['remove', 'cutout', 'Matting', 'unknown', 'image', 'model'],
  ['speech', 'speed', 1.5, 0, 'audio', 'speed'],
  ['style', 'scale', 0.5, '0.5', 'images', 'loras'],
  ['train', 'trigger', 'VASE', 'two words', 'diffusers_lora_file', 'trigger_word'],
]) {
  test(kind + ' checks settings, preserves the job handle and reads the correct result', async () => {
    let submitted = 0
    const file = { url: 'https://fal.media/result' }
    const result = output === 'images' ? [file] : file
    const queue = {
      async submit(_, { input }) {
        submitted++
        assert.equal(field === 'scale' ? input.loras[0].scale : input[property], value)
        return { request_id: 'job-1' }
      },
      async status(_, { requestId }) {
        assert.equal(requestId, 'job-1')
        return { status: 'COMPLETED' }
      },
      async result() { return { data: { [output]: result } } },
    }
    const submit = {
      ...base, kind, [field]: value,
      ...(kind === 'train' && { source: 'data:application/zip;base64,UEsDBA==', steps: 500, rights: true }),
    }
    await assert.rejects(runMedia({ ...submit, [field]: invalid }, { queue }))
    const job = await runMedia(submit, { queue })
    const status = () => runMedia({ kind, ...job, action: 'status' }, { queue })
    assert.equal((await status()).url, file.url)
    queue.status = async () => ({ status: 'IN_QUEUE', queue_position: 0 })
    assert.deepEqual(await status(), { status: 'IN_QUEUE', position: 0 })
    queue.status = async () => ({ status: 'COMPLETED', error: 'error' })
    assert.deepEqual(await status(), { status: 'FAILED' })
    assert.equal(submitted, 1)
  })
}
