import { test } from 'node:test'
import assert from 'node:assert/strict'
import { zipSync, strToU8 } from 'fflate'
import { archiveProject, draftEntries, draftForm, readProject } from '../src/tools/graph-history-file.js'

const text = { type: 'text', id: 3, x: 10, y: 25, parents: [], value: 'Unfinished' }
const output = { type: 'textOut', id: 6, x: 300, y: 50, parents: [[]] }
const view = { x: -12, y: 40, zoom: 0.65 }
const layout = { notes: [{ ids: [3], label: 'A private note' }] }

test('private project ZIP preserves draft wires and viewport, discards credentials and sharing identity', async () => {
  const entries = [{ ...text, token: 'private', approved: true, url: 'https://invalid' }, output]
  const archive = await archiveProject({ name: 'Storyboard', entries, layout, view, sharedId: 'gone' })
  assert.equal(archive.type, 'application/zip')
  const project = await readProject(archive, new AbortController().signal)
  assert.deepEqual(project, { name: 'Storyboard', entries: [text, output], layout, view, form: undefined })
})

test('unknown steps, wrong wires, remote media and ZIP paths never reach Drawflow', async () => {
  assert.throws(() => draftEntries([{ ...text, type: 'constructor' }]))
  assert.throws(() => draftEntries([text, { ...output, type: 'output', parents: [[3]] }]))
  assert.throws(() => draftEntries([text, { ...output, parents: [[7]] }]))
  await assert.rejects(archiveProject({ entries: [{ ...text, type: 'input', image: 'https://invalid' }] }))
  const manifest = strToU8(JSON.stringify({ format: 'openkrea-project/1', name: 'bad', entries: [] }))
  const archive = new Blob([zipSync({ 'project.json': manifest, '../source-1': manifest }, { level: 0 })])
  await assert.rejects(readProject(archive, new AbortController().signal))
})

test('removing the only output keeps configured labels without inventing empty defaults', () => {
  const original = { id: 3, type: 'text', key: 'value', visible: true, label: 'Caption',
    description: 'Front page', required: true, initial: 'Unfinished' }
  assert.deepEqual(draftForm([text, { ...text, id: 9, value: '' }], [original]), [original])
})

test('paid snapshots preserve the chosen model but reject unlisted addresses and forged approvals', () => {
  const edit = { id: 12, type: 'transfer', x: 45, y: 90, parents: [[], []],
    value: 'fal-ai/kling-video/v3/pro/motion-control' }
  assert.deepEqual(draftEntries([{ ...edit, confirmed: true, rights: true, requestId: 'other' }]), [edit])
  assert.throws(() => draftEntries([{ ...edit, value: 'https://invalid' }]))
  const nodes = [{ ...text, type: 'hosted', provider: 'unknown' }]
  assert.throws(() => draftEntries(nodes))
})
