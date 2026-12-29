import assert from 'node:assert/strict'
import test from 'node:test'
import { timeline, classify, denoise, framePair, warp, motion } from '../src/tools/restore-frames.js'
import { restorationInput } from '../runtime/adapters/restoration.mjs'

test('the edit, frames and sound use a single clock through subsecond loops', () => {
  const t = timeline({ start: 0.6, end: 0.9, repeats: 3, speed: 0.25 })
  assert.ok(Math.abs(t.total - 3.6) < 1e-8)
  assert.deepEqual(t.position(1.2), { pass: 1, offset: 0 })
  assert.ok(Math.abs(t.position(2.6).offset - 0.05) < 1e-8)
})

const pixel = (n) => new Uint8ClampedArray([n, n, n, 255])

test('short repeats are bridged only on request, cuts clear history and loops restart', async () => {
  const frames = [15, 15, 30, 245, 245]
  const history = []
  const sample = (bridge) => framePair({
    cadence: 24,
    duration: frames.length / 24,
    bridge,
    read: async (time) => ({ thumb: pixel(frames[Math.round(time * 24)]) }),
    prepare: async (frame, previous) => {
      history.push(previous?.thumb[0])
      return frame
    },
  })
  const read = sample(true)
  const middle = await read({ pass: 0, offset: 1 / 24 })
  assert.equal(middle.mix, 0.5)
  assert.equal(middle.next.index, 2)
  const cut = await read({ pass: 0, offset: 2.9 / 24 })
  assert.equal(cut.mix, 0)
  assert.equal(cut.next.kind, 'cut')
  const end = await read({ pass: 0, offset: 4.5 / 24 })
  assert.equal(end.current.thumb[0], 245)
  const loop = await read({ pass: 1, offset: 0 })
  assert.equal(loop.current.thumb[0], 15)
  assert.deepEqual(history, [undefined, 15, undefined, undefined, 15])
  const exact = await sample(false)({ pass: 0, offset: 1 / 24 })
  assert.equal(exact.current.index, 1)
  assert.equal(exact.mix, 0)
})

test('restoration suppresses temporal noise without trailing a moving object', () => {
  assert.equal(classify(pixel(10), pixel(10)), 'repeat')
  assert.equal(classify(pixel(10), pixel(70)), 'cut')
  assert.equal(classify(pixel(10), pixel(30)), 'move')
  assert.ok(denoise(pixel(24), pixel(16), 0.5)[0] < 24)
  assert.deepEqual(denoise(pixel(220), pixel(12), 0.7), pixel(220))
})

test('oflow estimates motion and the interpolated image samples in both directions', () => {
  const picture = (offset) => {
    const image = new Uint8ClampedArray(144 * 90 * 4)
    for (let y = 0; y < 90; y++)
      for (let x = 0; x < 144; x++) {
        const i = 4 * (y * 144 + x)
        image.fill((x - offset + 16) % 16 < 8 ? 225 : 10, i, i + 3)
        image[i + 3] = 255
      }
    return image
  }
  const a = picture(0), b = picture(1)
  const flow = motion(a, b, 144, 90)
  assert.ok(flow.x.some(n => n > 0))
  assert.ok(flow.y.every(n => n === 0))
  const out = warp(new Uint8ClampedArray(a.length), a, picture(2), 144, 90,
    { ...flow, x: flow.x.fill(2) }, 0.5)
  const halfway = picture(1)
  assert.deepEqual(out.slice(4 * 40, 4 * 100), halfway.slice(4 * 40, 4 * 100))
})

test('fal accepts only approved local video bytes on the 2× route', async () => {
  const video = 'data:video/webm;base64,YQ=='
  assert.throws(() => restorationInput({ video }), /permission/)
  assert.throws(() => restorationInput({ video: 'https://example.org', rights: true }), /MP4/)
  assert.throws(() => restorationInput({ video: video + '!', rights: true }), /readable/)
  const job = restorationInput({ video, rights: true, scale: 8, enable_safety_checker: false })
  assert.equal(job.scale, 2)
  assert.equal(job.enable_safety_checker, true)
  assert.equal(job.video_url.type, 'video/webm')
  assert.equal(await job.video_url.text(), 'a')
})
