const { app, core } = require('photoshop')
const current = () => {
  if (!app.documents.length) throw Error('Open the document you want to edit first.')
  return app.activeDocument
}

exports.instruction = 'Export selected layers together on a transparent canvas. The edited copy returns as a new layer.'
exports.send = async files => {
  const source = current()
  const selected = Array.from(source.activeLayers)
  if (!selected.length) throw Error('Select one or more layers first.')
  const file = await files.getFileForSaving('openkrea-layers.png', { types: ['png'] })
  if (!file) return
  await core.executeAsModal(async () => {
    if (current().id !== source.id) throw Error('The active document changed. Select the layers again.')
    const copy = await app.createDocument({
      width: source.width, height: source.height, resolution: source.resolution, fill: 'transparent',
    })
    try {
      app.activeDocument = source
      await source.duplicateLayers(selected, copy)
      app.activeDocument = copy
      await copy.saveAs.png(file, {}, true)
    } finally {
      await copy.closeWithoutSaving()
    }
  }, { commandName: 'Export selected layers' })
  return 'Choose ' + file.name + ' in Desktop apps → Photoshop.'
}
exports.receive = async png => {
  const source = current()
  await core.executeAsModal(async () => {
    const openIds = Array.from(app.documents, item => item.id)
    const edited = await app.open(png)
    if (openIds.includes(edited.id)) {
      app.activeDocument = source
      throw Error('This image is already open. Choose a different PNG or close that copy.')
    }
    try {
      await edited.duplicateLayers(Array.from(edited.layers), source)
    } finally {
      await edited.closeWithoutSaving()
      app.activeDocument = source
    }
  }, { commandName: 'Add edited image as a layer' })
  return 'Edited copy added to the document.'
}
