# Adapted from 8beeeaaat/touchdesigner-mcp getTopImageScript.ts (MIT).
# Write a user-selected TOP as native-size PNG with no network transport.
from pathlib import Path


def handoff(ui, td, network):
    action = ui.messageBox("OpenKrea", "Choose media you have permission to edit.",
                           buttons=["Export a TOP", "Load edited PNG", "Cancel"])
    if action == 0:
        choices = [node for node in network.children if node.family == "TOP"]
        if not choices:
            raise ValueError("Put this Text DAT beside the TOP you want to edit.")
        index = ui.messageBox("OpenKrea", "Which image do you want to export?",
                              buttons=[node.name for node in choices] + ["Cancel"])
        if not 0 <= index < len(choices):
            return
        node = choices[index]
        file = ui.chooseFile(load=False, fileTypes=["png"], title="Save a new PNG")
        if not file:
            return
        path = Path(file)
        if path.suffix.lower() != ".png":
            path = path.with_name(path.name + ".png")
        data = node.saveByteArray(".png")
        if not data:
            raise ValueError("No image returned. Check the TOP output.")
        with path.open("xb") as out:
            out.write(data)
        ui.messageBox("OpenKrea", "Open your new PNG in Desktop apps > TouchDesigner.")
    elif action == 1:
        file = ui.chooseFile(load=True, fileTypes=["png"], title="Choose your edited PNG")
        if not file:
            return
        path = Path(file)
        if path.suffix.lower() != ".png" or not path.is_file():
            raise ValueError("Choose a local PNG.")
        node = network.create(td.moviefileinTOP)
        try:
            node.par.file = str(path)
            node.nodeX = me.nodeX + 240
            node.nodeY = me.nodeY
        except Exception:
            node.destroy()
            raise


if "me" in globals():
    import td
    try:
        handoff(ui, td, me.parent())
    except Exception as error:
        ui.messageBox("OpenKrea", str(error))
