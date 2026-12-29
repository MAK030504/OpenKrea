"""Isolate the file picker contract and original preservation for three hosts."""
from pathlib import Path
from runpy import run_path
from tempfile import TemporaryDirectory
from types import SimpleNamespace as NS
import unittest
from unittest.mock import Mock


class HostChecks(unittest.TestCase):
    def setUp(self):
        Path(".observations").mkdir(exist_ok=True)
        tmp = TemporaryDirectory(dir=".observations")
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "new.png"
        self.png = Path("docs/runs/sprite/output.png").read_bytes()

    def test_resolve(self):
        transfer = run_path("hosts/resolve/OpenKrea.py")["transfer"]
        resolve, fusion = Mock(), Mock()
        project = resolve.GetProjectManager().GetCurrentProject()
        fusion.RequestFile.return_value = None
        self.assertEqual(transfer(resolve, fusion, True), "Cancelled.")
        project.ExportCurrentFrameAsStill.assert_not_called()
        fusion.RequestFile.return_value = str(self.path)
        fusion.MapPath.side_effect = lambda s: s
        transfer(resolve, fusion, True)
        project.ExportCurrentFrameAsStill.assert_called_once_with(str(self.path))
        self.path.write_bytes(self.png)
        with self.assertRaises(ValueError):
            transfer(resolve, fusion, True)
        transfer(resolve, fusion, False)
        project.GetMediaPool().ImportMedia.assert_called_once_with([str(self.path)])

    def test_rhino(self):
        handoff = run_path("hosts/rhino/OpenKrea.py")["handoff"]
        rs, ctx = Mock(), Mock()
        rs.ListBox.return_value = "Export active view"
        rs.SaveFileName.return_value = str(self.path)
        bitmap = ctx.doc.Views.ActiveView.CaptureToBitmap.return_value
        handoff(rs, ctx, NS(Png='PNG'))
        bitmap.Save.assert_called_once_with(str(self.path), 'PNG')
        bitmap.Dispose.assert_called_once()
        rs.ListBox.return_value = "Insert edited picture"
        rs.OpenFileName.return_value = str(self.path)
        rs.GetReal.return_value = None
        handoff(rs, ctx, None)
        rs.AddPictureFrame.assert_not_called()
        rs.GetReal.return_value = 10
        handoff(rs, ctx, None)
        rs.AddPictureFrame.assert_called_once_with(rs.ViewCPlane(), str(self.path), width=10, embed=True)

    def test_texture(self):
        handoff = run_path("hosts/touchdesigner/OpenKrea.py")["handoff"]
        handoff.__globals__["me"] = NS(nodeX=0, nodeY=0)
        ui, td, net, image = Mock(), Mock(), Mock(), Mock()
        net.children = [NS(family="DAT"), image]
        image.family, image.name = "TOP", "selection"
        image.saveByteArray.return_value = self.png
        ui.messageBox.side_effect = [0, 0, 0, 0, 0, 1]
        ui.chooseFile.return_value = str(self.path)
        handoff(ui, td, net)
        self.assertEqual(self.path.read_bytes(), self.png)
        with self.assertRaises(FileExistsError):
            handoff(ui, td, net)
        handoff(ui, td, net)
        net.create.assert_called_once_with(td.moviefileinTOP)
        self.assertEqual(net.create.return_value.par.file, str(self.path))


if __name__ == "__main__":
    unittest.main()
