# Adapted from eric-with-a-c/resolve-otio otio.py (Apache-2.0) and
# pedrolabonia/pydavinci project and media pool wrappers (MIT).
# Replaced timeline interchange with playhead export and a PNG picker.
from pathlib import Path


def transfer(resolve, fusion, sending):
    project = resolve.GetProjectManager().GetCurrentProject()
    if not project:
        raise ValueError("Open a project first.")
    if sending and not project.GetCurrentTimeline():
        raise ValueError("Open a timeline and choose a frame.")
    selected = fusion.RequestFile("", "openkrea-frame.png" if sending else "", {
        "FReqB_Saving": sending, "FReqB_SeqGather": False,
        "FReqS_Filter": "PNG file (*.png)|*.png",
        "FReqS_Title": "Save a new frame" if sending else "Choose an edited PNG",
    })
    if not selected:
        return "Cancelled."
    file = Path(fusion.MapPath(selected))
    if sending:
        if not file.suffix:
            file = file.with_suffix(".png")
        if file.suffix.lower() != ".png" or file.exists():
            raise ValueError("Use a new file name ending in .png.")
        if not project.ExportCurrentFrameAsStill(str(file)):
            raise ValueError("Could not export. Check the folder and timeline frame.")
        return "Choose the saved PNG in Desktop apps."
    if file.suffix.lower() != ".png" or not file.is_file():
        raise ValueError("Choose an existing PNG file.")
    clips = project.GetMediaPool().ImportMedia([str(file)])
    if not clips:
        raise ValueError("Import failed. Check the image and media pool.")
    return "Added to the media pool. Keep this PNG in place."


def show_panel(bmd):
    resolve = bmd.scriptapp("Resolve")
    fusion = resolve.Fusion()
    ui = fusion.UIManager
    dispatcher = bmd.UIDispatcher(ui)
    window = dispatcher.AddWindow({
        "WindowTitle": "OpenKrea", "ID": "Handoff", "Geometry": [250, 250, 460, 160],
    }, [ui.VGroup({"Spacing": 6}, [
        ui.Label({"Text": "Use a frame you have permission to edit."}),
        ui.Button({"ID": "Send", "Text": "Export playhead frame"}),
        ui.Button({"ID": "Receive", "Text": "Import edited still"}),
        ui.Label({"ID": "Status", "Text": "Choose a timeline frame before exporting."}),
    ])])
    items = window.GetItems()

    def run(sending):
        try:
            items["Status"].Text = transfer(resolve, fusion, sending)
        except Exception as error:
            items["Status"].Text = str(error)

    window.On.Handoff.Close = lambda event: dispatcher.ExitLoop()
    window.On.Send.Clicked = lambda event: run(True)
    window.On.Receive.Clicked = lambda event: run(False)
    window.Show()
    dispatcher.RunLoop()
    window.Hide()


if "bmd" in globals():
    show_panel(bmd)
