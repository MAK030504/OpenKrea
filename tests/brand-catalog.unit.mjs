import { test } from 'node:test'
import assert from 'node:assert/strict'
import { unzipSync } from 'fflate'
import { adJobs, claimsFor, product, shopifyCSV } from '../src/tools/brand-catalog.js'
import { batchZip, backgroundPrompt, makeBatch, setupNeeded } from '../src/tools/brand-batch.js'
import { exportName, planAd, planRects, themeFrom, AD_LAYOUTS } from '../src/local/vendor/ads/layout.ts'
import UndoManager from '../src/local/vendor/ads/history.js'

test('Shopify exports merge extra photo rows and reject unsafe addresses without fetching', () => {
  const items = shopifyCSV('\uFEFFURL handle,Title,Description,SKU,Product image URL\r\n' +
    'shoe,"Hi, ""Red""","a\nb",A-1,https://cdn.example/red.jpg\r\n' +
    'shoe,,,,https://cdn.example/left.jpg\r\n' +
    'shoe,,,,https://localhost/blocked\r\n' +
    'shoe,,,,javascript:alert(1)\r\n' +
    'shoe,,,,https://cdn.example/red.jpg\r\n' +
    'bag,Bag,,,https://name:secret@shop.example/bag.png\r\n')
  assert.deepEqual(items, [
    { handle: 'shoe', name: 'Hi, "Red"', sku: 'A-1', photos: ['https://cdn.example/red.jpg', 'https://cdn.example/left.jpg'] },
    { handle: 'bag', name: 'Bag', sku: '', photos: [] },
  ])
  assert.deepEqual(shopifyCSV('Handle,Title,Variant SKU,Image Src\nx,Box,7,https://img.example/a.png')[0],
    { handle: 'x', name: 'Box', sku: '7', photos: ['https://img.example/a.png'] })
  assert.throws(() => shopifyCSV('Name\nx'), /Shopify/)
  assert.throws(() => shopifyCSV('Handle,Title\n' + Array.from({ length: 101 }, (_, i) => i + ',Item').join('\n')), /100/)
})

test('an unapproved claim or excessive quantity stops the batch before any provider request', async () => {
  const state = { engine: 'fal', ratios: ['1:1', '9:16', '4:5'], products: [
    product({ name: 'Bag', image: 'private', claim: 'Cotton', count: 2 }),
    product({ name: 'Boot', image: 'private', count: 2 }),
    product({ name: 'Disabled', enabled: false }),
  ] }
  const approved = claimsFor({ claims: ' Cotton \r\nCotton\n' })
  assert.deepEqual(approved, ['Cotton'])
  const jobs = adJobs(state, approved)
  assert.equal(jobs.length, 12)
  assert.deepEqual(jobs.map((job) => job.item.name), [...Array(6).fill('Bag'), ...Array(6).fill('Boot')])
  await assert.rejects(makeBatch({ state, kit: {}, runner: {} }), /no longer approved/)
  state.products[0].count = 3
  assert.throws(() => adJobs(state, approved), /12 ads/)
  state.products[0].count = 0
  assert.throws(() => adJobs(state, approved), /four designs/)
  state.products[0].count = 1
  state.products[0].image = ''
  assert.throws(() => adJobs(state, approved), /photo/)
  assert.throws(() => adJobs({ ...state, ratios: [] }, approved), /show the ads/)
})

test('ad geometry is bounded and the background prompt excludes the product data', () => {
  const theme = themeFrom({ colors: ['#772222', '#eeeefa'] })
  for (const layout of AD_LAYOUTS) {
    for (const ratio of ['1:1', '4:5', '9:16']) {
      const plan = planAd({
        content: { headline: 'Cedar bag', cta: 'Discover', body: 'Cotton' },
        measure: (text) => text.length * 16,
        theme, layout: layout.id, ratio, image: { w: 900, h: 1400 },
      })
      assert.equal(plan.w, 1080)
      for (const rect of planRects(plan)) {
        assert.ok(rect.x >= 0 && rect.y >= 0)
        assert.ok(rect.x + rect.w <= plan.w + 0.01)
        assert.ok(rect.y + rect.h <= plan.h + 0.01)
      }
    }
  }
  const prompt = backgroundPrompt({ brief: 'A green forest', layout: 'frame', name: 'secret', claim: 'secret' }, '1:1', 0)
  assert.match(prompt, /green forest/)
  assert.doesNotMatch(prompt, /secret/)
  assert.equal(setupNeeded('photo', {}), '')
  assert.equal(setupNeeded('fal', { hostedReady: () => false }), 'fal')
  assert.equal(setupNeeded('local', { mode: () => 'browser' }), 'comfyui')
})

test('ZIP keeps only final ad files, handles duplicate names and honours cancellation', async () => {
  const stop = new AbortController()
  const items = [1, 2].map((n) => ({
    blob: new Blob([String(n)]), file: exportName('Test', '../../bag', '4:5', n), sku: 'private',
  }))
  const archive = unzipSync(new Uint8Array(await (await batchZip(items, stop.signal)).arrayBuffer()))
  assert.deepEqual(Object.keys(archive), ['test-bag-4x5-1.png', 'test-bag-4x5-2.png'])
  assert.equal(archive[items[1].file][0], 50)
  stop.abort()
  await assert.rejects(batchZip(items, stop.signal), { name: 'AbortError' })
})

test('catalog history trims old commands and invalidates redo after a new edit', () => {
  const history = new UndoManager()
  history.setLimit(3)
  let n = 0
  const add = () => history.add({ undo: () => --n, redo: () => ++n })
  for (; n < 6; n++) add()
  assert.equal(history.getCommands().length, 3)
  history.undo()
  assert.equal(n, 5)
  history.redo()
  assert.equal(n, 6)
  history.undo()
  add()
  assert.equal(history.hasRedo(), false)
})
