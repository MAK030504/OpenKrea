import { test } from 'node:test'
import assert from 'node:assert/strict'
import { regionBoxes, validateBoxes } from '../adapters/region-layout.mjs'

const from = { x_min: 0, x_max: 0.35, y_min: 0.3, y_max: 1 }
const to = { x_min: 0.75, x_max: 1, y_min: 0.05, y_max: 0.2 }
const object = { label: 'cup', description: 'cobalt cup' }
const entry = { ...object, source_box: from, source_image_index: 0 }

test('regional edits preserve fractions and only include applicable fal fields', () => {
  const jobs = ['keep', 'move', 'add', 'remove'].map((action) =>
    ({ action, ...object, label: action, from, to }))
  const result = regionBoxes(jobs, 1600, 900)
  assert.deepEqual(result, [
    { ...entry, label: 'keep', target_box: from },
    { ...entry, label: 'move', target_box: to },
    { ...object, label: 'add', box: to },
    { ...entry, label: 'remove' },
  ])
  assert.notEqual(result[0].source_box, result[0].target_box)
  assert.deepEqual(regionBoxes(jobs, 900, 1600), result)
  assert.throws(() => regionBoxes([{ ...jobs[1], to: null }], 1600, 900), /where/)
})

test('strip extra application data, accept target-only boxes and keep omitted layouts optional', () => {
  const clean = validateBoxes([
    { description: '   yellow kite ', target_box: { ...to, secret: true }, url: 'private' },
    { ...entry, note: 'private', target_box: null },
  ], 600, 1024)
  assert.deepEqual(clean, [
    { description: 'yellow kite', label: 'obj_1', target_box: to },
    entry,
  ])
  assert.equal(validateBoxes(undefined), undefined)
  assert.deepEqual(validateBoxes([]), [])
})

test('reject impossible moves, malformed descriptions, invalid references and ambiguous labels', () => {
  for (const patch of [
    { label: '<cup>' }, { description: ' ' }, { description: 1 }, { box: to },
    { source_image_index: 1 }, { source_image_index: null }, { source_image_index: '0' },
    { source_box: null }, { source_box: [] }, { target_box: {} },
    ...[NaN, Infinity, '0.5', -1, 1.1, 0, 0.0002].map((x_max) => ({ source_box: { ...from, x_max } })),
    { target_box: { ...to, y_min: 0.5 } },
  ]) assert.throws(() => validateBoxes([{ ...entry, ...patch }], 640, 480))
  assert.throws(() => validateBoxes([entry, entry], 1024, 1024), /different name/)
  assert.throws(() => validateBoxes([entry], 0, 640), /reference/)
  assert.throws(() => validateBoxes([object], 640, 640), /Mark the object/)
  assert.throws(() => validateBoxes(null, 640, 640))
})
