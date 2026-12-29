import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
import { unzipSync, strFromU8 } from 'fflate'
import { apps, archive } from '../src/tools/hosts-archive.js'

const files = {}
for (const folder of await readdir('hosts', { withFileTypes: true })) {
  if (!folder.isDirectory()) continue
  for (const name of await readdir('hosts/' + folder.name)) {
    const path = 'hosts/' + folder.name + '/' + name
    files['../../' + path] = () => readFile(path, 'utf8')
  }
}
for (const app of apps) test(app.label + ' contains the installer, steps and source notices', async () => {
  const zip = await archive(app, files, await readFile('LICENSE', 'utf8'))
  const tree = unzipSync(new Uint8Array(await zip.arrayBuffer()))
  const root = 'openkrea_' + app.id.replaceAll('-', '_') + '/'
  assert.ok(Object.keys(tree).every(p => p.startsWith(root)))
  assert.ok(strFromU8(tree[root + app.main]).length > 50)
  assert.match(strFromU8(tree[root + 'LICENSE.txt']), /Apache License/)
  assert.ok(Object.keys(tree).some(p => p.startsWith(root + 'LICENSE-')))
  const steps = strFromU8(tree[root + 'INSTALL.txt'])
  for (const s of [app.setup, app.take, app.put]) assert.ok(steps.includes(s))
  await assert.rejects(archive(app, {}, 'License'), /installer/)
})
