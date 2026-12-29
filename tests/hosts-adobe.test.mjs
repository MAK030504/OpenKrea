import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import assert from 'node:assert/strict'

async function adapter(id, host) {
  const exports = {}
  const manifest = JSON.parse(await readFile('hosts/' + id + '/manifest.json', 'utf8'))
  assert.deepEqual(manifest.requiredPermissions, { localFileSystem: 'request' })
  assert.equal(manifest.entrypoints[0].id, 'openkrea')
  runInNewContext(await readFile('hosts/' + id + '/selection.js', 'utf8'), {
    require: () => host, exports,
  })
  return exports
}

test('Photoshop copies selected layers, closes scratch documents and returns an edited copy', async () => {
  const chosen = { name: 'one' }
  let closed = 0, saved, layers
  const source = { id: 1, activeLayers: [chosen], duplicateLayers: async (items, target) => {
    assert.equal(target, scratch)
    assert.equal(items.length, 1)
    assert.equal(items[0], chosen)
  }}
  const scratch = { saveAs: { png: file => { saved = file } }, closeWithoutSaving: () => { closed++ } }
  const edited = { ...scratch, id: 2, layers: [{ name: 'return' }], duplicateLayers: async (items, target) => {
    assert.equal(target, source)
    layers = items
  }}
  const app = { documents: [source], activeDocument: source, createDocument: () => scratch, open: () => edited }
  const plugin = await adapter('photoshop', { app, core: { executeAsModal: fn => fn() } })
  assert.equal(await plugin.send({ getFileForSaving: () => null }), undefined)
  assert.equal(closed, 0)
  const file = { name: 'test.png' }
  await plugin.send({ getFileForSaving: () => file })
  assert.equal(saved, file)
  app.activeDocument = source
  await plugin.receive(file)
  assert.equal(layers[0], edited.layers[0])
  assert.equal(closed, 2)
})

test('Premiere passes the active sequence, location, exact frame and output size, then imports one file', async () => {
  const seq = { getPlayerPosition: () => 119, getFrameSize: () => ({ width: 450, height: 900 }) }
  let imported, frame
  const active = { getActiveSequence: () => seq, getInsertionBin: () => 'bin',
    importFiles: (...args) => { imported = args; return true } }
  const plugin = await adapter('premiere', { Project: { getActiveProject: () => active },
    Exporter: { exportSequenceFrame: (...args) => { frame = args; return true } } })
  await plugin.send({ getFolder: () => null })
  assert.equal(frame, undefined)
  await plugin.send({ getFolder: () => ({ nativePath: '/chosen' }) })
  assert.equal(frame[0], seq)
  assert.equal(frame[1], 119)
  assert.match(frame[2], /\.png$/)
  assert.deepEqual(frame.slice(3), ['/chosen', 450, 900])
  await plugin.receive({ nativePath: '/edit.png' })
  assert.equal(imported[0][0], '/edit.png')
  assert.deepEqual(imported.slice(1), [true, 'bin', false])
})

for (const host of ['after-effects', 'illustrator']) {
  test(host + ' exports and places selected media only on request', async () => {
    const source = (await readFile('hosts/' + host + '/OpenKrea.jsx', 'utf8')).replace(/^#target .*/, '')
    let exported, placed = 0, choice = 0
    class CompItem {
      time = 2; duration = 10; frameRate = 25; frameDuration = .04
      saveFrameToPng(t, path) { exported = [t, path.fsName] }
      layers = { add: () => { placed++; return {} } }
    }
    const file = { name: 'selected.png', fsName: 'selected.png' }
    class File {
      constructor(s) { this.fsName = s }
      static saveDialog() { return file }
      static openDialog() { return file }
    }
    const selection = [{ visibleBounds: [0, 12, 20, 0] }, { visibleBounds: [-2, 10, 26, 1] }]
    const copy = { selection, artboards: [{}], close() {},
      exportFile() { exported = copy.artboards[0].artboardRect } }
    const execute = () => runInNewContext(source, {
      Window: class { add() { return {} } show() { return choice } },
      File, CompItem, ExportOptionsPNG24: class {}, SaveOptions: {}, ExportType: {},
      ImportAsType: { FOOTAGE: 1 }, ImportOptions: class { canImportAs() { return true } },
      app: { project: { activeItem: new CompItem(), importFile() { return file } }, beginUndoGroup() {}, endUndoGroup() {},
        activeDocument: { selection, placedItems: { add: () => ({ embed() { placed++ } }) } },
        documents: { length: 1, add: () => copy }, copy() {}, paste() {}, redraw() {} },
      alert: message => assert.match(message, /Desktop apps/),
    })
    execute()
    assert.equal(exported, undefined)
    assert.equal(placed, 0)
    choice = 10
    execute()
    assert.deepEqual(Array.from(exported), host === 'illustrator' ? [-2, 12, 26, 0] : [2, 'selected.png'])
    choice = 20
    execute()
    assert.equal(placed, 1)
  })
}
