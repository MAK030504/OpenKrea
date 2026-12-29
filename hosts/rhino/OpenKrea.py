#! python 3
# Uses the installed mcneel/rhinoscriptsyntax (MIT) view, dialog and picture
# frame modules. Keep all model geometry in Rhino and return a new picture.
import os


def handoff(rs, context, image_format):
    action = rs.ListBox(["Export active view", "Insert edited picture"],
                        "Only export a view you have permission to share.", "OpenKrea")
    if not action:
        return
    types = "PNG files (*.png)|*.png||"
    if action == "Export active view":
        view = context.doc.Views.ActiveView
        if not view:
            raise ValueError("Activate a viewport first.")
        target = rs.SaveFileName("Save the visible viewport as a new PNG", types)
        if not target:
            return
        if not target.lower().endswith(".png"):
            target += ".png"
        if os.path.exists(target):
            raise ValueError("Choose a new file name to keep the original.")
        picture = view.CaptureToBitmap()
        if not picture:
            raise ValueError("Rhino could not capture this viewport.")
        try:
            picture.Save(target, image_format.Png)
        finally:
            picture.Dispose()
        rs.MessageBox("Open the saved PNG in Desktop apps > Rhino.")
    else:
        file = rs.OpenFileName("Select an edited PNG", types)
        if not file:
            return
        if not file.lower().endswith(".png"):
            raise ValueError("Choose a PNG file.")
        point = rs.GetPoint("Pick the lower left corner of the edited picture")
        if point is None:
            return
        width = rs.GetReal("Picture width in model units", 10.0, 0.00001)
        if width is None:
            return
        plane = rs.ViewCPlane()
        plane.Origin = point
        rs.AddPictureFrame(plane, file, width=width, embed=True)


if __name__ == "__main__":
    import rhinoscriptsyntax as rs
    import scriptcontext
    from System.Drawing.Imaging import ImageFormat
    try:
        handoff(rs, scriptcontext, ImageFormat)
    except Exception as error:
        rs.MessageBox(str(error))
