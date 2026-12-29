// Run after npm run build. Test-only readers must never enter the browser app.
import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'

const allowed = new Set([
  'MIT',
  'Apache-2.0',
  'Apache-2.0 AND MIT',
  'BSD-2-Clause',
  'BSD-3-Clause',
  'ISC',
  'Unlicense',
  'CC0-1.0',
  'OFL-1.1',
  'Zlib',
])
const { packages } = JSON.parse(await readFile('package-lock.json', 'utf8'))
for (const [name, pkg] of Object.entries(packages)) {
  if (!pkg.dev)
    assert(allowed.has(pkg.license), 'Review browser dependency ' + name + ' (' + pkg.license + ')')
}
assert.equal(packages['node_modules/mediabunny']?.dev ?? true, true)
for (const folder of ['src', 'dist']) {
  for (const name of await readdir(folder, { recursive: true })) {
    if (!/\.(?:m?js|html|css)$/.test(name)) continue
    const text = await readFile(folder + '/' + name, 'utf8')
    assert(!/mediabunny/i.test(text), 'Found a test dependency in ' + folder + '/' + name)
  }
}
const notices = await readFile('public/third-party-notices.txt', 'utf8')
for (const pkg of [
  'mp4-muxer',
  'webm-muxer',
  '@viselect/vanilla',
  'sortablejs',
  '@comfyorg/fbx-exporter-three',
]) {
  assert(
    notices.includes(
      await readFile('node_modules/' + pkg + '/LICENSE', 'utf8').then((t) =>
        pkg === 'sortablejs' ? t.replaceAll('\r', '').trim() : t.trim(),
      ),
    ),
  )
}
console.log('Browser dependencies and container credits verified.')
