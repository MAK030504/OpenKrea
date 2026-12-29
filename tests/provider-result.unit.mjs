import assert from 'node:assert/strict'
import test from 'node:test'
import { inspectMesh, inspectWeights, resultName, downloadResult } from '../src/tools/provider-result.js'

function weights(lastByte) {
  const size = Buffer.alloc(8)
  const json = Buffer.from(JSON.stringify({ style: { data_offsets: [0, lastByte] } }))
  size.writeBigUInt64LE(BigInt(json.length))
  return new Blob([size, json, Buffer.alloc(32)])
}

test('style downloads require a valid tensor header and available bytes', async () => {
  await inspectWeights(weights(32))
  await assert.rejects(inspectWeights(weights(33)), /missing/)
  await assert.rejects(inspectWeights(new Blob(['unavailable'])), /incomplete/)
  await assert.rejects(inspectWeights(new Blob()), /incomplete/)
  assert.equal(resultName('train', weights(32)), 'train.safetensors')
})
test('mesh downloads require GLB v2 with geometry and matching size', async () => {
  const json = Buffer.from('{"meshes":[{"primitives":[{"attributes":{"POSITION":0}}]}]} ')
  const size = Buffer.alloc(20)
  size.write('glTF')
  size.writeUInt32LE(2, 4)
  size.writeUInt32LE(20 + json.length + 100, 8)
  size.writeUInt32LE(json.length, 12)
  size.write('JSON', 16)
  const file = new Blob([size, json, Buffer.alloc(100)])
  assert.equal(resultName('mesh', file), 'mesh.glb')
  await inspectMesh(file)
  await assert.rejects(inspectMesh(file.slice(0, file.size - 1)), /incomplete/)
  await assert.rejects(inspectMesh(weights(32)), /incomplete/)
})
test('a failed or empty download never looks like a saved file', async t => {
  let http = 403
  const call = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.credentials, 'omit')
    assert.equal(options.referrerPolicy, 'no-referrer')
    assert.equal(options.headers, undefined)
    return new Response(null, { status: http })
  })
  const signal = new AbortController().signal
  const read = url => downloadResult('speech', url, signal)
  await assert.rejects(read('http://example.org/output'), /secure/)
  await assert.rejects(read('https://fal.media/output'), /expired/)
  http = 200
  await assert.rejects(read('https://fal.media/output'), /empty/)
  assert.equal(call.mock.callCount(), 2)
})
