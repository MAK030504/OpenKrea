import assert from 'node:assert/strict'
import test from 'node:test'
import { graphHistory } from '../src/tools/graph-history.js'
import { graphProject, graphSession } from '../src/tools/graph-project.js'
import { saveMotionSession, restoreMotionSession } from '../src/tools/motion-session.js'
import { createMotion, parseMotion } from '../src/tools/motion-engine.js'
import { graphRenders, portableGraph } from '../src/tools/pipeline.js'

test('motion keeps deleted layers for local undo, with shared media and no private history in JSON', () => {
  const data = createMotion()
  const initial = { data, workspace: { time: 300, index: 2 } }
  const edited = { ...initial, workspace: { time: 800, index: 1 } }
  const stored = structuredClone(saveMotionSession(createMotion('Orbit'), [initial], [edited]))
  assert.equal(stored.history[0].data.layers[0].asset, stored.redo[0].data.layers[0].asset)
  const history = [], redo = []
  restoreMotionSession(stored, history, redo)
  assert.deepEqual(history, [initial])
  assert.deepEqual(redo, [edited])
  assert.deepEqual(parseMotion(stored), createMotion('Orbit'))
})

test('workflow history stores a partially wired draft and retains redo after reload', async () => {
  const entries = [
    { id: 1, type: 'clip', x: 12, y: 18, parents: [] },
    { id: 3, type: 'stitch', x: 150, y: 70, parents: [[1], []], value: 'WebM' },
  ]
  const clip = new Blob(['input'], { type: 'video/webm' })
  const draft = { entries, sources: new Map([[1, clip]]), renders: new Map(), name: 'Cut' }
  const undo = {}, redo = {}
  const signal = new AbortController().signal
  let state = { document: { entries, name: 'Cut' }, sources: draft.sources, renders: draft.renders }
  const history = graphHistory({
    undo, redo, signal,
    busy: () => false,
    read: () => state,
    restore: (snapshot) => { state = snapshot },
  })
  history.reset()
  const rename = async (name) => {
    state = { ...state, document: { entries, name } }
    history.commit()
    await Promise.resolve()
  }
  await rename('Cut 2')
  await rename('Cut 3')
  undo.onclick()
  const record = structuredClone(graphProject({ ...draft, name: state.document.name }, history.snapshot()))
  const timeline = await graphSession(record, signal)
  assert.equal(timeline.states[timeline.index].name, 'Cut 2')
  assert.equal(await timeline.states[timeline.index].sources.get(1).text(), 'input')
  assert.throws(() => portableGraph(timeline.states[timeline.index].entries), /Invalid node or port/)
  history.reset(timeline)
  assert.equal(redo.disabled, false)
  redo.onclick()
  assert.equal(state.document.name, 'Cut 3')
  undo.onclick()
  assert.equal(state.document.name, 'Cut 2')
  await rename('Final cut')
  assert.equal(redo.disabled, true)
})

test('retain reviewed results only for an identical upstream chain', () => {
  const entries = [
    { id: 1, type: 'text', x: 0, y: 0, value: 'Sunset', parents: [] },
    { id: 2, type: 'writer', x: 300, y: 0, value: '64', parents: [[1]] },
    { id: 3, type: 'textOut', x: 600, y: 0, parents: [[2]] },
  ]
  const cached = (n, inputs, value) => ({
    key: JSON.stringify([n.type, n.value, null, null, null, null, null, null, undefined]),
    inputs,
    value,
  })
  const cache = new Map([
    [1, cached(entries[0], [], 'Sunset')],
    [2, cached(entries[1], ['Sunset'], 'The last ferry')],
  ])
  const saved = graphRenders(entries, new Map(), cache, '')
  assert.equal(saved.get(2).value, 'The last ferry')
  assert.equal(saved.size, 1)
  entries[0].value = 'Sunrise'
  assert.equal(graphRenders(entries, new Map(), cache, '').size, 0)
})

test('failed provider cancellation keeps the receipt and tells the user to check the queue', async () => {
  const { paidStep } = await import('../src/tools/graph-queue.js')
  const n = { id: 2, type: 'transfer', value: 'video-edit' }
  const cache = new Map([['receipt-2', { requestId: 'active-job', inputs: [], endpoint: n.value }]])
  const call = async (request) => {
    assert.equal(request.action, 'cancel')
    assert.equal(request.requestId, 'active-job')
    throw Error('Offline')
  }
  const runner = { graphSession: () => call }
  const controller = new AbortController()
  controller.abort()
  await assert.rejects(
    paidStep({ n, inputs: [], runner, signal: controller.signal, cache }),
    (error) => error.cancelFailed && error.message.includes('active-job') && error.cause.message === 'Offline',
  )
  assert.equal(cache.get('receipt-2').requestId, 'active-job')
})
