import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'

const html = await readFile('hosts/chatgpt/images.html', 'utf8')
const script = html.split('<script>')[1].split('</script>')[0]
function panel(openai) {
  const controls = {}
  for (const [, id] of html.matchAll(/ id="(\w+)"/g)) controls[id] = { disabled: id === 'upload' }
  runInNewContext(script, {
    window: { openai }, URL, document: { getElementById: id => controls[id] },
  })
  return controls
}

test('library selection is explicit and never opens a non-HTTPS link', async () => {
  const files = []
  const opened = []
  const ui = panel({
    selectFiles: () => files,
    getFileDownloadUrl: ({ fileId }) => ({ downloadUrl: fileId }),
    openExternal: ({ href }) => opened.push(href),
  })
  await ui.select.onclick()
  assert.equal(ui.download.hidden, true)
  files.push({ mimeType: 'image/png', fileId: 'file:///invalid' })
  await ui.select.onclick()
  await ui.download.onclick()
  assert.equal(opened.length, 0)
  files[0].fileId = 'https://example.org/chosen.png'
  await ui.select.onclick()
  assert.equal(ui.download.hidden, false)
  assert.equal(opened.length, 0)
  await ui.download.onclick()
  assert.deepEqual(opened, [files[0].fileId])
  assert.equal(panel({}).select.hidden, true)
  assert.equal(panel({}).fallback.hidden, false)
})

test('only a confirmed PNG goes back to this chat as a file reference', async () => {
  let state
  const sent = []
  const ui = panel({
    uploadFile: file => { sent.push(file); return { fileId: 'edited' } },
    setWidgetState: value => { state = value },
  })
  ui.png.files = [{ type: 'text/plain', size: 12 }]
  ui.png.onchange()
  assert.ok(ui.upload.disabled)
  ui.png.files = [{ type: 'image/png', size: 23, name: 'private.png' }]
  ui.png.onchange()
  assert.equal(sent.length, 0)
  await ui.upload.onclick()
  assert.equal(sent[0], ui.png.files[0])
  assert.deepEqual(Array.from(state.imageIds), ['edited'])
  assert.doesNotMatch(JSON.stringify(state), /private\.png/)
  assert.equal(ui.upload.disabled, true)
})
