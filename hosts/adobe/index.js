// Adapted from AdobeDocs/uxp-photoshop-plugin-samples hello-world-panel-js-sample
// (MIT). Use local file pickers and the host-specific selection adapter.
const { entrypoints, storage } = require('uxp')
const host = require('./selection.js')
const files = storage.localFileSystem
const statusText = document.getElementById('result')
const take = document.getElementById('take')
const put = document.getElementById('put')

document.getElementById('instruction').textContent = host.instruction
async function run(action) {
  take.disabled = put.disabled = true
  try {
    const result = await action()
    statusText.textContent = result || 'Cancelled. No files were sent.'
  } catch (error) {
    statusText.textContent = error.message || 'Could not finish. Check the selection and file permissions.'
  } finally {
    take.disabled = put.disabled = false
  }
}

take.addEventListener('click', () => run(() => host.send(files)))
put.addEventListener('click', () => run(async () => {
  const png = await files.getFileForOpening({ types: ['png'] })
  if (png) return host.receive(png)
}))
entrypoints.setup({ panels: { openkrea: { show() {} } } })
