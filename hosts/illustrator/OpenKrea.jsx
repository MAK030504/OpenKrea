#target illustrator
// Selection isolation and fit from makio-dev/illustrator-export-selection (MIT).
// Write a transparent PNG without saving or overwriting the source document.
(function () {
  if (!app.documents.length) return alert('Open an Illustrator document first.')
  var source = app.activeDocument
  var dialog = new Window('dialog', 'OpenKrea')
  dialog.add('statictext', undefined, 'Use only artwork you have permission to edit.')
  var send = dialog.add('button', undefined, 'Export selected objects')
  var receive = dialog.add('button', undefined, 'Place an edited copy')
  dialog.add('button', undefined, 'Cancel', {name:'cancel'})
  send.onClick = function () { dialog.close(10) }
  receive.onClick = function () { dialog.close(20) }
  var action = dialog.show()
  function bounds(selection) {
    var b = selection[0].visibleBounds
    for (var i = 1; i < selection.length; i++) {
      var r = selection[i].visibleBounds
      b[0] = Math.min(b[0], r[0])
      b[1] = Math.max(b[1], r[1])
      b[2] = Math.max(b[2], r[2])
      b[3] = Math.min(b[3], r[3])
    }
    return b
  }
  try {
    if (action === 10) {
      if (!source.selection || !source.selection.length) throw Error('Select one or more objects first.')
      var out = File.saveDialog('Save the selection as a new PNG')
      if (!out) return
      if (!/\.png$/i.test(out.name)) out = new File(out.fsName + '.png')
      if (out.exists) throw Error('Choose a new file name to preserve the original.')
      app.copy()
      var copy = app.documents.add(source.documentColorSpace, 500, 500)
      try {
        app.paste()
        app.redraw()
        if (!copy.selection.length) throw Error('The objects could not be copied.')
        copy.artboards[0].artboardRect = bounds(copy.selection)
        var options = new ExportOptionsPNG24()
        options.artBoardClipping = true
        options.transparency = true
        options.antiAliasing = true
        copy.exportFile(new File(out.fsName.slice(0, -4)), ExportType.PNG24, options)
      } finally {
        copy.close(SaveOptions.DONOTSAVECHANGES)
      }
      alert('Open your new PNG in Desktop apps → Illustrator.')
    } else if (action === 20) {
      var file = File.openDialog('Choose your edited PNG')
      if (!file) return
      if (!/\.png$/i.test(file.name)) throw Error('Choose a PNG file.')
      var anchor = source.selection && source.selection.length ? bounds(source.selection) :
        source.artboards[source.artboards.getActiveArtboardIndex()].artboardRect
      var image = source.placedItems.add()
      try {
        image.file = file
        image.position = [anchor[0], anchor[1]]
        image.embed()
      } catch (error) {
        image.remove()
        throw error
      }
    }
  } catch (error) { alert(error.message) }
})()
