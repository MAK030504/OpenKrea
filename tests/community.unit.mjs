import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import { communityClient, galleryOrigin } from '../src/tools/community-client.js'
import { revisions } from '../src/tools/board-revisions.js'

test('only a trusted bare server origin can receive sign-in or uploads', () => {
  assert.equal(galleryOrigin('https://example.org/'), 'https://example.org')
  assert.equal(galleryOrigin('http://127.0.0.1:8090'), 'http://127.0.0.1:8090')
  for (const host of ['http://example.org', 'data:text/plain,bad', 'https://test@a.org', 'https://a.org?q', 'https://a.org/a'])
    assert.throws(() => galleryOrigin(host))
})

test('PocketBase creates separate public and protected stores with owner-only deletion', async () => {
  const schemas = {}
  runInNewContext(await readFile('public/community/1798531700_openkrea.js', 'utf8'), {
    migrate(up) { up({ save(c) { schemas[c.name] = c } }) },
    Collection: class { constructor(input) { Object.assign(this, input, { id: input.name }) } },
  })
  const { studio_grants: grants, studio_posts: posts, studio_members: members } = schemas
  assert.equal(posts.viewRule, '')
  assert.match(posts.createRule, /featured = false/)
  assert.match(members.updateRule, /handle:changed = false/)
  assert.equal(grants.listRule, grants.viewRule)
  assert.match(grants.viewRule, /owner = @request.auth.id \|\| viewer = @request.auth.id/)
  assert.match(grants.createRule, /owner = @request.auth.id/)
  assert.equal(grants.updateRule, null)
  assert(!grants.deleteRule.includes('viewer'))
  assert.match(grants.deleteRule, /owner = @request.auth.id/)
  assert.equal(grants.fields.find((f) => f.name === 'attachment').protected, true)
  assert.equal(grants.fields.find((f) => f.name === 'viewer').cascadeDelete, true)
})

test('SDK uses bound filters, public reads and no default uploads or stored authentication', async (t) => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push({ url: new URL(url), options })
    return Response.json({ page: 1, items: [] })
  })
  const pb = communityClient('https://gallery.example.org')
  assert.throws(() => pb.grant('visitor', 'Private file', null), /Sign in/)
  assert.throws(() => pb.publish('Picture', 'image', []), /Sign in/)
  assert.equal(calls.length, 0)
  await pb.list({ page: 1, query: 'a" || 1=1', category: 'featured', artist: 'abc' })
  assert.equal(calls[0].url.pathname, '/api/collections/studio_posts/records')
  const filter = calls[0].url.searchParams.get('filter')
  assert.match(filter, /featured = true/)
  assert.match(filter, /owner = "abc"/)
  assert(filter.includes('a\\" || 1=1'))
  assert.equal(calls[0].options.redirect, 'error')
  assert.equal(calls[0].options.credentials, 'omit')
})

test('undo and redo persist selected board and duplicate-looking reference IDs independently', async () => {
  const data = new Map()
  function db(mode, callback) {
    const request = (result) => {
      const item = { result }
      queueMicrotask(() => item.onsuccess?.())
      return item
    }
    return callback({
      transaction: request(),
      get: (id) => request(structuredClone(data.get(id))),
      put: (value, id) => data.set(id, structuredClone(value)),
    })
  }
  const history = await revisions(db)
  history.boards.push({ id: 'a', name: 'One', items: ['first', 'second'] })
  await history.save('a')
  history.boards[0].items.reverse()
  await history.save('a')
  const loaded = await revisions(db)
  assert.equal(loaded.step(true), 'a')
  assert.deepEqual(loaded.boards[0].items, ['first', 'second'])
  await loaded.save('a', false)
  const restored = await revisions(db)
  assert(restored.canRedo)
  restored.step(false)
  assert.deepEqual(restored.boards[0].items, ['second', 'first'])
  restored.step(true)
  restored.boards[0].name = 'Edited'
  await restored.save('a')
  assert(!restored.canRedo)
})
