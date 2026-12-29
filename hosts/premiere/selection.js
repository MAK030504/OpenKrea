// Adapted from CaYatur/PremiereProMCP plugin/src/handlers/exportHandlers.js (MIT).
// Export the playhead frame at sequence size, with no network or clipboard access.
const ppro = require('premierepro')
async function project() {
  const active = await ppro.Project.getActiveProject()
  if (!active) throw Error('Open a project first.')
  return active
}
exports.instruction = 'Move the playhead to a frame. Export it, then bring the edited PNG into the project bin.'
exports.send = async files => {
  const sequence = await (await project()).getActiveSequence()
  if (!sequence) throw Error('Open a sequence and select a frame first.')
  const time = await sequence.getPlayerPosition()
  const size = await sequence.getFrameSize()
  if (!size || !size.width || !size.height) throw Error('Check the sequence dimensions.')
  const folder = await files.getFolder()
  if (!folder) return
  const filename = 'openkrea-frame-' + Date.now() + '.png'
  const ok = await ppro.Exporter.exportSequenceFrame(
    sequence, time, filename, folder.nativePath, Math.round(size.width), Math.round(size.height)
  )
  if (!ok) throw Error('Could not write the frame. Choose a different folder.')
  return 'Choose ' + filename + ' in Desktop apps → Premiere Pro.'
}
exports.receive = async png => {
  const active = await project()
  if (!await active.importFiles([png.nativePath], true, await active.getInsertionBin(), false))
    throw Error('The import failed. Choose a readable PNG.')
  return 'Imported ' + png.name + ' into your project bin. Keep the file in place.'
}
