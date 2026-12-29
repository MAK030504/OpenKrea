#target aftereffects
// Adapted still export and footage import from solomondivyananth/aftereffects-mcp
// panel/jsx/bridge.jsx (MIT). The local dialog handles one frame at a time.
(function () {
  var comp = app.project && app.project.activeItem
  if (!(comp instanceof CompItem)) return alert('Open a composition and select a frame.')
  var dialog = new Window('dialog', 'OpenKrea')
  dialog.add('statictext', undefined, 'Use only frames you have permission to edit.')
  var send = dialog.add('button', undefined, 'Export current frame')
  var receive = dialog.add('button', undefined, 'Add edited frame')
  dialog.add('button', undefined, 'Cancel', {name:'cancel'})
  send.onClick = function () { dialog.close(10) }
  receive.onClick = function () { dialog.close(20) }
  var action = dialog.show()
  var time = Math.max(0, Math.min(comp.time, comp.duration - 1 / comp.frameRate))
  try {
    if (action === 10) {
      var out = File.saveDialog('Save the frame as a new PNG')
      if (!out) return
      if (!/\.png$/i.test(out.name)) out = new File(out.fsName + '.png')
      if (out.exists) throw Error('Choose a different file name to keep the original.')
      comp.saveFrameToPng(time, out)
      alert('Open the saved PNG in Desktop apps → After Effects.')
    } else if (action === 20) {
      var file = File.openDialog('Choose your edited PNG')
      if (!file) return
      if (!/\.png$/i.test(file.name)) throw Error('Choose a PNG file.')
      var io = new ImportOptions(file)
      io.sequence = false
      if (!io.canImportAs(ImportAsType.FOOTAGE)) throw Error('Choose a readable PNG.')
      io.importAs = ImportAsType.FOOTAGE
      app.beginUndoGroup('Return OpenKrea frame')
      try {
        var item = app.project.importFile(io)
        var layer = comp.layers.add(item, comp.frameDuration)
        layer.startTime = time
        layer.inPoint = time
        layer.outPoint = time + comp.frameDuration
      } finally { app.endUndoGroup() }
    }
  } catch (error) { alert(error.message) }
})()
